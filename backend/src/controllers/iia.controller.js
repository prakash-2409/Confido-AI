/**
 * IIA Controller — Interview Intelligence Analysis Integration
 *
 * Bridges the Confido platform with the standalone IIA engine.
 * All routes require authentication + recruiter/placement_officer userType.
 * All queries are scoped to the recruiter's organization.
 */

const iiaService = require('../services/iiaService');
const { ApiError } = require('../middlewares/errorHandler');
const Organization = require('../models/Organization');
const Application = require('../models/Application');
const logger = require('../config/logger');

const getRecruiterOrg = async (userId) => {
    const org = await Organization.findOne({ recruiters: userId });
    if (!org) {
        throw new ApiError(403, 'You are not associated with any organization.');
    }
    return org;
};

const wrapIIAError = (error) => {
    if (error instanceof ApiError) return error;
    if (error.isAxiosError) {
        const status = error.response?.status;
        const detail = error.response?.data?.detail;
        if (status === 404) return new ApiError(404, detail || 'IIA session not found');
        if (status === 400) return new ApiError(400, detail || 'Bad request to IIA service');
        if (status === 409) return new ApiError(409, detail || 'IIA conflict');
        if (status === 413) return new ApiError(413, detail || 'File too large');
        if (error.code === 'ECONNREFUSED' || error.code === 'ECONNABORTED') {
            return new ApiError(502, 'Interview Intelligence service is not running. Start IIA on port 8001.');
        }
        return new ApiError(502, detail || 'Interview Intelligence service error');
    }
    return error;
};

/**
 * GET /api/v1/recruiter/iia/health
 */
const getHealth = async (req, res, next) => {
    try {
        const healthy = await iiaService.checkHealth();
        res.status(200).json({
            success: true,
            data: { iiaAvailable: healthy },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

/**
 * POST /api/v1/recruiter/iia/sessions
 */
const createSession = async (req, res, next) => {
    try {
        const org = await getRecruiterOrg(req.user._id);
        const { candidateId, candidateName, interviewType, durationMinutes } = req.body;

        if (!candidateName) {
            throw new ApiError(400, 'candidateName is required');
        }

        if (candidateId) {
            const hasApp = await Application.exists({ candidate: candidateId, organization: org._id });
            if (!hasApp) {
                throw new ApiError(403, 'Candidate has not applied to your organization');
            }
        }

        const session = await iiaService.createSession({
            candidateName,
            interviewType: interviewType || 'technical',
            durationMinutes: durationMinutes || 30,
        });

        logger.info(`IIA session created: ${session.session_id} by recruiter ${req.user._id} for "${candidateName}"`);

        res.status(201).json({
            success: true,
            data: {
                sessionId: session.session_id,
                status: session.status,
                message: session.message,
            },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

/**
 * POST /api/v1/recruiter/iia/sessions/:id/upload
 */
const uploadVideo = async (req, res, next) => {
    try {
        await getRecruiterOrg(req.user._id);
        const { id } = req.params;

        if (!req.file) {
            throw new ApiError(400, 'No video file uploaded. Send a file with field name "video".');
        }

        const allowedMimes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
        if (req.file.mimetype && !allowedMimes.includes(req.file.mimetype)) {
            throw new ApiError(400, `Unsupported video format: ${req.file.mimetype}. Use MP4, WebM, MOV, or AVI.`);
        }

        const result = await iiaService.uploadVideo(id, req.file.buffer, req.file.originalname);

        res.status(200).json({
            success: true,
            data: {
                sessionId: result.session_id,
                status: result.status,
                durationSeconds: result.duration_seconds,
                fps: result.fps,
                resolution: result.resolution,
            },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

/**
 * POST /api/v1/recruiter/iia/sessions/:id/analyze
 */
const startAnalysis = async (req, res, next) => {
    try {
        await getRecruiterOrg(req.user._id);
        const { id } = req.params;

        const result = await iiaService.startAnalysis(id);

        res.status(200).json({
            success: true,
            data: {
                sessionId: result.session_id,
                status: result.status,
                message: result.message,
            },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

/**
 * GET /api/v1/recruiter/iia/sessions/:id/status
 */
const getAnalysisStatus = async (req, res, next) => {
    try {
        await getRecruiterOrg(req.user._id);
        const { id } = req.params;

        const result = await iiaService.getAnalysisStatus(id);

        res.status(200).json({
            success: true,
            data: {
                sessionId: result.session_id,
                status: result.status,
                progress: result.progress,
                errors: result.errors,
            },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

/**
 * GET /api/v1/recruiter/iia/sessions/:id/results
 */
const getResults = async (req, res, next) => {
    try {
        await getRecruiterOrg(req.user._id);
        const { id } = req.params;

        const result = await iiaService.getResults(id);
        const data = result.results || {};

        const scores = data.scores || {};
        const isInsufficient = scores.insufficient_data === true;

        res.status(200).json({
            success: true,
            data: {
                sessionId: result.session_id,
                insufficientData: isInsufficient,
                scores: isInsufficient ? null : {
                    overall: scores.overall,
                    confidence: scores.confidence,
                    communication: scores.communication,
                    attention: scores.attention,
                    environment: scores.environment,
                    engagement: scores.engagement,
                },
                insufficiencyReason: isInsufficient ? scores.reason : null,
                candidateReport: data.candidate_report || null,
                recruiterReport: data.recruiter_report || null,
                events: data.events || null,
                videoSummary: data.video_summary || null,
            },
        });
    } catch (error) {
        next(wrapIIAError(error));
    }
};

module.exports = {
    getHealth,
    createSession,
    uploadVideo,
    startAnalysis,
    getAnalysisStatus,
    getResults,
};
