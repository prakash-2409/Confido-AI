/**
 * Secure API Client Configuration
 * 
 * SECURITY PRINCIPLES:
 * - Never store tokens in localStorage or sessionStorage
 * - Use HttpOnly cookies for JWT tokens (managed by backend)
 * - Include credentials with every request
 * - Centralized error handling with automatic logout on 401/403
 * - CSRF token validation for mutating requests
 * - Rate limiting on UI-triggered requests
 */

import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';

// API base URL - proxied through Next.js to hide backend URL
const API_URL = '/api/v1';

// Rate limiting configuration
const RATE_LIMIT_WINDOW = 1000; // 1 second
const RATE_LIMIT_MAX_REQUESTS = 10;
const requestTimestamps: number[] = [];

// CSRF token storage (in memory only - refreshed from server)
let csrfToken: string | null = null;

/**
 * Check rate limit before making request
 */
const checkRateLimit = (): boolean => {
  const now = Date.now();
  // Remove old timestamps outside the window
  while (requestTimestamps.length > 0 && requestTimestamps[0] < now - RATE_LIMIT_WINDOW) {
    requestTimestamps.shift();
  }
  
  if (requestTimestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    return false; // Rate limited
  }
  
  requestTimestamps.push(now);
  return true;
};

/**
 * Create secure axios instance
 */
export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true, // CRITICAL: Send HttpOnly cookies with every request
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 second timeout
});

/**
 * Set CSRF token (retrieved from server)
 */
export const setCsrfToken = (token: string | null) => {
  csrfToken = token;
};

/**
 * Get current CSRF token
 */
export const getCsrfToken = () => csrfToken;

/**
 * Request interceptor
 * - Add CSRF token for mutating requests
 * - Rate limit protection
 */
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Rate limiting check
    if (!checkRateLimit()) {
      return Promise.reject(new Error('Rate limit exceeded. Please wait a moment.'));
    }

    // Add CSRF token for mutating requests (POST, PUT, DELETE, PATCH)
    if (csrfToken && config.method && ['post', 'put', 'delete', 'patch'].includes(config.method.toLowerCase())) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response interceptor
 * - Handle authentication errors
 * - Extract CSRF token from response headers
 * - Centralized error handling
 */
api.interceptors.response.use(
  (response: AxiosResponse) => {
    // Extract CSRF token from response header if present
    const newCsrfToken = response.headers['x-csrf-token'];
    if (newCsrfToken) {
      setCsrfToken(newCsrfToken);
    }
    return response;
  },
  async (error: AxiosError) => {
    const status = error.response?.status;

    // Only 401 means the user's session is expired or invalid.
    // 403 Forbidden is an authorization/permission denial for a specific endpoint,
    // and must NOT destroy an active user session or eject the user.
    if (status === 401) {
      setCsrfToken(null);

      if (typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/login') &&
          !window.location.pathname.startsWith('/register') &&
          !window.location.pathname.startsWith('/forgot-password') &&
          !window.location.pathname.startsWith('/reset-password')) {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
    }

    // Handle rate limiting from server
    if (status === 429) {
      const retryAfter = error.response?.headers['retry-after'];
      console.warn(`Rate limited. Retry after: ${retryAfter || 'unknown'} seconds`);
    }

    return Promise.reject(error);
  }
);

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface User {
  id: string;
  _id?: string;
  email: string;
  name: string;
  phone?: string;
  currentRole?: string | null;
  targetRole?: string | null;
  experienceYears?: number;
  isEmailVerified?: boolean;
  role?: 'user' | 'admin' | 'superadmin';
  userType?: 'student' | 'recruiter' | 'placement_officer';
  profileCompleteness: number;
  hasUploadedResume?: boolean;
  subscription?: { plan: string };
  createdAt?: string;
  updatedAt?: string;
}

export interface Resume {
  _id: string;
  user: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  status: 'uploaded' | 'processing' | 'analyzed' | 'error';
  extractedText?: string;
  skills: string[];
  atsScore?: number;
  missingKeywords?: string[];
  analysisResults?: ATSAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface ATSAnalysis {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  summary?: string;
  recommendations?: string[];
  categoryScores?: {
    category: string;
    score: number;
    feedback: string;
  }[];
}

export interface Interview {
  _id: string;
  user: string;
  title: string;
  targetRole: string;
  difficulty: 'easy' | 'medium' | 'hard';
  status: 'not_started' | 'in_progress' | 'completed';
  questions: InterviewQuestion[];
  overallScore?: number;
  totalQuestions?: number;
  answeredQuestions?: number;
  categoryScores?: CategoryScore[];
  strengths?: string[];
  weaknesses?: string[];
  recommendations?: string[];
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface InterviewQuestion {
  _id: string;
  questionText: string;
  category: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  userAnswer?: string;
  score?: number;
  feedback?: string;
  answeredAt?: string;
}

export interface CategoryScore {
  category: string;
  score: number;
  totalQuestions: number;
  answeredQuestions: number;
}

// API Response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
}

// API Error response
export interface ApiError {
  success: false;
  message: string;
  error?: string;
  statusCode?: number;
}

// ============================================================================
// AUTH API - Secure cookie-based authentication
// ============================================================================

export const authApi = {
  /**
   * Register new user
   * Backend should set HttpOnly cookies on success
   */
  register: (data: { name: string; email: string; password: string }) =>
    api.post<ApiResponse<{ user: User }>>('/auth/register', data),

  /**
   * Login user
   * Backend should set HttpOnly cookies on success
   */
  login: (data: { email: string; password: string }) =>
    api.post<ApiResponse<{ user: User }>>('/auth/login', data),

  /**
   * Logout user
   * Backend should clear HttpOnly cookies
   */
  logout: () => api.post<ApiResponse<null>>('/auth/logout'),

  /**
   * Refresh authentication
   * Uses HttpOnly refresh token cookie
   */
  refresh: () => api.post<ApiResponse<{ user: User }>>('/auth/refresh'),

  /**
   * Get current user profile
   * Uses HttpOnly access token cookie
   */
  getProfile: () => api.get<ApiResponse<{ user: User }>>('/auth/me'),

  /**
   * Update user profile
   */
  updateProfile: (data: Partial<User>) =>
    api.put<ApiResponse<{ user: User }>>('/auth/profile', data),

  /**
   * Get CSRF token
   */
  getCsrfToken: () => api.get<ApiResponse<{ token: string }>>('/auth/csrf'),

  /**
   * Request password reset email
   */
  forgotPassword: (data: { email: string }) =>
    api.post<ApiResponse<null>>('/auth/forgot-password', data),

  /**
   * Reset password with token or code
   */
  resetPassword: (data: { token?: string; code?: string; email?: string; password: string }) =>
    api.post<ApiResponse<null>>('/auth/reset-password', data),

  /**
   * Verify email with code or token
   */
  verifyEmail: (data: { code?: string; token?: string }) =>
    api.post<ApiResponse<{ user: User }>>('/auth/verify-email', data),

  /**
   * Resend verification email
   */
  resendVerification: () =>
    api.post<ApiResponse<null>>('/auth/resend-verification'),
};

// ============================================================================
// RESUME API
// ============================================================================

export const resumeApi = {
  /**
   * Upload resume file
   */
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('resume', file);
    return api.post<ApiResponse<{ resume: Resume }>>('/resume/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000, // 60 second timeout for uploads
    });
  },

  /**
   * Get all resumes for current user
   */
  getAll: () => api.get<ApiResponse<{ resumes: Resume[] }>>('/resume'),

  /**
   * Get single resume by ID
   */
  getById: (id: string) => api.get<ApiResponse<{ resume: Resume }>>(`/resume/${id}`),

  /**
   * Analyze resume against job description
   */
  analyze: (id: string, jobDescription: string) =>
    api.post<ApiResponse<{ analysis: ATSAnalysis }>>(`/resume/${id}/analyze`, { jobDescription }),

  /**
   * Delete resume
   */
  delete: (id: string) => api.delete<ApiResponse<null>>(`/resume/${id}`),

  /**
   * Get claim extraction status for a resume
   */
  getExtractionStatus: (id: string) =>
    api.get<ApiResponse<{
      extractionStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
      startedAt: string | null;
      completedAt: string | null;
      failedAt: string | null;
      retryCount: number;
      claimsCount: number;
      error: { code: string; message: string; retryable: boolean } | null;
    }>>(`/resume/${id}/extraction-status`),

  /**
   * Retry failed claim extraction
   */
  retryExtraction: (id: string) =>
    api.post<ApiResponse<{
      extractionStatus: string;
      claimsCount: number;
      error: { code: string; message: string; retryable: boolean } | null;
    }>>(`/resume/${id}/retry-extraction`),

  /**
   * Run end-to-end placement readiness evaluation pipeline
   */
  parse: (resumeId: string, targetRole: string) =>
    api.post<ApiResponse<{ readiness: any }>>('/resume/parse', { resumeId, targetRole }),

  /**
   * Get placement readiness score details
   */
  getPlacementScore: (candidateId: string) =>
    api.get<ApiResponse<{ readinessScore: number; categoryScores: any }>>(`/resume/placement-score/${candidateId}`),

  /**
   * Get skill gap metrics
   */
  getSkillGap: (candidateId: string) =>
    api.get<ApiResponse<{ skillGap: any }>>(`/resume/skill-gap/${candidateId}`),

  /**
   * Get AI learning recommendations
   */
  getRecommendations: (candidateId: string) =>
    api.get<ApiResponse<{ recommendations: any }>>(`/resume/recommendations/${candidateId}`),

  /**
   * Get evidence log verification details
   */
  getEvidence: (candidateId: string) =>
    api.get<ApiResponse<{ evidence: any[] }>>(`/resume/evidence/${candidateId}`),

  /**
   * Get GitHub repositories & commit metrics
   */
  getGithubAnalysis: (candidateId: string) =>
    api.get<ApiResponse<{ githubAnalysis: any }>>(`/resume/github-analysis/${candidateId}`),

  /**
   * Get placement readiness assessment history
   */
  getHistory: (candidateId: string) =>
    api.get<ApiResponse<{ count: number; history: any[] }>>(`/resume/history/${candidateId}`),

  /**
   * Get historical scores timeline for progress graphing
   */
  getTimelineHistory: () =>
    api.get<ApiResponse<{ scores: any[] }>>('/resume/history'),

  /**
   * Get AI-powered resume improvement suggestions
   */
  getSuggestions: (data: { resume_text: string; job_description: string; target_role?: string }) =>
    api.post<ApiResponse<any>>('/resume/suggestions', data),
};

// ============================================================================
// INTERVIEW API
// ============================================================================

// (Legacy Interview API methods moved to the consolidated interviewApi at the bottom)

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Extract error message from API error response
 */
export const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiError>;
    return axiosError.response?.data?.message || 
           axiosError.message || 
           'An unexpected error occurred';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred';
};

/**
 * Check if error is an authentication error
 */
export const isAuthError = (error: unknown): boolean => {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    return status === 401 || status === 403;
  }
  return false;
};

// ============================================================================
// SUBSCRIPTION API
// ============================================================================

export interface SubscriptionPlan {
  name: string;
  features: string[];
  resumeUploads: number;
  interviewsPerMonth: number;
  priceId?: string;
}

export interface SubscriptionStatus {
  plan: string;
  planDetails: SubscriptionPlan;
  stripeCustomerId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export const subscriptionApi = {
  getPlans: () =>
    api.get<ApiResponse<{ plans: Record<string, SubscriptionPlan> }>>('/subscription/plans'),

  getStatus: () =>
    api.get<ApiResponse<SubscriptionStatus>>('/subscription/status'),

  createCheckout: (plan: string) =>
    api.post<ApiResponse<{ sessionId: string; url: string }>>('/subscription/checkout', { plan }),

  createPortal: () =>
    api.post<ApiResponse<{ url: string }>>('/subscription/portal'),

  cancel: () =>
    api.post<ApiResponse<null>>('/subscription/cancel'),
};

// ============================================================================
// ADMIN API
// ============================================================================

export const adminApi = {
  getStats: () =>
    api.get<ApiResponse<any>>('/admin/stats'),

  getUsers: (params?: { page?: number; limit?: number; search?: string; plan?: string }) =>
    api.get<ApiResponse<any>>('/admin/users', { params }),

  getAnalytics: (days?: number) =>
    api.get<ApiResponse<any>>('/admin/analytics', { params: { days } }),

  toggleUserStatus: (userId: string) =>
    api.put<ApiResponse<any>>(`/admin/users/${userId}/toggle-status`),
};

// SUPER ADMIN API
export const superAdminApi = {
    getHealth: () => 
        api.get<ApiResponse<any>>('/superadmin/health'),
    updateUserRole: (userId: string, role: string) => 
        api.put<ApiResponse<any>>(`/superadmin/users/${userId}/role`, { role }),
    clearCache: (pattern: string) => 
        api.post<ApiResponse<any>>('/superadmin/cache/clear', { pattern }),
};

// ============================================================================
// GROWTH FEATURES API (P3)
// ============================================================================

export const growthApi = {
  // Video Interviews
  getVideoInterviews: () =>
    api.get<ApiResponse<any>>('/growth/video-interviews'),

  createVideoInterview: (data: { title: string; targetRole: string; company?: string }) =>
    api.post<ApiResponse<any>>('/growth/video-interviews', data),

  getVideoInterviewById: (id: string) =>
    api.get<ApiResponse<any>>(`/growth/video-interviews/${id}`),

  // Learning Roadmaps
  getRoadmaps: () =>
    api.get<ApiResponse<any>>('/growth/roadmaps'),

  createRoadmap: (data: { targetRole: string; currentLevel?: string }) =>
    api.post<ApiResponse<any>>('/growth/roadmaps', data),

  updateMilestone: (roadmapId: string, milestoneId: string, status: string) =>
    api.put<ApiResponse<any>>(`/growth/roadmaps/${roadmapId}/milestones/${milestoneId}`, { status }),

  // Company-Specific Interviews
  getCompanies: (search?: string) =>
    api.get<ApiResponse<any>>('/growth/companies', { params: { search } }),

  getCompanyInterviews: (company: string, role?: string) =>
    api.get<ApiResponse<any>>(`/growth/companies/${company}/interviews`, { params: { role } }),
};

export const dashboardApi = {
  getMetrics: () => api.get<ApiResponse<{
    careerReadiness: number;
    breakdown: {
      atsScore: number;
      interviewScore: number;
      roadmapProgress: number;
      profileCompleteness: number;
    };
    recommendations: Array<{
      id: string;
      type: 'resume' | 'interview' | 'roadmap' | 'profile';
      title: string;
      description: string;
      actionLink: string;
      priority: 'high' | 'medium' | 'low';
    }>;
    timeline: Array<{
      id: string;
      type: 'resume' | 'interview' | 'roadmap' | 'achievement';
      title: string;
      description: string;
      timestamp: string;
    }>;
  }>>('/dashboard/metrics'),
};

// ============================================================================
// AI CAREER COACH API
// ============================================================================

export interface CoachChatMessage {
  _id?: string;
  sender: 'user' | 'assistant';
  text: string;
  type: 'text' | 'resume_improvement' | 'project_recommendations' | 'readiness_check';
  data?: any;
  timestamp: string;
}

export const coachApi = {
  /**
   * Fetch user's persistent coach chat history
   */
  getHistory: () => 
    api.get<ApiResponse<{ messages: CoachChatMessage[] }>>('/coach/history'),

  /**
   * Send a message or trigger a quick action
   */
  sendMessage: (message: string, action?: string) =>
    api.post<ApiResponse<{ response: string; message: CoachChatMessage; userMessage: CoachChatMessage; messages: CoachChatMessage[] }>>(
      '/coach/message', 
      { message, action }
    ),

  /**
   * Clear user's coach chat history
   */
  clearHistory: () => 
    api.post<ApiResponse<null>>('/coach/clear'),
};

// ============================================================================
// JOB MATCH INTELLIGENCE API (Phase 3)
// ============================================================================

export interface ExtractedRequirements {
  skills: string[];
  experience: {
    minYears: number;
    maxYears: number | null;
    level: 'entry' | 'junior' | 'mid' | 'senior' | 'lead' | 'principal' | 'any';
  };
  education: string[];
  responsibilities: string[];
  tools: string[];
  certifications: string[];
}

export interface MatchResult {
  overallScore: number;
  categoryScores: {
    skills: number;
    experience: number;
    tools: number;
    education: number;
  };
  matchedSkills: string[];
  missingSkills: string[];
  matchedTools: string[];
  missingTools: string[];
  experienceMatch: {
    required: string;
    actual: string;
    verdict: 'exceeds' | 'meets' | 'below' | 'unknown';
  };
  educationMatch: {
    required: string[];
    actual: string;
    verdict: 'meets' | 'below' | 'unknown';
  };
}

export interface GapAnalysisItem {
  skill: string;
  importance: 'critical' | 'important' | 'nice_to_have';
  estimatedLearningTime: string | null;
}

export interface TechGapItem {
  tech: string;
  importance: 'critical' | 'important' | 'nice_to_have';
}

export interface GapAnalysis {
  missingSkills: GapAnalysisItem[];
  missingTechnologies: TechGapItem[];
  missingExperience: string[];
  missingInterviewPrep: string[];
}

export interface HiringProbability {
  level: 'low' | 'medium' | 'high';
  percentage: number;
  reasoning: string[];
  topBlockers: string[];
}

export interface ImprovementSimulation {
  action: string;
  currentScore: number;
  projectedScore: number;
  impact: number;
}

export interface PredictedQuestion {
  question: string;
  category: 'technical' | 'behavioral' | 'situational' | 'system_design';
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface InterviewPrediction {
  likelyTopics: string[];
  predictedQuestions: PredictedQuestion[];
  preparationTips: string[];
}

export interface JobMatch {
  _id: string;
  user: string;
  resume?: string;
  jobTitle: string;
  company?: string | null;
  jobDescriptionText?: string;
  extractedRequirements: ExtractedRequirements;
  matchResult: MatchResult;
  gapAnalysis: GapAnalysis;
  hiringProbability: HiringProbability;
  improvementSimulations: ImprovementSimulation[];
  interviewPrediction: InterviewPrediction;
  status: 'analyzing' | 'completed' | 'error';
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export const jobMatchApi = {
  /**
   * Analyze a job description against user's profile/resume
   */
  analyze: (data: {
    jobDescriptionText: string;
    resumeId?: string;
    jobTitle?: string;
    company?: string;
  }) => api.post<ApiResponse<{ jobMatch: JobMatch }>>('/job-match/analyze', data),

  /**
   * Analyze a PDF job description
   */
  analyzeWithPdf: (file: File, resumeId?: string, jobTitle?: string, company?: string) => {
    const formData = new FormData();
    formData.append('jobDescriptionFile', file);
    if (resumeId) formData.append('resumeId', resumeId);
    if (jobTitle) formData.append('jobTitle', jobTitle);
    if (company) formData.append('company', company);
    return api.post<ApiResponse<{ jobMatch: JobMatch }>>('/job-match/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },

  /**
   * Get all job match analyses for current user
   */
  getAll: () =>
    api.get<ApiResponse<{ count: number; matches: JobMatch[] }>>('/job-match'),

  /**
   * Get single job match by ID
   */
  getById: (id: string) =>
    api.get<ApiResponse<{ jobMatch: JobMatch }>>(`/job-match/${id}`),

  /**
   * Delete a job match analysis
   */
  delete: (id: string) =>
    api.delete<ApiResponse<null>>(`/job-match/${id}`),
};

// ============================================================================
// RECRUITER API
// ============================================================================

export interface CandidateSkill {
  name: string;
  type: string;
  status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'CLAIMED' | 'MISSING' | 'CONTRADICTED';
  confidence: number;
  source: string;
}

export interface CandidateApplication {
  _id: string;
  jobTitle: string;
  status: string;
  matchScore: number;
  appliedAt: string;
}

export interface MatchRequirement {
  skill: string;
  type: 'REQUIRED' | 'PREFERRED';
  status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'CLAIMED' | 'MISSING' | 'CONTRADICTED';
  evidenceScore: number;
  verificationConfidence: number;
}

export interface CandidateVerificationNode {
  claimValue: string;
  claimType: string;
  status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED' | 'CONTRADICTED';
  confidence: number;
}

export interface CandidateTimelineEvent {
  eventType: string;
  summary: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface Candidate {
  _id: string;
  name: string;
  role: string;
  email: string;
  experience?: string;
  status: string;
  evidenceScore: number;
  hiringReadiness: number;
  summary?: string;
  location?: string;
  skills: CandidateSkill[];
  applications: CandidateApplication[];
  matchRequirements?: MatchRequirement[];
  verificationNodes?: CandidateVerificationNode[];
  evidence?: Array<{
    claim: string;
    sourceMechanism: string;
    evidenceScore: number;
    confidenceContribution: number;
    createdAt: string;
    structuredEvaluation?: {
      supported_claims?: string[];
      evaluationMethod?: string;
    };
    evaluatorMetadata?: {
      evaluatedAt?: string;
    };
  }>;
  timeline: CandidateTimelineEvent[];
}

export const recruiterApi = {
  getCandidates: (params?: { search?: string; status?: string }) =>
    api.get<ApiResponse<{ candidates: Candidate[] }>>('/recruiter/candidates', { params }),

  getCandidateById: (id: string) =>
    api.get<ApiResponse<{ candidate: Candidate }>>(`/recruiter/candidates/${id}`),

  addCandidateNote: (id: string, text: string) =>
    api.post<ApiResponse<{ message: string }>>(`/recruiter/candidates/${id}/notes`, { text }),

  getWorkspacePipeline: () =>
    api.get<ApiResponse<{
      pipeline: Array<{
        title: string;
        color: string;
        candidates: Array<{
          id: string;
          name: string;
          role: string;
          evidence: number;
          notes: number;
        }>;
      }>;
      recentNotes: Array<{
        candidateId: string;
        candidate: string;
        note: string;
        time: string;
        author: string;
      }>;
    }>>('/recruiter/workspace'),

  getPlacementStats: () =>
    api.get<ApiResponse<{
      batchStats: Array<{
        batch: string;
        total: number;
        placed: number;
        rate: number;
      }>;
      topEmployers: Array<{
        name: string;
        hires: number;
        roles: string;
      }>;
    }>>('/recruiter/placement'),

  getHiringAnalytics: () =>
    api.get<ApiResponse<{
      metrics: Array<{
        label: string;
        value: string;
        change: string;
        positive: boolean;
      }>;
      funnelData: Array<{
        stage: string;
        count: number;
        percentage: number;
      }>;
      skillTrends: Array<{
        skill: string;
        demand: number;
        supply: number;
      }>;
    }>>('/recruiter/analytics'),

  getEvidenceSummary: () =>
    api.get<ApiResponse<{
      sources: Array<{
        source: string;
        collected: number;
        verified: number;
        pending: number;
      }>;
      coverage: Array<{
        candidateId: string;
        candidate: string;
        totalClaims?: number;
        verifiedClaims?: number;
        totalEvidence?: number;
        overallVerification?: number;
        resume: boolean;
        github: boolean;
        interview: boolean;
        assessment: boolean;
        linkedin: boolean;
        overall: number;
      }>;
    }>>('/recruiter/evidence'),

  queryCopilot: (message: string) =>
    api.post<ApiResponse<{ reply: string }>>('/recruiter/copilot', { message }),
};

// ─── Sprint 3: Interview Engine API ──────────────────────────────────────────

export interface DimensionScores {
  overall: number;
  technical: number;
  communication: number;
  confidence: number;
  problemSolving: number;
  clarity: number;
}

export interface EvidenceItem {
  claim: string;
  proof: string;
  verdict: 'positive' | 'negative' | 'neutral';
}

export interface InterviewEngineQuestion {
  id: string;
  questionText: string;
  category: string;
  difficulty: string;
  expectedKeywords: string[];
  expectedConcepts: string[];
  isFollowUp: boolean;
  resumeContext: string | null;
  number: number;
  total: number;
}

export interface InterviewEngineSession {
  _id: string;
  jobRole: string;
  interviewCategory: string;
  difficulty: string;
  status: 'in_progress' | 'completed' | 'abandoned';
  totalQuestions: number;
  answeredCount: number;
  currentQuestionIndex: number;
  progress: number;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  overallScore: number | null;
  readinessLevel: 'Low' | 'Medium' | 'High' | null;
}

export interface AnswerEvaluation {
  scores: DimensionScores;
  feedback: string;
  strengths: string[];
  improvements: string[];
  evidence: EvidenceItem[];
  keywordsFound: string[];
  keywordsMissed: string[];
}

export interface InterviewSummary {
  overallScore: number;
  readinessLevel: 'Low' | 'Medium' | 'High';
  dimensionScores: DimensionScores;
  strongAreas: string[];
  weakAreas: string[];
  weakTopics: string[];
  commonMistakes: string[];
  recommendations: string[];
  improvementPlan: string[];
  feedbackSummary: string;
  evidenceItems: Array<{ dimension: string; observation: string; quote: string; positive: boolean }>;
}

export interface ReadinessImpact {
  previousScore: number | null;
  newScore: number | null;
  delta: number;
}

export const interviewApi = {
  // ─── Legacy / Sprint 1 Endpoints ──────────────────────────────────────────────
  start: (data: { targetRole: string; difficulty?: string; resumeId?: string }) =>
    api.post<ApiResponse<{ interview: Interview }>>('/interview/start', data),
  create: (data: { targetRole: string; difficulty?: string }) =>
    api.post<ApiResponse<{ interview: Interview }>>('/interview', data),
  getAll: () => api.get<ApiResponse<{ interviews: Interview[] }>>('/interview'),
  legacyGetHistory: (params?: { limit?: number }) => api.get<ApiResponse<{ interviews: Interview[] }>>('/interview/history', { params }),
  getById: (id: string) => api.get<ApiResponse<{ interview: Interview }>>(`/interview/${id}`),
  legacySubmitAnswer: (interviewId: string, questionId: string, answer: string) =>
    api.post<ApiResponse<{ question: InterviewQuestion; interview: Interview }>>(
      `/interview/${interviewId}/answer`,
      { questionId, answer }
    ),
  complete: (id: string) =>
    api.post<ApiResponse<{ interview: Interview }>>(`/interview/${id}/complete`),
  getSummary: (id: string) =>
    api.get<ApiResponse<{ interview: Interview }>>(`/interview/${id}/summary`),

  // ─── Sprint 3 Engine Endpoints ────────────────────────────────────────────────
  /** Start a new AI interview session */
  startSession: (body: {
    jobRole: string;
    interviewCategory?: string;
    difficulty?: string;
    jobDescription?: string;
    resumeId?: string;
  }) =>
    api.post<ApiResponse<{
      session: InterviewEngineSession;
      currentQuestion: InterviewEngineQuestion;
      voiceEnabled: boolean;
      whisperAvailable: boolean;
    }>>('/interview/engine/start', body),

  /** Get current session state */
  getSession: (id: string) =>
    api.get<ApiResponse<{
      session: InterviewEngineSession;
      currentQuestion: InterviewEngineQuestion | null;
    }>>(`/interview/engine/${id}`),

  /** Get next AI-generated question */
  nextQuestion: (id: string) =>
    api.post<ApiResponse<{
      question: InterviewEngineQuestion | null;
      sessionComplete: boolean;
    }>>(`/interview/engine/${id}/next`),

  /** Submit and evaluate an answer */
  submitAnswer: (id: string, body: { questionId: string; answerText: string }) =>
    api.post<ApiResponse<{
      evaluation: AnswerEvaluation;
      session: InterviewEngineSession;
      sessionComplete: boolean;
      answeredCount: number;
      remainingCount: number;
    }>>(`/interview/engine/${id}/answer`, body),

  /** Complete interview and run full feedback pipeline */
  completeSession: (id: string) =>
    api.post<ApiResponse<{
      session: InterviewEngineSession;
      summary: InterviewSummary;
      readinessImpact: ReadinessImpact;
    }>>(`/interview/engine/${id}/complete`),

  /** Get full interview report */
  getReport: (id: string) =>
    api.get<ApiResponse<{
      report: {
        session: InterviewEngineSession;
        summary: InterviewSummary;
        readinessImpact: ReadinessImpact;
        qaBreakdown: Array<{
          question: { id: string; text: string; category: string; difficulty: string; isFollowUp: boolean };
          answer: {
            text: string;
            scores: DimensionScores;
            feedback: string;
            strengths: string[];
            improvements: string[];
            evidence: EvidenceItem[];
            wordCount: number;
            fillerWordCount: number;
          } | null;
        }>;
      };
    }>>(`/interview/engine/${id}/report`),

  /** Get interview history */
  getHistory: (params?: { limit?: number; page?: number; status?: string; interviewCategory?: string }) =>
    api.get<ApiResponse<{
      interviews: Array<InterviewEngineSession & { readinessImpact: ReadinessImpact | null }>;
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>>('/interview/engine/history', { params }),

  /** Process a voice transcript from browser WebSpeech */
  processTranscript: (transcript: string) =>
    api.post<ApiResponse<{
      transcript: string;
      wordCount: number;
      confidence: number;
      valid: boolean;
      reason: string;
      whisperAvailable: boolean;
    }>>('/interview/engine/transcribe', { transcript }),
};

export default api;
export interface Claim {
  _id: string;
  candidate: string;
  source: 'Resume Upload' | 'GitHub Readme' | 'Manual Entry' | 'LinkedIn';
  sourceRef?: string;
  type: 'Skill' | 'Experience' | 'Education' | 'Project';
  value: string;
  context?: string;
  status: 'unverified' | 'verifying' | 'verified' | 'refuted';
  verificationMethod?: string | null;
  activeSessionId?: string | null;
  lastVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const claimsApi = {
  getMyClaims: () => api.get<ApiResponse<{ claims: Claim[] }>>('/claims/me'),
  getCandidateClaims: (candidateId: string) =>
    api.get<ApiResponse<{ claims: Claim[] }>>(`/claims/candidate/${candidateId}`),
};

// ─────────────────────────────────────────────────────────────────────────────
// PHASE 4: VERIFICATION TYPES & API
// ─────────────────────────────────────────────────────────────────────────────

export interface StructuredEvaluation {
  technical_correctness: number;
  depth: number;
  specificity: number;
  reasoning: number;
  consistency: number;
  evidence_strength: number;
  overall_score: number;
  supported_claims: string[];
  unsupported_claims: string[];
  contradictions: string[];
  notes: string[];
  evaluationMethod: 'llm' | 'local_heuristic' | 'hybrid';
}

export interface Evidence {
  _id: string;
  candidate: string;
  claim: string;
  capability?: string;
  sourceMechanism: string;
  verificationMethod: string;
  verificationSessionRef?: string;
  interviewRef?: string;
  structuredEvaluation: StructuredEvaluation;
  evidenceScore: number;
  confidenceContribution: number;
  evaluatorMetadata: {
    modelProvider: string;
    modelName?: string;
    evaluatedAt: string;
    policyVersion: string;
  };
  createdAt: string;
}

export interface VerificationQuestion {
  id: string;
  questionText: string;
  expectedConcepts: string[];
  questionOrder: number;
  isFollowUp: boolean;
}

export interface VerificationSession {
  _id: string;
  verificationMethod: string;
  strategyRationale: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'expired';
  questions: VerificationQuestion[];
  answeredCount: number;
  totalQuestions: number;
  expiresAt: string;
  startedAt: string;
  completedAt?: string;
}

export interface VerificationNode {
  verificationStatus: 'UNVERIFIED' | 'PARTIALLY_VERIFIED' | 'VERIFIED' | 'CONTRADICTED';
  confidenceScore: number;
  lastEvaluatedAt?: string;
}

export const verificationApi = {
  getClaim: (claimId: string) =>
    api.get<ApiResponse<{
      claim: Claim;
      evidenceCount: number;
      evidenceSummary: Partial<Evidence>[];
      verificationNode: VerificationNode | null;
    }>>(`/claims/${claimId}`),

  getClaimEvidence: (claimId: string) =>
    api.get<ApiResponse<{ evidence: Evidence[] }>>(`/claims/${claimId}/evidence`),

  initiateClaim: (claimId: string) =>
    api.post<ApiResponse<{
      session: VerificationSession;
      claim: { _id: string; value: string; status: string };
    }>>(`/claims/${claimId}/verify`),

  getSession: (sessionId: string) =>
    api.get<ApiResponse<{ session: VerificationSession }>>(`/verification/${sessionId}`),

  submitAnswer: (sessionId: string, questionId: string, answerText: string) =>
    api.post<ApiResponse<{ answeredCount: number; totalQuestions: number; isComplete: boolean }>>(
      `/verification/${sessionId}/answer`,
      { questionId, answerText }
    ),

  completeSession: (sessionId: string) =>
    api.post<ApiResponse<{
      evidence: Partial<Evidence>;
      verificationStatus: string;
      confidenceScore: number;
      claimStatus: string;
    }>>(`/verification/${sessionId}/complete`),

  getEvidence: (evidenceId: string) =>
    api.get<ApiResponse<{ evidence: Evidence }>>(`/evidence/${evidenceId}`),

  getCandidateEvidenceForRecruiter: (candidateId: string) =>
    api.get<ApiResponse<{ evidence: Partial<Evidence>[]; verificationNodes: any[] }>>(
      `/evidence/candidate/${candidateId}`
    ),
};

export interface JobRequirement {
  skill: string;
  type: 'REQUIRED' | 'PREFERRED';
  status?: string; // used for match preview
  evidenceScore?: number;
}

export interface Job {
  _id: string;
  organization: string | any;
  title: string;
  description: string;
  status: 'DRAFT' | 'PUBLISHED' | 'PAUSED' | 'CLOSED';
  requirements: JobRequirement[];
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationTimelineEvent {
  eventType: string;
  timestamp: string;
  actor: string;
  metadata?: any;
  summary: string;
}

export interface VerificationRequest {
  skill: string;
  requestedAt: string;
  status: 'PENDING' | 'INITIATED' | 'COMPLETED' | 'CANCELLED';
  verificationSessionId?: string;
  completedAt?: string;
}

export interface Application {
  _id: string;
  job: string | Job;
  candidate: string | User;
  organization: string | any;
  college?: string | any;
  drive?: string | any;
  status: 'APPLIED' | 'SCREENING' | 'ASSESSMENT' | 'VERIFICATION_REQUESTED' | 'INTERVIEW' | 'SHORTLISTED' | 'OFFER' | 'HIRED' | 'REJECTED' | 'WITHDRAWN' | 'FAILED';
  initialMatchSnapshot: any;
  currentMatchSnapshot: any;
  timeline: ApplicationTimelineEvent[];
  verificationRequests: VerificationRequest[];
  appliedAt?: string;
  recruiterNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export const jobApi = {
  create: (data: Partial<Job>) => api.post<ApiResponse<{ job: Job }>>('/jobs', data),
  getAll: (params?: any) => api.get<ApiResponse<{ jobs: Job[] }>>('/jobs', { params }),
  getById: (id: string) => api.get<ApiResponse<{ job: Job; matchPreview?: any }>>(`/jobs/${id}`),
  updateStatus: (id: string, status: string) => api.patch<ApiResponse<{ job: Job }>>(`/jobs/${id}/status`, { status }),
  apply: (id: string) => api.post<ApiResponse<{ application: Application }>>(`/jobs/${id}/applications`),
  getApplications: (id: string) => api.get<ApiResponse<{ applications: Application[]; count: number }>>(`/jobs/${id}/applications`),
};

export const applicationApi = {
  getMyApplications: () => api.get<ApiResponse<{ applications: Application[]; count: number }>>('/applications/me'),
  getById: (id: string) => api.get<ApiResponse<{ application: Application }>>(`/applications/${id}`),
  updateStatus: (id: string, status: string) => api.patch<ApiResponse<{ application: Application }>>(`/applications/${id}/status`, { status }),
  requestVerification: (id: string, skill: string) => api.post<ApiResponse<{ application: Application }>>(`/applications/${id}/verification-request`, { skill }),
};

// ==========================================
// COLLEGE OPERATIONS API (Phase 6)
// ==========================================

export interface StudentMembership {
  _id: string;
  student: User;
  college: string;
  cohort: any;
  department: string;
  graduationYear: number;
  cgpa: number;
  activeArrears: number;
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'SUSPENDED';
  joinedAt: string;
}

export interface Cohort {
  _id: string;
  college: string;
  name: string;
  graduationYear: number;
  department: string;
  program: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PlacementDrive {
  _id: string;
  college: string;
  company: {
    _id: string;
    name: string;
    logo?: string;
  };
  name: string;
  jobs: Job[];
  eligibilityRules: {
    cgpa?: number;
    maxArrears?: number;
    allowedDepartments?: string[];
    graduationYears?: number[];
  };
  dates: {
    registrationOpens: string;
    registrationCloses: string;
    assessment?: string;
    interview?: string;
    result?: string;
  };
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

// ============================================================================
// IIA (Interview Intelligence Analysis) API
// ============================================================================

export interface IIAScores {
  overall: number | null;
  confidence: number | null;
  communication: number | null;
  attention: number | null;
  environment: number | null;
  engagement: number | null;
}

export interface IIASessionStatus {
  sessionId: string;
  status: 'created' | 'uploaded' | 'processing' | 'completed' | 'failed';
  progress: number | null;
  errors: string[] | null;
}

export interface IIAResults {
  sessionId: string;
  insufficientData: boolean;
  scores: IIAScores | null;
  insufficiencyReason: string | null;
  candidateReport: any;
  recruiterReport: any;
  events: any;
  videoSummary: any;
}

export const iiaApi = {
  checkHealth: () =>
    api.get<ApiResponse<{ iiaAvailable: boolean; iiaUrl: string }>>('/recruiter/iia/health'),

  createSession: (data: { candidateId?: string; candidateName: string; interviewType?: string; durationMinutes?: number }) =>
    api.post<ApiResponse<{ sessionId: string; status: string; message: string }>>('/recruiter/iia/sessions', data),

  uploadVideo: (sessionId: string, file: File) => {
    const formData = new FormData();
    formData.append('video', file);
    return api.post<ApiResponse<{
      sessionId: string;
      status: string;
      durationSeconds: number;
      fps: number;
      resolution: string;
    }>>(`/recruiter/iia/sessions/${sessionId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },

  startAnalysis: (sessionId: string) =>
    api.post<ApiResponse<{ sessionId: string; status: string; message: string }>>(`/recruiter/iia/sessions/${sessionId}/analyze`),

  getStatus: (sessionId: string) =>
    api.get<ApiResponse<IIASessionStatus>>(`/recruiter/iia/sessions/${sessionId}/status`),

  getResults: (sessionId: string) =>
    api.get<ApiResponse<IIAResults>>(`/recruiter/iia/sessions/${sessionId}/results`),
};

export const collegeApi = {
  getDashboardMetrics: () => api.get<ApiResponse<any>>('/college/dashboard'),
  
  getStudents: () => api.get<ApiResponse<{ students: StudentMembership[] }>>('/college/students'),
  
  getCohorts: () => api.get<ApiResponse<{ cohorts: Cohort[] }>>('/college/cohorts'),
  
  getDrives: () => api.get<ApiResponse<{ drives: PlacementDrive[] }>>('/college/drives'),
  
  getDrive: (id: string) => api.get<ApiResponse<{ drive: PlacementDrive }>>(`/college/drives/${id}`),
  
  createDrive: (data: Partial<PlacementDrive>) => api.post<ApiResponse<{ drive: PlacementDrive }>>('/college/drives', data),
  
  publishDrive: (id: string) => api.post<ApiResponse<{ drive: PlacementDrive }>>(`/college/drives/${id}/publish`),
  
  getApplications: () => api.get<ApiResponse<{ applications: Application[] }>>('/college/applications'),
};

