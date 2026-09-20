/**
 * Verification Routes (Phase 4)
 *
 * Implements the Claim Verification & Evidence Generation endpoints.
 *
 * Security model:
 *   - All routes require authentication (protect middleware)
 *   - Candidate routes scope to req.user._id (IDOR prevention)
 *   - Recruiter evidence access scoped to authorized org context
 */

const express = require('express');
const { protect, authorize, requireUserType } = require('../middlewares/auth');
const {
    getClaim,
    getClaimEvidence,
    initiateClaim,
    getSession,
    submitAnswer,
    completeSession,
    getEvidence,
    getCandidateEvidenceForRecruiter,
} = require('../controllers/verificationController');

const router = express.Router();

// Per-route authentication (not blanket router.use) to avoid catching unrelated paths
// since this router is mounted at the API_BASE prefix.

// ── Claim detail and evidence (candidate owns their own claims) ───────────────
router.get('/claims/:id',          protect, getClaim);
router.get('/claims/:id/evidence', protect, getClaimEvidence);
router.post('/claims/:id/verify',  protect, initiateClaim);

// ── Verification session ──────────────────────────────────────────────────────
router.get('/verification/:id',             protect, getSession);
router.post('/verification/:id/answer',     protect, submitAnswer);
router.post('/verification/:id/complete',   protect, completeSession);

// ── Evidence (candidate: own evidence only) ───────────────────────────────────
router.get('/evidence/:id', protect, getEvidence);

// ── Evidence (recruiter read-only view) ───────────────────────────────────────
router.get(
    '/evidence/candidate/:candidateId',
    protect,
    requireUserType('recruiter', 'placement_officer'),
    getCandidateEvidenceForRecruiter
);

module.exports = router;
