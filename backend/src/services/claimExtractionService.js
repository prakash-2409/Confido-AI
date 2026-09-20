/**
 * Claim Extraction Service (P0-6)
 *
 * Converts the fire-and-forget IIFE into a reliable, observable workflow:
 *   PENDING → PROCESSING → COMPLETED | FAILED
 *
 * Features:
 *   - Bounded retries with exponential backoff
 *   - Request timeout (15s per attempt)
 *   - Idempotent claim creation (deduplicates by candidate+value+sourceRef)
 *   - ML response validation before writing claims
 *   - Concurrency guard (one active extraction per resume)
 *   - Full error metadata for debugging
 *   - Never exposes internal stack traces to users
 */

const axios = require('axios');
const config = require('../config/env');
const Resume = require('../models/Resume');
const Claim = require('../models/Claim');
const logger = require('../config/logger');

const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 2000;
const ML_TIMEOUT_MS = 15000;

const VALID_CLAIM_TYPES = ['Skill', 'Experience', 'Education', 'Project'];

/**
 * Validate a single claim object returned from ML service.
 * Returns null if invalid, cleaned claim object if valid.
 */
const validateClaim = (raw) => {
    if (!raw || typeof raw !== 'object') return null;

    const type = typeof raw.type === 'string' ? raw.type.trim() : null;
    const value = typeof raw.value === 'string' ? raw.value.trim() : null;

    if (!type || !value || value.length < 2) return null;
    if (!VALID_CLAIM_TYPES.includes(type)) return null;

    return {
        type,
        value: value.substring(0, 200),
        context: typeof raw.context === 'string' ? raw.context.substring(0, 500).trim() : '',
    };
};

/**
 * Validate the ML service response structure.
 * Returns { valid: true, claims: [] } or { valid: false, error: string }
 */
const validateMLResponse = (responseData) => {
    if (!responseData || typeof responseData !== 'object') {
        return { valid: false, error: 'ML response is null or not an object' };
    }

    if (!Array.isArray(responseData.claims)) {
        return { valid: false, error: 'ML response.claims is not an array' };
    }

    const validClaims = responseData.claims
        .map(validateClaim)
        .filter(Boolean);

    return { valid: true, claims: validClaims };
};

/**
 * Create claims idempotently — skips claims that already exist
 * for this candidate+sourceRef+value combination.
 */
const createClaimsIdempotent = async (candidateId, resumeId, validatedClaims) => {
    if (validatedClaims.length === 0) return 0;

    // Fetch existing claims for this resume to prevent duplicates
    const existingClaims = await Claim.find({
        candidate: candidateId,
        sourceRef: resumeId,
    }).select('value type').lean();

    const existingKeys = new Set(
        existingClaims.map(c => `${c.type}::${c.value.toLowerCase()}`)
    );

    const newClaims = validatedClaims.filter(
        c => !existingKeys.has(`${c.type}::${c.value.toLowerCase()}`)
    );

    if (newClaims.length === 0) return 0;

    const claimDocs = newClaims.map(c => ({
        candidate: candidateId,
        source: 'Resume Upload',
        sourceRef: resumeId,
        type: c.type,
        value: c.value,
        context: c.context,
        status: 'unverified',
    }));

    await Claim.insertMany(claimDocs, { ordered: false });
    return claimDocs.length;
};

/**
 * Classify an error as retryable or permanent.
 */
const classifyError = (err) => {
    if (err.code === 'ECONNREFUSED' || err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
        return { code: 'ML_UNAVAILABLE', message: 'ML service is not reachable', retryable: true };
    }
    if (err.response?.status === 503 || err.response?.status === 502 || err.response?.status === 504) {
        return { code: 'ML_SERVICE_ERROR', message: 'ML service returned a server error', retryable: true };
    }
    if (err.response?.status === 429) {
        return { code: 'ML_RATE_LIMITED', message: 'ML service rate limited', retryable: true };
    }
    if (err.message?.includes('timeout')) {
        return { code: 'ML_TIMEOUT', message: 'ML service request timed out', retryable: true };
    }
    if (err.response?.status === 400) {
        return { code: 'ML_VALIDATION_ERROR', message: 'ML service rejected the input', retryable: false };
    }
    return { code: 'ML_UNKNOWN_ERROR', message: 'Unexpected error during extraction', retryable: true };
};

/**
 * Execute one extraction attempt against the ML service.
 * Returns { success: true, claims: [] } or throws.
 */
const callMLExtraction = async (resumeText) => {
    const response = await axios.post(
        `${config.mlService.url}/analyze`,
        { resume_text: resumeText },
        { timeout: ML_TIMEOUT_MS }
    );

    const validation = validateMLResponse(response.data);
    if (!validation.valid) {
        const err = new Error(validation.error);
        err.code = 'ML_INVALID_RESPONSE';
        err.retryable = false;
        throw err;
    }

    return validation.claims;
};

/**
 * Run the extraction pipeline for a resume.
 * This is the main entry point — called after upload or on manual retry.
 *
 * @param {string} resumeId - The Resume document ID
 * @param {string} userId - The authenticated user ID (ownership verification)
 * @returns {Promise<{ status: string, claimsCount: number, error?: object }>}
 */
const runExtraction = async (resumeId, userId) => {
    // 1. Load resume and verify ownership
    const resume = await Resume.findOne({ _id: resumeId, user: userId });
    if (!resume) {
        throw new Error('Resume not found or does not belong to this user');
    }

    // 2. Concurrency guard: prevent double-processing
    if (resume.extractionStatus === 'PROCESSING') {
        const processingDuration = Date.now() - (resume.extractionStartedAt?.getTime() || 0);
        // If stuck PROCESSING for > 60s, allow retry (stale lock)
        if (processingDuration < 60000) {
            return { status: 'PROCESSING', claimsCount: resume.extractionClaimsCount };
        }
    }

    // 3. Check retry limit
    if (resume.extractionRetryCount >= MAX_RETRIES && resume.extractionStatus === 'FAILED') {
        // Allow one more attempt via explicit retry API, but cap at MAX_RETRIES + 1
        if (resume.extractionRetryCount > MAX_RETRIES) {
            return {
                status: 'FAILED',
                claimsCount: 0,
                error: { code: 'MAX_RETRIES_EXCEEDED', message: 'Maximum retry attempts reached', retryable: false },
            };
        }
    }

    // 4. Transition to PROCESSING
    resume.extractionStatus = 'PROCESSING';
    resume.extractionStartedAt = new Date();
    resume.extractionError = { code: null, message: null, retryable: true };
    await resume.save();

    // 5. Attempt extraction
    try {
        const claims = await callMLExtraction(resume.extractedText);

        // 6. Create claims idempotently
        const createdCount = await createClaimsIdempotent(userId, resumeId, claims);

        // 7. Mark COMPLETED
        resume.extractionStatus = 'COMPLETED';
        resume.extractionCompletedAt = new Date();
        resume.extractionClaimsCount = createdCount + (resume.extractionClaimsCount || 0);
        resume.extractionError = { code: null, message: null, retryable: true };
        await resume.save();

        logger.info(`Extraction completed for resume ${resumeId}: ${createdCount} new claims created`);
        return { status: 'COMPLETED', claimsCount: resume.extractionClaimsCount };

    } catch (err) {
        // 8. Classify and record failure
        const errorInfo = err.code === 'ML_INVALID_RESPONSE'
            ? { code: err.code, message: err.message, retryable: false }
            : classifyError(err);

        resume.extractionStatus = 'FAILED';
        resume.extractionFailedAt = new Date();
        resume.extractionRetryCount = (resume.extractionRetryCount || 0) + 1;
        resume.extractionError = errorInfo;
        await resume.save();

        logger.error(`Extraction failed for resume ${resumeId} (attempt ${resume.extractionRetryCount}): ${errorInfo.code} - ${errorInfo.message}`);
        return { status: 'FAILED', claimsCount: 0, error: errorInfo };
    }
};

/**
 * Schedule extraction with backoff (non-blocking).
 * Called after resume upload — fires the first attempt immediately,
 * then retries on failure with exponential backoff.
 */
const scheduleExtraction = (resumeId, userId) => {
    const attempt = async (attemptNumber) => {
        const result = await runExtraction(resumeId, userId);
        if (result.status === 'FAILED' && result.error?.retryable && attemptNumber < MAX_RETRIES) {
            const delay = BASE_BACKOFF_MS * Math.pow(2, attemptNumber);
            setTimeout(() => attempt(attemptNumber + 1), delay);
        }
    };

    // Fire first attempt immediately (non-blocking)
    setImmediate(() => attempt(0));
};

module.exports = {
    runExtraction,
    scheduleExtraction,
    validateMLResponse,
    createClaimsIdempotent,
    classifyError,
    MAX_RETRIES,
};
