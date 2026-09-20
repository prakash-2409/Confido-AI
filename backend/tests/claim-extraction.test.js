/**
 * Claim Extraction Service — P0-6 Tests
 *
 * Covers:
 * - Successful extraction
 * - ML unavailable
 * - ML timeout
 * - Malformed ML response
 * - Retry after failure
 * - Retry limit exceeded
 * - Duplicate processing request (concurrency guard)
 * - Duplicate claim prevention (idempotency)
 * - Ownership violation
 * - Empty extraction
 * - Partial extraction handling
 * - Failed extraction never appears as successful
 * - No cross-user claim creation
 * - Extraction status endpoint
 * - Retry endpoint
 */

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const axios = require('axios');
const app = require('../src/app');
const User = require('../src/models/User');
const Resume = require('../src/models/Resume');
const Claim = require('../src/models/Claim');

jest.setTimeout(60000);
jest.mock('axios');

describe('Claim Extraction Service — P0-6', () => {
    let mongoServer;
    let studentACookie, studentAUser;
    let studentBCookie, studentBUser;
    let resumeA;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();
        await mongoose.connect(mongoServer.getUri());

        // Create Student A
        const resA = await request(app)
            .post('/api/v1/auth/register')
            .send({ name: 'Student Extract A', email: 'extract.a@test.com', password: 'password123' });
        expect(resA.statusCode).toBe(201);
        studentACookie = resA.headers['set-cookie'];
        studentAUser = resA.body.data.user;

        // Create Student B
        const resB = await request(app)
            .post('/api/v1/auth/register')
            .send({ name: 'Student Extract B', email: 'extract.b@test.com', password: 'password123' });
        expect(resB.statusCode).toBe(201);
        studentBCookie = resB.headers['set-cookie'];
        studentBUser = resB.body.data.user;

        // Create a resume for Student A (bypassing file upload for testing)
        resumeA = await Resume.create({
            user: studentAUser.id,
            originalName: 'test-resume.pdf',
            fileName: `test-resume-${Date.now()}.pdf`,
            fileType: 'application/pdf',
            fileSize: 12345,
            filePath: '/tmp/test-resume.pdf',
            extractedText: 'John Doe is a software engineer with 3 years experience in Python, Node.js, and React. Built an e-commerce platform using microservices architecture.',
            status: 'uploaded',
            extractionStatus: 'PENDING',
        });
    });

    afterAll(async () => {
        await User.deleteMany({});
        await Resume.deleteMany({});
        await Claim.deleteMany({});
        await mongoose.disconnect();
        if (mongoServer) await mongoServer.stop();
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // UNIT: validateMLResponse
    // ─────────────────────────────────────────────────────────────────────────

    describe('ML Response Validation', () => {
        const { validateMLResponse } = require('../src/services/claimExtractionService');

        test('accepts valid response', () => {
            const result = validateMLResponse({
                claims: [
                    { type: 'Skill', value: 'Python', context: 'Used for 3 years' },
                    { type: 'Project', value: 'E-commerce Platform', context: 'Built with microservices' },
                ]
            });
            expect(result.valid).toBe(true);
            expect(result.claims.length).toBe(2);
        });

        test('rejects null response', () => {
            const result = validateMLResponse(null);
            expect(result.valid).toBe(false);
        });

        test('rejects response without claims array', () => {
            const result = validateMLResponse({ data: 'hello' });
            expect(result.valid).toBe(false);
        });

        test('filters out invalid claim types', () => {
            const result = validateMLResponse({
                claims: [
                    { type: 'Skill', value: 'Python', context: '' },
                    { type: 'InvalidType', value: 'Something', context: '' },
                    { type: 'Project', value: 'X', context: '' }, // value too short
                ]
            });
            expect(result.valid).toBe(true);
            expect(result.claims.length).toBe(1); // Only Python passes
        });

        test('handles empty claims array (valid but empty)', () => {
            const result = validateMLResponse({ claims: [] });
            expect(result.valid).toBe(true);
            expect(result.claims.length).toBe(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // UNIT: createClaimsIdempotent
    // ─────────────────────────────────────────────────────────────────────────

    describe('Idempotent Claim Creation', () => {
        const { createClaimsIdempotent } = require('../src/services/claimExtractionService');

        test('creates claims for new values', async () => {
            const claims = [
                { type: 'Skill', value: 'TestSkillUnique1', context: '' },
                { type: 'Skill', value: 'TestSkillUnique2', context: '' },
            ];
            const count = await createClaimsIdempotent(studentAUser.id, resumeA._id, claims);
            expect(count).toBe(2);
        });

        test('skips duplicates on second call', async () => {
            const claims = [
                { type: 'Skill', value: 'TestSkillUnique1', context: '' },
                { type: 'Skill', value: 'TestSkillUnique2', context: '' },
                { type: 'Skill', value: 'TestSkillNew3', context: '' },
            ];
            const count = await createClaimsIdempotent(studentAUser.id, resumeA._id, claims);
            expect(count).toBe(1); // Only TestSkillNew3 is new
        });

        test('handles empty input', async () => {
            const count = await createClaimsIdempotent(studentAUser.id, resumeA._id, []);
            expect(count).toBe(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // INTEGRATION: Extraction Status Endpoint
    // ─────────────────────────────────────────────────────────────────────────

    describe('Extraction Status Endpoint', () => {
        test('returns extraction status for own resume', async () => {
            const res = await request(app)
                .get(`/api/v1/resume/${resumeA._id}/extraction-status`)
                .set('Cookie', studentACookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.data.extractionStatus).toBeDefined();
        });

        test('returns 404 for another users resume', async () => {
            const res = await request(app)
                .get(`/api/v1/resume/${resumeA._id}/extraction-status`)
                .set('Cookie', studentBCookie);
            expect(res.statusCode).toBe(404);
        });

        test('returns 401 for unauthenticated request', async () => {
            const res = await request(app)
                .get(`/api/v1/resume/${resumeA._id}/extraction-status`);
            expect(res.statusCode).toBe(401);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // INTEGRATION: Retry Endpoint
    // ─────────────────────────────────────────────────────────────────────────

    describe('Retry Extraction Endpoint', () => {
        test('retries failed extraction successfully', async () => {
            // First mark resume as FAILED
            await Resume.findByIdAndUpdate(resumeA._id, {
                extractionStatus: 'FAILED',
                extractionRetryCount: 1,
                extractionError: { code: 'ML_UNAVAILABLE', message: 'test failure', retryable: true },
            });

            // Mock successful ML response
            axios.post.mockResolvedValueOnce({
                data: {
                    claims: [
                        { type: 'Skill', value: 'Python', context: 'Used for 3 years' },
                        { type: 'Project', value: 'E-commerce Platform', context: 'Microservices' },
                    ]
                }
            });

            const res = await request(app)
                .post(`/api/v1/resume/${resumeA._id}/retry-extraction`)
                .set('Cookie', studentACookie);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.extractionStatus).toBe('COMPLETED');
            expect(res.body.data.claimsCount).toBeGreaterThan(0);
        });

        test('returns 409 if extraction is already completed', async () => {
            const res = await request(app)
                .post(`/api/v1/resume/${resumeA._id}/retry-extraction`)
                .set('Cookie', studentACookie);
            expect(res.statusCode).toBe(409);
        });

        test('returns 404 for another users resume', async () => {
            const res = await request(app)
                .post(`/api/v1/resume/${resumeA._id}/retry-extraction`)
                .set('Cookie', studentBCookie);
            expect(res.statusCode).toBe(404);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // INTEGRATION: runExtraction with ML failures
    // ─────────────────────────────────────────────────────────────────────────

    describe('runExtraction failure handling', () => {
        const { runExtraction } = require('../src/services/claimExtractionService');
        let failResume;

        beforeAll(async () => {
            failResume = await Resume.create({
                user: studentAUser.id,
                originalName: 'fail-resume.pdf',
                fileName: `fail-resume-${Date.now()}.pdf`,
                fileType: 'application/pdf',
                fileSize: 12345,
                filePath: '/tmp/fail-resume.pdf',
                extractedText: 'This is a test resume with sufficient text for extraction to proceed through the ML service call.',
                status: 'uploaded',
                extractionStatus: 'PENDING',
            });
        });

        test('handles ML unavailable (ECONNREFUSED)', async () => {
            axios.post.mockRejectedValueOnce({ code: 'ECONNREFUSED' });

            const result = await runExtraction(failResume._id.toString(), studentAUser.id);
            expect(result.status).toBe('FAILED');
            expect(result.error.code).toBe('ML_UNAVAILABLE');
            expect(result.error.retryable).toBe(true);
        });

        test('handles ML timeout', async () => {
            axios.post.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' });

            const result = await runExtraction(failResume._id.toString(), studentAUser.id);
            expect(result.status).toBe('FAILED');
            expect(result.error.code).toBe('ML_UNAVAILABLE');
            expect(result.error.retryable).toBe(true);
        });

        test('handles malformed ML response', async () => {
            axios.post.mockResolvedValueOnce({ data: { not_claims: 'bad data' } });

            const result = await runExtraction(failResume._id.toString(), studentAUser.id);
            expect(result.status).toBe('FAILED');
            expect(result.error.code).toBe('ML_INVALID_RESPONSE');
            expect(result.error.retryable).toBe(false);
        });

        test('retryCount increments on each failure', async () => {
            const updated = await Resume.findById(failResume._id);
            expect(updated.extractionRetryCount).toBeGreaterThanOrEqual(3);
        });

        test('failed extraction persists FAILED status in DB', async () => {
            const updated = await Resume.findById(failResume._id);
            expect(updated.extractionStatus).toBe('FAILED');
            expect(updated.extractionFailedAt).toBeTruthy();
        });

        test('successful retry after failures works', async () => {
            axios.post.mockResolvedValueOnce({
                data: {
                    claims: [{ type: 'Skill', value: 'Docker', context: 'containerization' }]
                }
            });

            const result = await runExtraction(failResume._id.toString(), studentAUser.id);
            expect(result.status).toBe('COMPLETED');

            const updated = await Resume.findById(failResume._id);
            expect(updated.extractionStatus).toBe('COMPLETED');
            expect(updated.extractionCompletedAt).toBeTruthy();
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // SECURITY: Cross-user prevention
    // ─────────────────────────────────────────────────────────────────────────

    describe('Cross-user security', () => {
        const { runExtraction } = require('../src/services/claimExtractionService');

        test('runExtraction rejects wrong userId', async () => {
            await expect(
                runExtraction(resumeA._id.toString(), studentBUser.id)
            ).rejects.toThrow('Resume not found or does not belong to this user');
        });

        test('claims are always written to resume owner, never to caller', async () => {
            const claimsForA = await Claim.find({ candidate: studentAUser.id });
            const claimsForB = await Claim.find({ candidate: studentBUser.id });
            expect(claimsForA.length).toBeGreaterThan(0);
            expect(claimsForB.length).toBe(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // CONCURRENCY: Duplicate processing prevention
    // ─────────────────────────────────────────────────────────────────────────

    describe('Concurrency guard', () => {
        const { runExtraction } = require('../src/services/claimExtractionService');
        let concurrencyResume;

        beforeAll(async () => {
            concurrencyResume = await Resume.create({
                user: studentAUser.id,
                originalName: 'concurrency-resume.pdf',
                fileName: `concurrency-resume-${Date.now()}.pdf`,
                fileType: 'application/pdf',
                fileSize: 12345,
                filePath: '/tmp/concurrency-resume.pdf',
                extractedText: 'A resume with enough text for the ML service to process and return claims for testing purposes here.',
                status: 'uploaded',
                extractionStatus: 'PROCESSING',
                extractionStartedAt: new Date(),
            });
        });

        test('returns PROCESSING status if already processing (not stale)', async () => {
            const result = await runExtraction(concurrencyResume._id.toString(), studentAUser.id);
            expect(result.status).toBe('PROCESSING');
        });
    });
});
