/**
 * Express Application Configuration
 * 
 * Sets up the Express app with:
 * - Security middleware (helmet)
 * - CORS configuration
 * - Request parsing
 * - Request logging
 * - Route mounting
 * - Error handling
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient } = require('./utils/redis');
const config = require('./config/env');
const requestLogger = require('./middlewares/requestLogger');
const { errorHandler, notFoundHandler } = require('./middlewares/errorHandler');

// Import routes
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const resumeRoutes = require('./routes/resume.routes');
const interviewRoutes = require('./routes/interview.routes');
const adminRoutes = require('./routes/admin.routes');
const superadminRoutes = require('./routes/superadmin.routes');
const subscriptionRoutes = require('./routes/subscription.routes');
const growthRoutes = require('./routes/growth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const coachRoutes = require('./routes/coach.routes');
const jobMatchRoutes = require('./routes/jobMatch.routes');
const recruiterRoutes = require('./routes/recruiter.routes');
const intelligenceRoutes = require('./routes/intelligence.routes');
const claimsRoutes = require('./routes/claims.routes');
const verificationRoutes = require('./routes/verification.routes');
const jobRoutes = require('./routes/job.routes');
const applicationRoutes = require('./routes/application.routes');
const collegeRoutes = require('./routes/college.routes');

// Initialize Express app
const app = express();

// ============================================================
// SECURITY MIDDLEWARE
// ============================================================

// Helmet helps secure Express apps by setting various HTTP headers
app.use(helmet());

// CORS configuration
app.use(cors(config.cors));

// Cookie parser (must be before routes)
app.use(cookieParser());

// ============================================================
// RATE LIMITING
// ============================================================

// Build rate limiter stores.
// Only attach Redis store when REDIS_URL is explicitly configured AND we are not
// in test mode (tests run without Redis). Without Redis, express-rate-limit falls
// back to an in-memory store automatically.
const useRedisRateLimiting = process.env.REDIS_URL && config.env !== 'test';

let rateLimitStore;
let authRateLimitStore;

if (useRedisRateLimiting) {
    try {
        const client = getRedisClient();
        rateLimitStore = new RedisStore({
            sendCommand: (...args) => client.sendCommand(args),
        });
        authRateLimitStore = new RedisStore({
            sendCommand: (...args) => client.sendCommand(args),
            prefix: 'rl:auth:'
        });
    } catch (err) {
        console.warn('Redis rate limiting unavailable, falling back to in-memory store:', err.message);
    }
}

// General API rate limiter
const apiLimiterOpts = {
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests,
    message: {
        success: false,
        error: { message: 'Too many requests, please try again later.', statusCode: 429 },
    },
    standardHeaders: true,
    legacyHeaders: false,
};
if (rateLimitStore) apiLimiterOpts.store = rateLimitStore;

const apiLimiter = rateLimit(apiLimiterOpts);

// Stricter rate limit for auth endpoints
const authLimiterOpts = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 attempts per window
    message: {
        success: false,
        error: { message: 'Too many authentication attempts, please try again later.', statusCode: 429 },
    },
    standardHeaders: true,
    legacyHeaders: false,
};
if (authRateLimitStore) authLimiterOpts.store = authRateLimitStore;

const authLimiter = rateLimit(authLimiterOpts);

// Apply rate limiting to API routes
app.use('/api/', apiLimiter);

// ============================================================
// REQUEST PARSING MIDDLEWARE
// ============================================================

// Parse JSON request bodies
app.use(express.json({ limit: '10mb' }));

// Parse URL-encoded bodies (form data)
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ============================================================
// LOGGING MIDDLEWARE
// ============================================================

// HTTP request logger
app.use(requestLogger);

// ============================================================
// ROUTES
// ============================================================

// API base path
const API_BASE = `/api/${config.apiVersion}`;

// Health check routes (public)
app.use('/health', healthRoutes);

// API routes
app.use(`${API_BASE}/auth`, authLimiter, authRoutes);
app.use(`${API_BASE}/resume`, resumeRoutes);
app.use(`${API_BASE}/interview`, interviewRoutes);
app.use(`${API_BASE}/admin`, adminRoutes);
app.use(`${API_BASE}/superadmin`, superadminRoutes);
app.use(`${API_BASE}/subscription`, subscriptionRoutes);
app.use(`${API_BASE}/growth`, growthRoutes);
app.use(`${API_BASE}/dashboard`, dashboardRoutes);
app.use(`${API_BASE}/coach`, coachRoutes);
app.use(`${API_BASE}/job-match`, jobMatchRoutes);
app.use(`${API_BASE}/recruiter`, recruiterRoutes);
app.use(`${API_BASE}/claims`, claimsRoutes);
app.use(`${API_BASE}`, verificationRoutes); // verification uses /claims/:id/verify, /verification/:id, /evidence/:id
app.use(`${API_BASE}`, intelligenceRoutes);
app.use(`${API_BASE}/jobs`, jobRoutes);
app.use(`${API_BASE}/applications`, applicationRoutes);
app.use(`${API_BASE}/college`, collegeRoutes);

// Welcome route
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Welcome to Career AI SaaS API',
        version: config.apiVersion,
        environment: config.env,
        documentation: '/api/docs',
    });
});

// ============================================================
// ERROR HANDLING
// ============================================================

// 404 handler (must be after all routes)
app.use(notFoundHandler);

// Global error handler (must be last)
app.use(errorHandler);

// ============================================================
// EXPORT APP
// ============================================================

module.exports = app;
