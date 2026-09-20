/**
 * Flagship E2E Workflow Test — P1 Core Validation
 *
 * Tests the complete student↔recruiter hiring loop:
 *   Student: Register → Upload → Claims → Verify → Apply
 *   Recruiter: Create Job → Publish → View Apps → Request Verification → Status Transitions
 *   Cross-check: Match recalculation, state machine, cross-user isolation
 */

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const axios = require('axios');
const app = require('../src/app');
const User = require('../src/models/User');
const Organization = require('../src/models/Organization');
const Job = require('../src/models/Job');
const Application = require('../src/models/Application');
const Claim = require('../src/models/Claim');
const Evidence = require('../src/models/Evidence');
const VerificationNode = require('../src/models/VerificationNode');
const VerificationSession = require('../src/models/VerificationSession');
const Resume = require('../src/models/Resume');

jest.setTimeout(90000);
jest.mock('axios');

describe('Flagship E2E Workflow', () => {
    let mongoServer;
    let studentCookie, studentUser;
    let recruiterCookie, recruiterUser;
    let org, job;
    let applicationId;
    let claimToVerify;
    let verificationSessionId;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();
        await mongoose.connect(mongoServer.getUri());
    });

    afterAll(async () => {
        await mongoose.disconnect();
        if (mongoServer) await mongoServer.stop();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 1: Student Onboarding
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 1: Student Onboarding', () => {
        test('1.1 Student registers', async () => {
            const res = await request(app)
                .post('/api/v1/auth/register')
                .send({ name: 'Alice Engineer', email: 'alice@student.com', password: 'password123' });
            expect(res.statusCode).toBe(201);
            studentCookie = res.headers['set-cookie'];
            studentUser = res.body.data.user;
            expect(studentUser.id).toBeDefined();
        });

        test('1.2 Student can login and get profile', async () => {
            const res = await request(app)
                .get('/api/v1/auth/me')
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.user.email).toBe('alice@student.com');
        });

        test('1.3 Student resume is created (simulated upload)', async () => {
            const resume = await Resume.create({
                user: studentUser.id,
                originalName: 'alice-resume.pdf',
                fileName: `alice-resume-${Date.now()}.pdf`,
                fileType: 'application/pdf',
                fileSize: 20000,
                filePath: '/tmp/alice-resume.pdf',
                extractedText: 'Alice Engineer. 3 years experience in Python, FastAPI, Docker, and React. Built a microservices e-commerce platform handling 10k RPM. Led team of 4 engineers.',
                status: 'uploaded',
                extractionStatus: 'PENDING',
            });
            expect(resume._id).toBeDefined();

            // Simulate successful extraction
            axios.post.mockResolvedValueOnce({
                data: {
                    claims: [
                        { type: 'Skill', value: 'Python', context: '3 years experience' },
                        { type: 'Skill', value: 'FastAPI', context: 'backend framework' },
                        { type: 'Skill', value: 'Docker', context: 'containerization' },
                        { type: 'Skill', value: 'React', context: 'frontend' },
                        { type: 'Project', value: 'E-commerce Platform', context: 'microservices handling 10k RPM' },
                    ]
                }
            });

            const { runExtraction } = require('../src/services/claimExtractionService');
            const result = await runExtraction(resume._id.toString(), studentUser.id);
            expect(result.status).toBe('COMPLETED');
            expect(result.claimsCount).toBe(5);
        });

        test('1.4 Claims are visible to student', async () => {
            const res = await request(app)
                .get('/api/v1/claims/me')
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.claims.length).toBe(5);
            expect(res.body.data.claims.every(c => c.status === 'unverified')).toBe(true);
            claimToVerify = res.body.data.claims.find(c => c.value === 'Python');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 2: Claim Verification
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 2: Claim Verification', () => {
        test('2.1 Student initiates verification for Python claim', async () => {
            const res = await request(app)
                .post(`/api/v1/claims/${claimToVerify._id}/verify`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(201);
            expect(res.body.data.session._id).toBeDefined();
            expect(res.body.data.session.status).toBe('in_progress');
            expect(res.body.data.session.questions.length).toBeGreaterThan(0);
            verificationSessionId = res.body.data.session._id;
        });

        test('2.2 Claim status changed to verifying', async () => {
            const claim = await Claim.findById(claimToVerify._id);
            expect(claim.status).toBe('verifying');
            expect(claim.activeSessionId.toString()).toBe(verificationSessionId);
        });

        test('2.3 Student submits answers', async () => {
            const session = await VerificationSession.findById(verificationSessionId);
            for (const question of session.questions) {
                const res = await request(app)
                    .post(`/api/v1/verification/${verificationSessionId}/answer`)
                    .set('Cookie', studentCookie)
                    .send({
                        questionId: question.id,
                        answerText: 'I have extensive experience with this technology, having used it in production systems for over 3 years including building REST APIs and implementing complex data pipelines.',
                    });
                expect(res.statusCode).toBe(200);
            }
        });

        test('2.4 Student completes verification session', async () => {
            const res = await request(app)
                .post(`/api/v1/verification/${verificationSessionId}/complete`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.evidence).toBeDefined();
            expect(res.body.data.evidence.evidenceScore).toBeGreaterThan(0);
            expect(['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED']).toContain(res.body.data.verificationStatus);
        });

        test('2.5 Evidence record exists in database', async () => {
            const evidence = await Evidence.find({ candidate: studentUser.id });
            expect(evidence.length).toBeGreaterThan(0);
            expect(evidence[0].structuredEvaluation).toBeDefined();
        });

        test('2.6 VerificationNode was created/updated', async () => {
            const node = await VerificationNode.findOne({ claim: claimToVerify._id, candidate: studentUser.id });
            expect(node).toBeTruthy();
            expect(node.confidenceScore).toBeGreaterThan(0);
            expect(['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED']).toContain(node.verificationStatus);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 3: Recruiter Setup & Job Creation
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 3: Recruiter Setup', () => {
        test('3.1 Recruiter registers', async () => {
            const res = await request(app)
                .post('/api/v1/auth/register')
                .send({ name: 'Bob Recruiter', email: 'bob@company.com', password: 'password123' });
            expect(res.statusCode).toBe(201);
            recruiterCookie = res.headers['set-cookie'];
            recruiterUser = res.body.data.user;
            await User.findByIdAndUpdate(recruiterUser.id, { userType: 'recruiter' });
        });

        test('3.2 Create organization for recruiter', async () => {
            org = await Organization.create({
                name: 'TechCorp Inc',
                organizationType: 'COMPANY',
                recruiters: [recruiterUser.id],
            });
            expect(org._id).toBeDefined();
        });

        test('3.3 Recruiter creates job with requirements', async () => {
            const res = await request(app)
                .post('/api/v1/jobs')
                .set('Cookie', recruiterCookie)
                .send({
                    title: 'Senior Backend Engineer',
                    description: 'Build scalable APIs with Python and Docker',
                    requirements: [
                        { skill: 'Python', type: 'REQUIRED' },
                        { skill: 'FastAPI', type: 'REQUIRED' },
                        { skill: 'Docker', type: 'REQUIRED' },
                        { skill: 'React', type: 'PREFERRED' },
                    ],
                });
            expect(res.statusCode).toBe(201);
            job = res.body.data.job;
            expect(job._id).toBeDefined();
        });

        test('3.4 Job is published', async () => {
            const res = await request(app)
                .patch(`/api/v1/jobs/${job._id}/status`)
                .set('Cookie', recruiterCookie)
                .send({ status: 'PUBLISHED' });
            expect(res.statusCode).toBe(200);
            expect(res.body.data.job.status).toBe('PUBLISHED');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 4: Student Applies
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 4: Application', () => {
        test('4.1 Student sees job with match preview', async () => {
            const res = await request(app)
                .get(`/api/v1/jobs/${job._id}`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.matchPreview).toBeDefined();
            expect(res.body.data.matchPreview.requirements).toBeDefined();
            // Python should show as CLAIMED or VERIFIED (depending on Node status)
            const pythonReq = res.body.data.matchPreview.requirements.find(r => r.skill === 'Python');
            expect(pythonReq).toBeDefined();
            expect(['VERIFIED', 'PARTIALLY_VERIFIED', 'CLAIMED']).toContain(pythonReq.status);
        });

        test('4.2 Student applies to job', async () => {
            const res = await request(app)
                .post(`/api/v1/jobs/${job._id}/applications`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(201);
            applicationId = res.body.data.application._id;
            expect(res.body.data.application.status).toBe('APPLIED');
            expect(res.body.data.application.initialMatchSnapshot).toBeDefined();
            expect(res.body.data.application.timeline.length).toBeGreaterThan(0);
        });

        test('4.3 Student can view their applications', async () => {
            const res = await request(app)
                .get('/api/v1/applications/me')
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.applications.length).toBe(1);
        });

        test('4.4 Duplicate application rejected', async () => {
            const res = await request(app)
                .post(`/api/v1/jobs/${job._id}/applications`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(409);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 5: Recruiter Views & Acts
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 5: Recruiter Workflow', () => {
        test('5.1 Recruiter sees application in their pipeline', async () => {
            const res = await request(app)
                .get(`/api/v1/jobs/${job._id}/applications`)
                .set('Cookie', recruiterCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.applications.length).toBe(1);
            expect(res.body.data.applications[0].candidate.name).toBe('Alice Engineer');
        });

        test('5.2 Recruiter sees candidate in their candidates list', async () => {
            const res = await request(app)
                .get('/api/v1/recruiter/candidates')
                .set('Cookie', recruiterCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.candidates.length).toBe(1);
            expect(res.body.data.candidates[0].name).toBe('Alice Engineer');
            expect(res.body.data.candidates[0].evidenceScore).toBeGreaterThanOrEqual(0);
        });

        test('5.3 Recruiter can view candidate detail with real evidence', async () => {
            const res = await request(app)
                .get(`/api/v1/recruiter/candidates/${studentUser.id}`)
                .set('Cookie', recruiterCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.candidate.skills.length).toBe(5);
            // Python should be verified or partially verified
            const pythonSkill = res.body.data.candidate.skills.find(s => s.name === 'Python');
            expect(pythonSkill).toBeDefined();
            expect(['VERIFIED', 'PARTIALLY_VERIFIED']).toContain(pythonSkill.status);
        });

        test('5.4 Recruiter requests Docker verification', async () => {
            const res = await request(app)
                .post(`/api/v1/applications/${applicationId}/verification-request`)
                .set('Cookie', recruiterCookie)
                .send({ skill: 'Docker' });
            expect(res.statusCode).toBe(200);
            const updated = res.body.data.application;
            expect(updated.verificationRequests.length).toBe(1);
            expect(updated.verificationRequests[0].skill).toBe('Docker');
            expect(updated.verificationRequests[0].status).toBe('PENDING');
        });

        test('5.5 Valid status transition: APPLIED → SCREENING', async () => {
            const res = await request(app)
                .patch(`/api/v1/applications/${applicationId}/status`)
                .set('Cookie', recruiterCookie)
                .send({ status: 'SCREENING' });
            expect(res.statusCode).toBe(200);
            expect(res.body.data.application.status).toBe('SCREENING');
        });

        test('5.6 Invalid status transition rejected: SCREENING → HIRED', async () => {
            const res = await request(app)
                .patch(`/api/v1/applications/${applicationId}/status`)
                .set('Cookie', recruiterCookie)
                .send({ status: 'HIRED' });
            expect(res.statusCode).toBe(400);
            expect(res.body.error.message).toContain('Invalid transition');
        });

        test('5.7 Valid multi-step transition: SCREENING → INTERVIEW → OFFER', async () => {
            let res = await request(app)
                .patch(`/api/v1/applications/${applicationId}/status`)
                .set('Cookie', recruiterCookie)
                .send({ status: 'INTERVIEW' });
            expect(res.statusCode).toBe(200);

            res = await request(app)
                .patch(`/api/v1/applications/${applicationId}/status`)
                .set('Cookie', recruiterCookie)
                .send({ status: 'OFFER' });
            expect(res.statusCode).toBe(200);
            expect(res.body.data.application.status).toBe('OFFER');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 6: Match Recalculation After Verification
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 6: Match Recalculation', () => {
        let dockerClaim, dockerSessionId;

        test('6.1 Find Docker claim and verify it', async () => {
            dockerClaim = await Claim.findOne({ candidate: studentUser.id, value: 'Docker' });
            expect(dockerClaim).toBeTruthy();
            expect(dockerClaim.status).toBe('unverified');
        });

        test('6.2 Student initiates Docker verification', async () => {
            const res = await request(app)
                .post(`/api/v1/claims/${dockerClaim._id}/verify`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(201);
            dockerSessionId = res.body.data.session._id;
        });

        test('6.3 Student answers Docker verification questions', async () => {
            const session = await VerificationSession.findById(dockerSessionId);
            for (const q of session.questions) {
                await request(app)
                    .post(`/api/v1/verification/${dockerSessionId}/answer`)
                    .set('Cookie', studentCookie)
                    .send({
                        questionId: q.id,
                        answerText: 'Docker is central to my workflow. I use multi-stage builds, docker-compose for local dev, and have deployed production containers on ECS and Kubernetes clusters.',
                    });
            }
        });

        test('6.4 Complete Docker verification → match recalculates', async () => {
            // Set application back to a non-terminal state for recalculation
            await Application.findByIdAndUpdate(applicationId, { status: 'SCREENING' });

            const res = await request(app)
                .post(`/api/v1/verification/${dockerSessionId}/complete`)
                .set('Cookie', studentCookie);
            expect(res.statusCode).toBe(200);

            // Verify application match was recalculated
            const updatedApp = await Application.findById(applicationId);
            const recalcEvent = updatedApp.timeline.find(e => e.eventType === 'MATCH_RECALCULATED');
            expect(recalcEvent).toBeTruthy();
            expect(recalcEvent.metadata.trigger).toBe('verification_completed');
        });

        test('6.5 Docker claim now reflects verification status', async () => {
            const node = await VerificationNode.findOne({ claim: dockerClaim._id });
            expect(node).toBeTruthy();
            expect(node.confidenceScore).toBeGreaterThan(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 7: Cross-User Security
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 7: Cross-User Security', () => {
        let otherStudentCookie;
        let otherRecruiterCookie;

        beforeAll(async () => {
            const resS = await request(app)
                .post('/api/v1/auth/register')
                .send({ name: 'Eve Student', email: 'eve@student.com', password: 'password123' });
            otherStudentCookie = resS.headers['set-cookie'];

            const resR = await request(app)
                .post('/api/v1/auth/register')
                .send({ name: 'Mallory Recruiter', email: 'mallory@evil.com', password: 'password123' });
            otherRecruiterCookie = resR.headers['set-cookie'];
            await User.findByIdAndUpdate(resR.body.data.user.id, { userType: 'recruiter' });
            await Organization.create({
                name: 'Evil Corp',
                organizationType: 'COMPANY',
                recruiters: [resR.body.data.user.id],
            });
        });

        test('7.1 Other student cannot read Alice claims', async () => {
            const res = await request(app)
                .get(`/api/v1/claims/candidate/${studentUser.id}`)
                .set('Cookie', otherStudentCookie);
            expect(res.statusCode).toBe(403);
        });

        test('7.2 Other recruiter cannot read Alice evidence', async () => {
            const res = await request(app)
                .get(`/api/v1/evidence/candidate/${studentUser.id}`)
                .set('Cookie', otherRecruiterCookie);
            expect(res.statusCode).toBe(403);
        });

        test('7.3 Other recruiter cannot change application status', async () => {
            const res = await request(app)
                .patch(`/api/v1/applications/${applicationId}/status`)
                .set('Cookie', otherRecruiterCookie)
                .send({ status: 'REJECTED' });
            expect(res.statusCode).toBe(403);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // PHASE 8: 404 Handler
    // ─────────────────────────────────────────────────────────────────────────

    describe('Phase 8: 404 Handler', () => {
        test('8.1 Unknown API route returns 404 (not 401)', async () => {
            const res = await request(app).get('/api/v1/totally-nonexistent-route');
            expect(res.statusCode).toBe(404);
        });
    });
});
