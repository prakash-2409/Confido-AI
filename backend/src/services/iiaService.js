/**
 * IIA Service Client
 *
 * Communicates with the Interview Intelligence Analysis engine.
 *
 * Auth: The IIA has its own JWT auth. Configure via environment variables:
 *   IIA_SERVICE_URL       — default http://localhost:8001
 *   IIA_SERVICE_EMAIL     — IIA user email
 *   IIA_SERVICE_PASSWORD  — IIA user password
 *
 * The client acquires a token on first use and reuses it.
 * If token expires, it re-authenticates on the next call.
 */

const axios = require('axios');
const FormData = require('form-data');
const config = require('../config/env');
const logger = require('../config/logger');

const iiaClient = axios.create({
    baseURL: config.iiaService.url,
    timeout: 60000,
    headers: { 'Content-Type': 'application/json' },
});

let serviceToken = null;
let tokenAcquiredAt = 0;
const TOKEN_LIFETIME_MS = 50 * 60 * 1000; // refresh every 50 min (IIA tokens last 60 min)

const ensureAuth = async () => {
    if (serviceToken && (Date.now() - tokenAcquiredAt) < TOKEN_LIFETIME_MS) {
        iiaClient.defaults.headers.common['Authorization'] = `Bearer ${serviceToken}`;
        return;
    }

    serviceToken = null;

    const email = process.env.IIA_SERVICE_EMAIL;
    const password = process.env.IIA_SERVICE_PASSWORD;
    if (!email || !password) {
        logger.warn('IIA credentials not configured. Set IIA_SERVICE_EMAIL and IIA_SERVICE_PASSWORD.');
        return;
    }

    try {
        const res = await axios.post(`${config.iiaService.url}/api/v1/auth/login`, {
            email,
            password,
        }, { timeout: 10000 });
        serviceToken = res.data?.access_token;
        if (serviceToken) {
            tokenAcquiredAt = Date.now();
            iiaClient.defaults.headers.common['Authorization'] = `Bearer ${serviceToken}`;
            logger.info('IIA service authenticated successfully');
        }
    } catch (err) {
        logger.error(`IIA auth failed: ${err.response?.data?.detail || err.message}`);
    }
};

const createSession = async ({ candidateName, interviewType, durationMinutes }) => {
    await ensureAuth();
    const res = await iiaClient.post('/api/v1/sessions', {
        candidate_name: candidateName,
        interview_type: interviewType || 'technical',
        duration_expected_minutes: durationMinutes || 30,
    });
    return res.data;
};

const uploadVideo = async (sessionId, videoBuffer, filename) => {
    await ensureAuth();
    const form = new FormData();
    form.append('file', videoBuffer, { filename: filename || 'interview.webm' });

    const res = await iiaClient.post(
        `/api/v1/sessions/${sessionId}/video/upload`,
        form,
        {
            headers: {
                ...form.getHeaders(),
                ...(serviceToken ? { 'Authorization': `Bearer ${serviceToken}` } : {}),
            },
            timeout: 120000,
            maxContentLength: 500 * 1024 * 1024,
            maxBodyLength: 500 * 1024 * 1024,
        }
    );
    return res.data;
};

const startAnalysis = async (sessionId) => {
    await ensureAuth();
    const res = await iiaClient.post(`/api/v1/sessions/${sessionId}/analyze`);
    return res.data;
};

const getAnalysisStatus = async (sessionId) => {
    await ensureAuth();
    const res = await iiaClient.get(`/api/v1/sessions/${sessionId}/analyze/status`);
    return res.data;
};

const getResults = async (sessionId) => {
    await ensureAuth();
    const res = await iiaClient.get(`/api/v1/sessions/${sessionId}/results`);
    return res.data;
};

const getSession = async (sessionId) => {
    await ensureAuth();
    const res = await iiaClient.get(`/api/v1/sessions/${sessionId}`);
    return res.data;
};

const checkHealth = async () => {
    try {
        const res = await iiaClient.get('/api/v1/health', { timeout: 5000 });
        return res.status === 200;
    } catch {
        return false;
    }
};

module.exports = {
    createSession,
    uploadVideo,
    startAnalysis,
    getAnalysisStatus,
    getResults,
    getSession,
    checkHealth,
};
