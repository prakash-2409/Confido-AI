/**
 * Verification Controller (Phase 4)
 *
 * Implements the Claim → Verification → Evidence → Confidence loop.
 *
 * Routes:
 *   GET  /api/v1/claims/:id              — Single claim with evidence summary
 *   POST /api/v1/claims/:id/verify       — Initiate verification session
 *   GET  /api/v1/verification/:id        — Get session state
 *   POST /api/v1/verification/:id/answer — Submit answer
 *   POST /api/v1/verification/:id/complete — Complete session, create Evidence
 *   GET  /api/v1/evidence/:id            — Single evidence record
 *   GET  /api/v1/claims/:id/evidence     — All evidence for a claim
 *
 * SECURITY:
 *   - Every handler enforces candidate ownership via req.user._id
 *   - Recruiters cannot access candidate evidence (separate recruiter route handles that)
 *   - IDOR is prevented by always scoping queries to { candidate: req.user._id }
 */

const mongoose = require('mongoose');
const Claim = require('../models/Claim');
const Evidence = require('../models/Evidence');
const VerificationSession = require('../models/VerificationSession');
const VerificationNode = require('../models/VerificationNode');
const { ApiError } = require('../middlewares/errorHandler');
const { sanitizeAnswer } = require('../services/answerEvaluator');
const {
    selectVerificationStrategy,
    generateClaimTargetedQuestions,
    evaluateVerificationSession,
    createEvidence,
    recalculateVerificationNode,
} = require('../services/claimVerificationService');
const logger = require('../config/logger');
const config = require('../config/env');

// ── Helper: resolve LLM provider metadata ────────────────────────────────────
const getLLMProviderName = () => config.llm?.provider || 'local_heuristic';

// ────────────────────────────────────────────────────────────────────────────────
// GET /api/v1/claims/:id
// Get a single claim with its evidence summary (candidate only)
// ────────────────────────────────────────────────────────────────────────────────
const getClaim = async (req, res, next) => {
    try {
        const claim = await Claim.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!claim) throw new ApiError(404, 'Claim not found');

        // Get evidence summary for this claim
        const evidence = await Evidence.find({ claim: claim._id, candidate: req.user._id })
            .select('evidenceScore confidenceContribution sourceMechanism createdAt evaluatorMetadata.evaluatedAt')
            .sort({ createdAt: -1 });

        const node = await VerificationNode.findOne({ claim: claim._id, candidate: req.user._id });

        res.status(200).json({
            success: true,
            data: {
                claim,
                evidenceCount: evidence.length,
                evidenceSummary: evidence,
                verificationNode: node
                    ? {
                          verificationStatus: node.verificationStatus,
                          confidenceScore: node.confidenceScore,
                          lastEvaluatedAt: node.lastEvaluatedAt,
                      }
                    : null,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// GET /api/v1/claims/:id/evidence
// All evidence for a specific claim (candidate only)
// ────────────────────────────────────────────────────────────────────────────────
const getClaimEvidence = async (req, res, next) => {
    try {
        const claim = await Claim.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!claim) throw new ApiError(404, 'Claim not found');

        const evidence = await Evidence.find({
            claim: claim._id,
            candidate: req.user._id,
        }).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            data: { evidence },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// POST /api/v1/claims/:id/verify
// Initiate a verification session for a claim
// ────────────────────────────────────────────────────────────────────────────────
const initiateClaim = async (req, res, next) => {
    try {
        const claim = await Claim.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!claim) throw new ApiError(404, 'Claim not found');

        // Prevent duplicate active sessions
        if (claim.activeSessionId) {
            const existingSession = await VerificationSession.findById(claim.activeSessionId);
            if (existingSession && existingSession.status === 'in_progress') {
                return res.status(200).json({
                    success: true,
                    message: 'A verification session is already active for this claim.',
                    data: { session: existingSession },
                });
            }
        }

        // 1. Select strategy
        const strategy = selectVerificationStrategy(claim);

        // 2. Generate targeted questions
        const questions = await generateClaimTargetedQuestions(claim, strategy);

        // 3. Create session
        const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours
        const session = await VerificationSession.create({
            candidate: req.user._id,
            claimIds: [claim._id],
            verificationMethod: strategy.method,
            strategyRationale: strategy.rationale,
            status: 'in_progress',
            questions,
            answers: [],
            startedAt: new Date(),
            expiresAt,
        });

        // 4. Update claim: mark as verifying, store session ref
        await Claim.findByIdAndUpdate(claim._id, {
            status: 'verifying',
            verificationMethod: strategy.method,
            activeSessionId: session._id,
        });

        res.status(201).json({
            success: true,
            message: 'Verification session started.',
            data: {
                session: {
                    _id: session._id,
                    verificationMethod: session.verificationMethod,
                    strategyRationale: session.strategyRationale,
                    status: session.status,
                    questions: session.questions,
                    totalQuestions: session.questions.length,
                    expiresAt: session.expiresAt,
                },
                claim: {
                    _id: claim._id,
                    value: claim.value,
                    type: claim.type,
                    status: 'verifying',
                },
            },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// GET /api/v1/verification/:id
// Get session state (candidate only)
// ────────────────────────────────────────────────────────────────────────────────
const getSession = async (req, res, next) => {
    try {
        const session = await VerificationSession.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!session) throw new ApiError(404, 'Verification session not found');

        // Check expiry
        if (session.status === 'in_progress' && session.expiresAt && new Date() > session.expiresAt) {
            session.status = 'expired';
            await session.save();
        }

        res.status(200).json({
            success: true,
            data: {
                session: {
                    _id: session._id,
                    verificationMethod: session.verificationMethod,
                    strategyRationale: session.strategyRationale,
                    status: session.status,
                    questions: session.questions,
                    answeredCount: session.answers.length,
                    totalQuestions: session.questions.length,
                    expiresAt: session.expiresAt,
                    startedAt: session.startedAt,
                    completedAt: session.completedAt,
                },
            },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// POST /api/v1/verification/:id/answer
// Submit an answer to a verification question
// ────────────────────────────────────────────────────────────────────────────────
const submitAnswer = async (req, res, next) => {
    try {
        const { questionId, answerText } = req.body;

        if (!questionId || !answerText) {
            throw new ApiError(400, 'questionId and answerText are required');
        }

        const session = await VerificationSession.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!session) throw new ApiError(404, 'Verification session not found');
        if (session.status !== 'in_progress') {
            throw new ApiError(409, `Session is ${session.status} and cannot accept new answers`);
        }

        // Check expiry
        if (session.expiresAt && new Date() > session.expiresAt) {
            session.status = 'expired';
            await session.save();
            throw new ApiError(410, 'Verification session has expired');
        }

        // Validate question belongs to this session
        const question = session.questions.find(q => q.id === questionId);
        if (!question) throw new ApiError(400, 'Question not found in this session');

        // Check for duplicate answer (idempotency)
        const alreadyAnswered = session.answers.some(a => a.questionId === questionId);
        if (alreadyAnswered) throw new ApiError(409, 'This question has already been answered');

        // AI SAFETY: sanitize before any processing
        const cleanAnswer = sanitizeAnswer(answerText);
        if (!cleanAnswer || cleanAnswer.length < 10) {
            throw new ApiError(400, 'Answer is too short or empty after sanitization');
        }

        session.answers.push({
            questionId,
            questionText: question.questionText,
            answerText: cleanAnswer, // store sanitized version only
            answeredAt: new Date(),
        });

        await session.save();

        res.status(200).json({
            success: true,
            data: {
                answeredCount: session.answers.length,
                totalQuestions: session.questions.length,
                isComplete: session.answers.length >= session.questions.length,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// POST /api/v1/verification/:id/complete
// Complete session — evaluate, create Evidence, recalculate VerificationNode
// ────────────────────────────────────────────────────────────────────────────────
const completeSession = async (req, res, next) => {
    try {
        const session = await VerificationSession.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!session) throw new ApiError(404, 'Verification session not found');
        if (session.status === 'completed') {
            throw new ApiError(409, 'Session is already completed');
        }
        if (session.status !== 'in_progress') {
            throw new ApiError(409, `Session cannot be completed from status: ${session.status}`);
        }

        if (session.answers.length === 0) {
            throw new ApiError(400, 'Cannot complete session with no answers submitted');
        }

        // Load primary claim
        const primaryClaimId = session.claimIds[0];
        const claim = await Claim.findById(primaryClaimId);
        if (!claim) throw new ApiError(404, 'Associated claim not found');

        // ── STEP 1: Evaluate session ──────────────────────────────────────────
        let evaluation;
        try {
            evaluation = await evaluateVerificationSession(session, claim);
        } catch (evalErr) {
            // Log failure, don't silently mark as verified
            session.errorLog.push({
                stage: 'evaluation',
                message: evalErr.message,
                retryable: true,
            });
            session.status = 'failed';
            session.completedAt = new Date();
            await session.save();

            // Reset claim status
            await Claim.findByIdAndUpdate(claim._id, {
                status: 'unverified',
                activeSessionId: null,
            });

            throw new ApiError(500, 'Evaluation failed. Session marked as failed. Please retry.');
        }

        session.sessionEvaluation = evaluation;

        // ── STEP 2: Create immutable Evidence record ──────────────────────────
        let evidence;
        try {
            evidence = await createEvidence(
                session,
                claim,
                null, // capability mapping — Phase 5
                evaluation,
                getLLMProviderName()
            );
        } catch (evErr) {
            session.errorLog.push({
                stage: 'evidence_creation',
                message: evErr.message,
                retryable: true,
            });
            session.status = 'failed';
            session.completedAt = new Date();
            await session.save();

            await Claim.findByIdAndUpdate(claim._id, {
                status: 'unverified',
                activeSessionId: null,
            });

            throw new ApiError(500, 'Evidence creation failed. Session marked as failed. Please retry.');
        }

        // ── STEP 3: Recalculate VerificationNode ──────────────────────────────
        let node;
        try {
            node = await recalculateVerificationNode(claim._id, session.candidate);
        } catch (nodeErr) {
            logger.error(`VerificationNode recalculation failed for claim ${claim._id}: ${nodeErr.message}`);
            // Evidence is already created — log but don't fail the request
            session.errorLog.push({
                stage: 'node_recalculation',
                message: nodeErr.message,
                retryable: true,
            });
        }

        // ── STEP 4: Recalculate Application match snapshots ────────────────────
        // All active applications for this candidate should reflect updated evidence
        try {
            const Application = require('../models/Application');
            const Job = require('../models/Job');
            const { calculateEvidenceMatch } = require('../services/evidenceMatchingService');

            const activeApplications = await Application.find({
                candidate: session.candidate,
                status: { $nin: ['REJECTED', 'WITHDRAWN', 'HIRED'] },
            }).populate('job', 'requirements');

            for (const app of activeApplications) {
                if (app.job?.requirements?.length > 0) {
                    const newMatch = await calculateEvidenceMatch(app.job.requirements, session.candidate);
                    app.currentMatchSnapshot = newMatch;
                    app.timeline.push({
                        eventType: 'MATCH_RECALCULATED',
                        actor: session.candidate,
                        summary: `Match recalculated after verification (${node?.verificationStatus || 'updated'})`,
                        metadata: { overallMatch: newMatch.overallMatch, trigger: 'verification_completed' },
                        timestamp: new Date(),
                    });
                    await app.save();
                }
            }

            if (activeApplications.length > 0) {
                logger.info(`Recalculated match for ${activeApplications.length} application(s) after verification of claim ${claim._id}`);
            }
        } catch (matchErr) {
            logger.error(`Match recalculation failed after verification: ${matchErr.message}`);
        }

        // ── STEP 5: Update session and claim ─────────────────────────────────
        session.status = 'completed';
        session.completedAt = new Date();
        session.evidenceIds = [evidence._id];
        await session.save();

        // Determine new claim status from node
        const newClaimStatus = node?.verificationStatus === 'VERIFIED' ? 'verified'
            : node?.verificationStatus === 'CONTRADICTED' ? 'refuted'
            : 'unverified';

        await Claim.findByIdAndUpdate(claim._id, {
            status: newClaimStatus,
            activeSessionId: null,
            lastVerifiedAt: new Date(),
        });

        res.status(200).json({
            success: true,
            message: 'Verification session completed.',
            data: {
                evidence: {
                    _id: evidence._id,
                    evidenceScore: evidence.evidenceScore,
                    confidenceContribution: evidence.confidenceContribution,
                    structuredEvaluation: evidence.structuredEvaluation,
                },
                verificationStatus: node?.verificationStatus || 'UNVERIFIED',
                confidenceScore: node?.confidenceScore || 0,
                claimStatus: newClaimStatus,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// GET /api/v1/evidence/:id
// Get a single evidence record (candidate = own evidence only)
// ────────────────────────────────────────────────────────────────────────────────
const getEvidence = async (req, res, next) => {
    try {
        const evidence = await Evidence.findOne({
            _id: req.params.id,
            candidate: req.user._id, // IDOR guard
        });

        if (!evidence) throw new ApiError(404, 'Evidence not found');

        res.status(200).json({
            success: true,
            data: { evidence },
        });
    } catch (err) {
        next(err);
    }
};

// ────────────────────────────────────────────────────────────────────────────────
// GET /api/v1/evidence/candidate/:candidateId  (Recruiter access)
// Organization-scoped: recruiter can only view evidence for candidates who have
// applied to their organization's jobs.
// ────────────────────────────────────────────────────────────────────────────────
const getCandidateEvidenceForRecruiter = async (req, res, next) => {
    try {
        const { candidateId } = req.params;
        const Organization = require('../models/Organization');
        const Application = require('../models/Application');

        // SECURITY: Verify recruiter belongs to an organization
        const org = await Organization.findOne({ recruiters: req.user._id });
        if (!org) {
            throw new ApiError(403, 'You are not associated with any organization');
        }

        // SECURITY: Verify candidate has applied to this organization's jobs
        const hasApplication = await Application.exists({
            candidate: candidateId,
            organization: org._id,
        });

        if (!hasApplication) {
            throw new ApiError(403, 'You do not have access to this candidate\'s evidence');
        }

        // Recruiters can only read evidence summaries — not full evaluation detail
        const evidence = await Evidence.find({ candidate: candidateId })
            .select('claim sourceMechanism evidenceScore confidenceContribution createdAt evaluatorMetadata.evaluatedAt structuredEvaluation.supported_claims structuredEvaluation.evaluationMethod')
            .sort({ createdAt: -1 });

        const node = await VerificationNode.find({ candidate: candidateId })
            .populate('claim', 'value type status');

        res.status(200).json({
            success: true,
            data: { evidence, verificationNodes: node },
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getClaim,
    getClaimEvidence,
    initiateClaim,
    getSession,
    submitAnswer,
    completeSession,
    getEvidence,
    getCandidateEvidenceForRecruiter,
};
