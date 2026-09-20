/**
 * Resume Controller
 * 
 * Handles:
 * - Resume file upload
 * - Parsing text from resume
 * - Saving to database
 * - Retrieving user's resumes
 */

const fs = require('fs');
const axios = require('axios');
const config = require('../config/env');
const Resume = require('../models/Resume');
const User = require('../models/User');
const Claim = require('../models/Claim');
const { parseResume } = require('../utils/resumeParser');
const { ApiError } = require('../middlewares/errorHandler');
const { runPlacementReadinessPipeline } = require('../services/readinessPipeline');
const PlacementReadiness = require('../models/PlacementReadiness');
const { scheduleExtraction, runExtraction } = require('../services/claimExtractionService');

/**
 * Upload and parse a new resume
 * POST /api/v1/resume/upload
 */
const uploadResume = async (req, res, next) => {
    try {
        if (!req.file) {
            throw new ApiError(400, 'No file uploaded');
        }

        // 1. Parse text from file
        let extractedText;
        try {
            extractedText = await parseResume(req.file);
        } catch (parseError) {
            // Clean up file if parsing fails
            fs.unlinkSync(req.file.path);
            throw parseError;
        }

        if (!extractedText || extractedText.length < 50) {
            // Clean up
            fs.unlinkSync(req.file.path);
            throw new ApiError(400, 'Could not extract enough text from resume. Please ensure it is text-based (not scanned image).');
        }

        // 2. Save to database
        const resume = await Resume.create({
            user: req.user._id,
            originalName: req.file.originalname,
            fileName: req.file.filename,
            fileType: req.file.mimetype,
            fileSize: req.file.size,
            filePath: req.file.path,
            extractedText: extractedText,
            status: 'uploaded', // Ready for analysis
        });

        // 3. Update user profile
        await User.findByIdAndUpdate(req.user._id, {
            hasUploadedResume: true,
            profileCompleteness: Math.max(req.user.profileCompleteness || 0, 50), // Resume bumps progress
        });

        // 4. Send response (extraction status visible immediately)
        res.status(201).json({
            success: true,
            message: 'Resume uploaded. Claim extraction started.',
            data: {
                resume: {
                    _id: resume._id,
                    originalFilename: resume.originalName,
                    fileType: resume.fileType,
                    fileSize: resume.fileSize,
                    status: resume.status,
                    extractionStatus: resume.extractionStatus,
                    createdAt: resume.createdAt,
                    textLength: extractedText.length,
                    preview: extractedText.substring(0, 200) + '...',
                },
            },
        });

        // 5. Schedule reliable extraction with retry/backoff
        scheduleExtraction(resume._id.toString(), req.user._id.toString());
    } catch (error) {
        next(error);
    }
};

/**
 * Get all resumes for current user
 * GET /api/v1/resume
 */
const getMyResumes = async (req, res, next) => {
    try {
        const resumes = await Resume.find({ user: req.user._id })
            .select('-extractedText') // Exclude heavy text
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            data: {
                count: resumes.length,
                resumes,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get specific resume details
 * GET /api/v1/resume/:id
 */
const getResumeById = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({
            _id: req.params.id,
            user: req.user._id, // Ensure ownership
        });

        if (!resume) {
            throw new ApiError(404, 'Resume not found');
        }

        res.status(200).json({
            success: true,
            data: {
                resume,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Delete a resume
 * DELETE /api/v1/resume/:id
 */
const deleteResume = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({
            _id: req.params.id,
            user: req.user._id,
        });

        if (!resume) {
            throw new ApiError(404, 'Resume not found');
        }

        // 1. Delete file from filesystem
        if (fs.existsSync(resume.filePath)) {
            try {
                fs.unlinkSync(resume.filePath);
            } catch (err) {
                console.error('Failed to delete file:', err);
                // Continue to delete DB record even if file deletion fails
            }
        }

        // 2. Delete from database
        await Resume.deleteOne({ _id: resume._id });

        // 3. Check if user has other resumes
        const count = await Resume.countDocuments({ user: req.user._id });
        if (count === 0) {
            await User.findByIdAndUpdate(req.user._id, { hasUploadedResume: false });
        }

        res.status(200).json({
            success: true,
            message: 'Resume deleted successfully',
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Run end-to-end placement readiness evaluation
 * POST /api/v1/resume/parse
 * Body: { resumeId: "...", targetRole: "..." }
 */
const parseResumePipeline = async (req, res, next) => {
    try {
        const { resumeId, targetRole } = req.body;
        if (!resumeId || !targetRole) {
            throw new ApiError(400, 'Please provide resumeId and targetRole');
        }

        const readinessDoc = await runPlacementReadinessPipeline(req.user._id, resumeId, targetRole);

        res.status(200).json({
            success: true,
            message: 'Placement readiness pipeline completed successfully',
            data: {
                readiness: readinessDoc
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get placement readiness score details
 * GET /api/v1/resume/placement-score/:candidateId
 */
/**
 * Helper to resolve target user ID and enforce ownership/permission check
 */
const resolveTargetUserId = (req) => {
    const { candidateId } = req.params;
    if (!candidateId || candidateId === 'undefined' || candidateId === 'me' || candidateId === 'self') {
        return req.user._id;
    }
    const reqUserIdStr = req.user._id.toString();
    const candidateIdStr = candidateId.toString();

    // Allow access if: same user, admin/superadmin role, or recruiter/placement_officer userType
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isRecruiter = req.user.userType === 'recruiter' || req.user.userType === 'placement_officer';

    if (candidateIdStr !== reqUserIdStr && !isAdmin && !isRecruiter) {
        throw new ApiError(403, 'Forbidden: You do not have permission to access another user\'s data');
    }
    return candidateId;
};

/**
 * Get placement readiness score details
 * GET /api/v1/resume/placement-score/:candidateId
 */
const getPlacementReadinessScore = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const readiness = await PlacementReadiness.findOne({ user: targetUserId })
            .sort({ createdAt: -1 });

        if (!readiness) {
            throw new ApiError(404, 'No placement readiness data found for this candidate');
        }

        res.status(200).json({
            success: true,
            data: {
                readinessScore: readiness.readinessScore,
                categoryScores: readiness.categoryScores
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get skill gap metrics
 * GET /api/v1/resume/skill-gap/:candidateId
 */
const getSkillGaps = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const readiness = await PlacementReadiness.findOne({ user: targetUserId })
            .sort({ createdAt: -1 });

        if (!readiness) {
            throw new ApiError(404, 'No placement readiness data found for this candidate');
        }

        res.status(200).json({
            success: true,
            data: {
                skillGap: readiness.skillGap
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get AI learning recommendations
 * GET /api/v1/resume/recommendations/:candidateId
 */
const getRecommendations = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const readiness = await PlacementReadiness.findOne({ user: targetUserId })
            .sort({ createdAt: -1 });

        if (!readiness) {
            throw new ApiError(404, 'No placement readiness data found for this candidate');
        }

        res.status(200).json({
            success: true,
            data: {
                recommendations: readiness.recommendations
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get evidence log verification details
 * GET /api/v1/resume/evidence/:candidateId
 */
const getEvidenceList = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const readiness = await PlacementReadiness.findOne({ user: targetUserId })
            .sort({ createdAt: -1 });

        if (!readiness) {
            throw new ApiError(404, 'No placement readiness data found for this candidate');
        }

        res.status(200).json({
            success: true,
            data: {
                evidence: readiness.evidence
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get GitHub repositories & commit metrics
 * GET /api/v1/resume/github-analysis/:candidateId
 */
const getGithubAnalysis = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const readiness = await PlacementReadiness.findOne({ user: targetUserId })
            .sort({ createdAt: -1 });

        if (!readiness) {
            throw new ApiError(404, 'No placement readiness data found for this candidate');
        }

        res.status(200).json({
            success: true,
            data: {
                githubAnalysis: readiness.githubAnalysis
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get placement readiness assessment history
 * GET /api/v1/resume/history/:candidateId
 */
const getReadinessHistory = async (req, res, next) => {
    try {
        const targetUserId = resolveTargetUserId(req);
        const history = await PlacementReadiness.find({ user: targetUserId })
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            data: {
                count: history.length,
                history
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get extraction status for a resume
 * GET /api/v1/resume/:id/extraction-status
 */
const getExtractionStatus = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({
            _id: req.params.id,
            user: req.user._id,
        }).select('extractionStatus extractionStartedAt extractionCompletedAt extractionFailedAt extractionRetryCount extractionError extractionClaimsCount');

        if (!resume) {
            throw new ApiError(404, 'Resume not found');
        }

        res.status(200).json({
            success: true,
            data: {
                extractionStatus: resume.extractionStatus,
                startedAt: resume.extractionStartedAt,
                completedAt: resume.extractionCompletedAt,
                failedAt: resume.extractionFailedAt,
                retryCount: resume.extractionRetryCount,
                claimsCount: resume.extractionClaimsCount,
                error: resume.extractionStatus === 'FAILED' ? {
                    code: resume.extractionError?.code || null,
                    message: resume.extractionError?.message || null,
                    retryable: resume.extractionError?.retryable ?? false,
                } : null,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Retry failed extraction
 * POST /api/v1/resume/:id/retry-extraction
 */
const retryExtraction = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({
            _id: req.params.id,
            user: req.user._id,
        });

        if (!resume) {
            throw new ApiError(404, 'Resume not found');
        }

        if (resume.extractionStatus === 'PROCESSING') {
            throw new ApiError(409, 'Extraction is already in progress');
        }

        if (resume.extractionStatus === 'COMPLETED') {
            throw new ApiError(409, 'Extraction already completed successfully');
        }

        const result = await runExtraction(req.params.id, req.user._id.toString());

        res.status(200).json({
            success: true,
            message: result.status === 'COMPLETED'
                ? `Extraction completed. ${result.claimsCount} claims extracted.`
                : `Extraction ${result.status.toLowerCase()}. ${result.error?.message || ''}`,
            data: {
                extractionStatus: result.status,
                claimsCount: result.claimsCount,
                error: result.error || null,
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    uploadResume,
    getMyResumes,
    getResumeById,
    deleteResume,
    parseResumePipeline,
    getPlacementReadinessScore,
    getSkillGaps,
    getRecommendations,
    getEvidenceList,
    getGithubAnalysis,
    getReadinessHistory,
    getExtractionStatus,
    retryExtraction,
};
