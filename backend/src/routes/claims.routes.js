const express = require('express');
const { protect, requireUserType } = require('../middlewares/auth');
const { getMyClaims, getCandidateClaims } = require('../controllers/claims.controller');

const router = express.Router();

// Candidate accessing their own claims
router.get('/me', protect, getMyClaims);

// Recruiters or Admins (by userType or role) accessing a candidate's claims
// The controller enforces org-scoping internally for non-admin recruiters
router.get('/candidate/:candidateId', protect, requireUserType('recruiter', 'placement_officer'), getCandidateClaims);

module.exports = router;
