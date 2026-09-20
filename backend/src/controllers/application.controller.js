const Application = require('../models/Application');
const Job = require('../models/Job');
const Organization = require('../models/Organization');
const VerificationSession = require('../models/VerificationSession');
const { calculateEvidenceMatch } = require('../services/evidenceMatchingService');
const { ApiError } = require('../middlewares/errorHandler');

/**
 * Helper to log timeline events
 */
const logTimelineEvent = async (application, eventType, actorId, summary, metadata = {}) => {
    application.timeline.push({
        eventType,
        actor: actorId,
        summary,
        metadata,
        timestamp: new Date()
    });
};

/**
 * Apply to a Job
 * POST /api/v1/jobs/:jobId/applications
 */
const applyToJob = async (req, res, next) => {
    try {
        if (req.user.userType !== 'student') {
            throw new ApiError(403, 'Only students can apply to jobs');
        }

        const jobId = req.params.jobId;
        const job = await Job.findById(jobId);
        
        if (!job) throw new ApiError(404, 'Job not found');
        if (job.status !== 'PUBLISHED') throw new ApiError(400, 'Job is not open for applications');

        // Application deadline enforcement
        if (job.applicationDeadline && new Date() > new Date(job.applicationDeadline)) {
            throw new ApiError(400, 'Application deadline has passed');
        }

        // Prevent duplicates
        const existing = await Application.findOne({ job: jobId, candidate: req.user._id });
        if (existing) {
            throw new ApiError(409, 'You have already applied to this job');
        }

        // Calculate match snapshot
        const matchSnapshot = await calculateEvidenceMatch(job.requirements, req.user._id);

        const application = new Application({
            job: jobId,
            candidate: req.user._id,
            organization: job.organization,
            initialMatchSnapshot: matchSnapshot,
            currentMatchSnapshot: matchSnapshot,
            status: 'APPLIED',
            timeline: []
        });

        await logTimelineEvent(
            application, 
            'APPLICATION_CREATED', 
            req.user._id, 
            'Student submitted application', 
            { matchScore: matchSnapshot.overallMatch }
        );

        await application.save();

        res.status(201).json({
            success: true,
            data: { application }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get Applications for a Job (Recruiter)
 * GET /api/v1/jobs/:jobId/applications
 */
const getJobApplications = async (req, res, next) => {
    try {
        const jobId = req.params.jobId;
        const job = await Job.findById(jobId);
        if (!job) throw new ApiError(404, 'Job not found');

        const org = await Organization.findOne({ recruiters: req.user._id });
        if (!org || org._id.toString() !== job.organization.toString()) {
            throw new ApiError(403, 'Not authorized');
        }

        const applications = await Application.find({ job: jobId })
            .populate('candidate', 'name email currentRole')
            .sort({ appliedAt: -1 })
            .lean();

        res.status(200).json({
            success: true,
            data: {
                count: applications.length,
                applications
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get single application
 * GET /api/v1/applications/:id
 */
const getApplicationById = async (req, res, next) => {
    try {
        const application = await Application.findById(req.params.id)
            .populate('candidate', 'name email')
            .populate('job', 'title organization requirements')
            .populate('verificationRequests.verificationSessionId')
            .lean();

        if (!application) throw new ApiError(404, 'Application not found');

        if (req.user.userType === 'student') {
            if (application.candidate._id.toString() !== req.user._id.toString()) {
                throw new ApiError(403, 'Not authorized');
            }
        } else if (req.user.userType === 'recruiter') {
            const org = await Organization.findOne({ recruiters: req.user._id });
            if (!org || org._id.toString() !== application.organization.toString()) {
                throw new ApiError(403, 'Not authorized');
            }
        }

        res.status(200).json({
            success: true,
            data: { application }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Valid application status transitions.
 * Key = current status, Value = array of allowed next statuses.
 */
const VALID_TRANSITIONS = {
    'APPLIED':      ['SCREENING', 'REJECTED', 'WITHDRAWN'],
    'SCREENING':    ['ASSESSMENT', 'INTERVIEW', 'REJECTED', 'WITHDRAWN'],
    'ASSESSMENT':   ['INTERVIEW', 'SHORTLISTED', 'REJECTED', 'WITHDRAWN'],
    'INTERVIEW':    ['SHORTLISTED', 'OFFER', 'REJECTED', 'WITHDRAWN'],
    'SHORTLISTED':  ['OFFER', 'REJECTED', 'WITHDRAWN'],
    'OFFER':        ['HIRED', 'REJECTED', 'WITHDRAWN'],
    'HIRED':        [],
    'REJECTED':     [],
    'WITHDRAWN':    [],
    'FAILED':       [],
    'SUBMITTING':   ['APPLIED', 'FAILED'],
};

/**
 * Update Application Status (Recruiter only)
 * PATCH /api/v1/applications/:id/status
 */
const updateApplicationStatus = async (req, res, next) => {
    try {
        const { status } = req.body;

        if (!status) throw new ApiError(400, 'status is required');

        const application = await Application.findById(req.params.id);
        if (!application) throw new ApiError(404, 'Application not found');

        const org = await Organization.findOne({ recruiters: req.user._id });
        if (!org || org._id.toString() !== application.organization.toString()) {
            throw new ApiError(403, 'Not authorized');
        }

        const oldStatus = application.status;

        // Validate state transition
        const allowedNext = VALID_TRANSITIONS[oldStatus];
        if (!allowedNext) {
            throw new ApiError(400, `Application is in terminal state '${oldStatus}' and cannot be changed`);
        }
        if (!allowedNext.includes(status)) {
            throw new ApiError(400, `Invalid transition: '${oldStatus}' → '${status}'. Allowed: ${allowedNext.join(', ') || 'none'}`);
        }

        application.status = status;

        await logTimelineEvent(
            application,
            'STATUS_CHANGED',
            req.user._id,
            `Status changed from ${oldStatus} to ${status}`,
            { oldStatus, newStatus: status }
        );

        await application.save();

        res.status(200).json({
            success: true,
            data: { application }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Request Verification from Candidate (Recruiter only)
 * POST /api/v1/applications/:id/verification-request
 */
const requestVerification = async (req, res, next) => {
    try {
        const { skill } = req.body;
        const application = await Application.findById(req.params.id).populate('job');
        
        if (!application) throw new ApiError(404, 'Application not found');

        const org = await Organization.findOne({ recruiters: req.user._id });
        if (!org || org._id.toString() !== application.organization.toString()) {
            throw new ApiError(403, 'Not authorized');
        }

        application.verificationRequests.push({
            skill,
            status: 'PENDING',
            requestedBy: req.user._id
        });

        await logTimelineEvent(
            application, 
            'VERIFICATION_REQUESTED', 
            req.user._id, 
            `Recruiter requested verification for ${skill}`, 
            { skill }
        );

        await application.save();

        res.status(200).json({
            success: true,
            data: { application }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Get My Applications (Student)
 * GET /api/v1/applications/me
 */
const getMyApplications = async (req, res, next) => {
    try {
        if (req.user.userType !== 'student') throw new ApiError(403, 'Only students');
        
        const applications = await Application.find({ candidate: req.user._id })
            .populate({
                path: 'job',
                populate: { path: 'organization', select: 'name logo' }
            })
            .sort({ appliedAt: -1 })
            .lean();

        res.status(200).json({
            success: true,
            data: {
                count: applications.length,
                applications
            }
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    applyToJob,
    getJobApplications,
    getApplicationById,
    updateApplicationStatus,
    requestVerification,
    getMyApplications
};
