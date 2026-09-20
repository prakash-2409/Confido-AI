'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { iiaApi, IIAResults, IIAScores, getErrorMessage } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileVideo,
  Loader2,
  Monitor,
  Mic,
  RefreshCw,
  Upload,
  Video,
  Volume2,
  Wifi,
  WifiOff,
  XCircle,
  Brain,
  Focus,
  Hand,
  Info,
} from 'lucide-react';

type WizardStep =
  | 'initial'
  | 'session_created'
  | 'uploading'
  | 'uploaded'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'insufficient_data';

const INTERVIEW_TYPES = [
  { value: 'technical', label: 'Technical' },
  { value: 'behavioral', label: 'Behavioral' },
  { value: 'mixed', label: 'Mixed' },
  { value: 'system_design', label: 'System Design' },
];

const DIMENSION_META: Record<string, { label: string; description: string; icon: React.ElementType }> = {
  confidence: {
    label: 'Confidence Indicators',
    description: 'Eye contact patterns, head stability, voice steadiness',
    icon: Eye,
  },
  communication: {
    label: 'Communication Quality',
    description: 'Speaking pace, pause patterns, filler word usage',
    icon: Volume2,
  },
  attention: {
    label: 'Attention Patterns',
    description: 'Focus duration, gaze distribution, distraction frequency',
    icon: Focus,
  },
  environment: {
    label: 'Environment Quality',
    description: 'Lighting, camera clarity, background stability',
    icon: Monitor,
  },
  engagement: {
    label: 'Engagement Level',
    description: 'Speaking ratio, response timing, vocal energy',
    icon: Activity,
  },
};

function ScoreBar({ value, max = 100 }: { value: number | null; max?: number }) {
  if (value === null || value === undefined) {
    return <span className="text-2xs text-muted-foreground italic">No data</span>;
  }
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const color =
    pct >= 75 ? 'bg-emerald-500' :
    pct >= 50 ? 'bg-amber-500' :
    pct >= 25 ? 'bg-orange-500' :
    'bg-red-500';
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
        <div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-mono font-semibold w-10 text-right">{value.toFixed(1)}</span>
    </div>
  );
}

function FlagBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    high: 'border-destructive text-destructive bg-destructive/10',
    medium: 'border-amber-500 text-amber-600 bg-amber-500/10',
    low: 'border-muted-foreground text-muted-foreground bg-muted/30',
  };
  return (
    <Badge variant="outline" className={cn('text-2xs', styles[severity] || styles.low)}>
      {severity.toUpperCase()}
    </Badge>
  );
}

export default function InterviewIntelligencePage() {
  const [step, setStep] = useState<WizardStep>('initial');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [candidateName, setCandidateName] = useState('');
  const [interviewType, setInterviewType] = useState('technical');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [results, setResults] = useState<IIAResults | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Health check
  const { data: healthData, isLoading: isHealthLoading, isError: isHealthError } = useQuery({
    queryKey: ['iia-health'],
    queryFn: () => iiaApi.checkHealth(),
    retry: 1,
    staleTime: 30000,
  });

  const iiaAvailable = healthData?.data?.data?.iiaAvailable ?? false;

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  const handleCreateSession = async () => {
    if (!candidateName.trim()) return;
    setIsCreating(true);
    setErrorMessage(null);
    try {
      const res = await iiaApi.createSession({
        candidateName: candidateName.trim(),
        interviewType,
      });
      const sid = res.data?.data?.sessionId;
      if (!sid) throw new Error('No session ID returned');
      setSessionId(sid);
      setStep('session_created');
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
      setStep('failed');
    } finally {
      setIsCreating(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime', 'video/avi', 'video/x-msvideo'];
    if (!allowed.includes(file.type)) {
      setErrorMessage(`Unsupported format: ${file.type}. Use MP4 or WebM.`);
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setErrorMessage('File too large. Maximum 500 MB.');
      return;
    }
    setSelectedFile(file);
    setErrorMessage(null);
  };

  const handleUpload = async () => {
    if (!sessionId || !selectedFile) return;
    setIsUploading(true);
    setStep('uploading');
    setUploadProgress(10);
    setErrorMessage(null);
    try {
      // Simulated progress ticks since axios doesn't natively report upload progress here
      const progressTimer = setInterval(() => {
        setUploadProgress((prev) => Math.min(prev + 8, 90));
      }, 400);

      await iiaApi.uploadVideo(sessionId, selectedFile);

      clearInterval(progressTimer);
      setUploadProgress(100);
      setStep('uploaded');
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
      setStep('failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleStartAnalysis = async () => {
    if (!sessionId) return;
    setIsStarting(true);
    setErrorMessage(null);
    try {
      await iiaApi.startAnalysis(sessionId);
      setStep('processing');
      setAnalysisProgress(0);
      startPolling();
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
      setStep('failed');
    } finally {
      setIsStarting(false);
    }
  };

  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

    let attempts = 0;
    const maxAttempts = 120; // 120 * 2s = 4 minutes max

    pollIntervalRef.current = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        clearInterval(pollIntervalRef.current!);
        setErrorMessage('Analysis timed out after 4 minutes. The video may be too large or the service may be overloaded.');
        setStep('failed');
        return;
      }

      try {
        const statusRes = await iiaApi.getStatus(sessionId!);
        const status = statusRes.data?.data;

        if (status?.progress != null) {
          setAnalysisProgress(status.progress);
        }

        if (status?.status === 'completed') {
          clearInterval(pollIntervalRef.current!);
          try {
            const resultsRes = await iiaApi.getResults(sessionId!);
            const data = resultsRes.data?.data;
            setResults(data || null);

            if (data?.insufficientData) {
              setStep('insufficient_data');
            } else {
              setStep('completed');
            }
          } catch (fetchErr) {
            setErrorMessage(getErrorMessage(fetchErr));
            setStep('failed');
          }
          return;
        }

        if (status?.status === 'failed') {
          clearInterval(pollIntervalRef.current!);
          const errList = status.errors?.join('; ') || 'Analysis failed';
          setErrorMessage(errList);
          setStep('failed');
          return;
        }
      } catch (pollErr) {
        // Transient network error — keep polling
        console.warn('Poll error:', pollErr);
      }
    }, 2000);
  }, [sessionId]);

  const handleReset = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setStep('initial');
    setSessionId(null);
    setCandidateName('');
    setInterviewType('technical');
    setSelectedFile(null);
    setUploadProgress(0);
    setAnalysisProgress(0);
    setResults(null);
    setErrorMessage(null);
  };

  // ─── RENDER ──────────────────────────────────────────────────────────────

  if (isHealthLoading) {
    return <LoadingState message="Checking Interview Intelligence service..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interview Behavioral Analysis"
        description="Upload an interview recording to analyze observable behavioral signals"
        icon={Video}
      >
        {step !== 'initial' && (
          <Button variant="outline" size="sm" className="text-xs" onClick={handleReset}>
            <RefreshCw className="h-3 w-3 mr-1.5" />
            New Analysis
          </Button>
        )}
      </PageHeader>

      {/* IIA Health Banner */}
      {!iiaAvailable && !isHealthError && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4 flex items-center gap-3">
            <WifiOff className="h-5 w-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-medium">Interview Intelligence service is not reachable</p>
              <p className="text-xs text-muted-foreground">
                Ensure the IIA engine is running on the configured URL. Video analysis features are unavailable until the service is connected.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {isHealthError && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 flex items-center gap-3">
            <XCircle className="h-5 w-5 text-destructive shrink-0" />
            <div>
              <p className="text-sm font-medium">Cannot reach Interview Intelligence service</p>
              <p className="text-xs text-muted-foreground">
                The health check failed. This may be a network issue or the service may not be running.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: INITIAL ──────────────────────────────────────────────── */}
      {step === 'initial' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FileVideo className="h-4 w-4 text-primary" />
              Create Analysis Session
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="candidate-name" className="text-xs font-medium">
                Candidate Name
              </Label>
              <Input
                id="candidate-name"
                placeholder="Enter candidate name"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                disabled={isCreating || !iiaAvailable}
                className="h-9"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Interview Type</Label>
              <Select value={interviewType} onValueChange={setInterviewType} disabled={isCreating || !iiaAvailable}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVIEW_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleCreateSession}
              disabled={!candidateName.trim() || isCreating || !iiaAvailable}
              className="w-full h-9 text-sm"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                  Creating session...
                </>
              ) : (
                <>
                  Create Session
                  <ArrowRight className="h-3.5 w-3.5 ml-2" />
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: SESSION CREATED — File Upload ────────────────────────── */}
      {step === 'session_created' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Upload className="h-4 w-4 text-primary" />
              Upload Interview Recording
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-xs text-muted-foreground space-y-1">
              <p>Session: <span className="font-mono text-foreground">{sessionId}</span></p>
              <p>Candidate: <span className="font-medium text-foreground">{candidateName}</span></p>
            </div>

            <Separator />

            <div
              className={cn(
                'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
                selectedFile ? 'border-primary/40 bg-primary/5' : 'border-border hover:border-primary/30 hover:bg-muted/30'
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/avi"
                onChange={handleFileSelect}
                className="hidden"
              />
              {selectedFile ? (
                <div className="space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-primary mx-auto" />
                  <p className="text-sm font-medium">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                  <p className="text-2xs text-muted-foreground">Click to select a different file</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Video className="h-8 w-8 text-muted-foreground/50 mx-auto" />
                  <p className="text-sm font-medium">Click to select video file</p>
                  <p className="text-xs text-muted-foreground">
                    MP4, WebM, AVI, MOV — max 500 MB
                  </p>
                </div>
              )}
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errorMessage}
              </div>
            )}

            <Button
              onClick={handleUpload}
              disabled={!selectedFile || isUploading}
              className="w-full h-9 text-sm"
            >
              Upload Video
              <ArrowRight className="h-3.5 w-3.5 ml-2" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: UPLOADING ────────────────────────────────────────────── */}
      {step === 'uploading' && (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
            <p className="text-sm font-medium">Uploading video...</p>
            <Progress value={uploadProgress} className="max-w-xs mx-auto" />
            <p className="text-xs text-muted-foreground">{uploadProgress}%</p>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: UPLOADED — Start Analysis ────────────────────────────── */}
      {step === 'uploaded' && (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
            <div>
              <p className="text-sm font-semibold">Video uploaded successfully</p>
              <p className="text-xs text-muted-foreground mt-1">
                Ready to run behavioral analysis on the recording.
              </p>
            </div>
            <Button onClick={handleStartAnalysis} disabled={isStarting} className="h-9 text-sm">
              {isStarting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                  Starting...
                </>
              ) : (
                <>
                  <Brain className="h-3.5 w-3.5 mr-2" />
                  Start Analysis
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: PROCESSING ───────────────────────────────────────────── */}
      {step === 'processing' && (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
            <div>
              <p className="text-sm font-semibold">Analyzing interview recording...</p>
              <p className="text-xs text-muted-foreground mt-1">
                Processing video frames, detecting faces, analyzing speech and behavior.
              </p>
            </div>
            <Progress value={analysisProgress} className="max-w-sm mx-auto" />
            <p className="text-xs text-muted-foreground">{analysisProgress.toFixed(0)}% complete</p>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: FAILED ───────────────────────────────────────────────── */}
      {step === 'failed' && (
        <ErrorState
          title="Analysis Failed"
          message={errorMessage || 'An unexpected error occurred during analysis.'}
          onRetry={handleReset}
        />
      )}

      {/* ─── STEP: INSUFFICIENT DATA ────────────────────────────────────── */}
      {step === 'insufficient_data' && (
        <Card className="border-amber-500/30">
          <CardContent className="p-8 text-center space-y-4">
            <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
            <div>
              <p className="text-sm font-semibold">Insufficient Data for Analysis</p>
              <p className="text-xs text-muted-foreground mt-2 max-w-md mx-auto leading-relaxed">
                The analysis engine could not produce reliable scores from this recording.
                {results?.insufficiencyReason && (
                  <span className="block mt-1 font-medium text-foreground/70">
                    Reason: {results.insufficiencyReason}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                This may be caused by: no face visible in the video, no speech detected, poor lighting, or a very short recording.
              </p>
            </div>
            <Button variant="outline" size="sm" className="text-xs" onClick={handleReset}>
              <RefreshCw className="h-3 w-3 mr-1.5" />
              Try with a different recording
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ─── STEP: COMPLETED — Results Display ──────────────────────────── */}
      {step === 'completed' && results && (
        <ResultsDisplay results={results} candidateName={candidateName} sessionId={sessionId} />
      )}
    </div>
  );
}

// ─── RESULTS DISPLAY COMPONENT ─────────────────────────────────────────────

function ResultsDisplay({
  results,
  candidateName,
  sessionId,
}: {
  results: IIAResults;
  candidateName: string;
  sessionId: string | null;
}) {
  const scores = results.scores;
  const recruiterReport = results.recruiterReport;
  const candidateReport = results.candidateReport;
  const events = results.events;

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="border-primary/20 bg-primary/[0.02]">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Interview Behavioral Analysis</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Candidate: <span className="font-medium text-foreground">{candidateName}</span>
                {sessionId && (
                  <> &middot; Session: <span className="font-mono">{sessionId.slice(0, 8)}...</span></>
                )}
              </p>
            </div>
            {scores?.overall != null && (
              <div className="text-right shrink-0">
                <p className="text-2xs text-muted-foreground uppercase tracking-wider">Behavioral Composite</p>
                <p className={cn(
                  'text-2xl font-bold tabular-nums',
                  scores.overall >= 70 ? 'text-emerald-600' :
                  scores.overall >= 50 ? 'text-amber-600' :
                  'text-red-600'
                )}>
                  {scores.overall.toFixed(1)}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Dimension Scores */}
      {scores && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Observable Signal Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {Object.entries(DIMENSION_META).map(([key, meta]) => {
              const value = scores[key as keyof IIAScores];
              const Icon = meta.icon;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs font-semibold">{meta.label}</span>
                  </div>
                  <ScoreBar value={typeof value === 'number' ? value : null} />
                  <p className="text-2xs text-muted-foreground pl-5">{meta.description}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recruiter Summary */}
        {recruiterReport && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Recruiter Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {recruiterReport.summary && (
                <p className="text-xs text-foreground/80 leading-relaxed">{recruiterReport.summary}</p>
              )}

              {/* Flags */}
              {recruiterReport.flags?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Flags</p>
                  {recruiterReport.flags.map((flag: any, i: number) => (
                    <div key={i} className="flex items-start gap-2 p-2 rounded-md bg-muted/30 border border-border/50">
                      <FlagBadge severity={flag.severity} />
                      <div className="flex-1">
                        <p className="text-xs">{flag.message}</p>
                        <p className="text-2xs text-muted-foreground">{flag.category}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Recommendations */}
              {recruiterReport.recommendations?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Recommendations</p>
                  {recruiterReport.recommendations.map((rec: string, i: number) => (
                    <p key={i} className="text-xs text-foreground/80 flex items-start gap-1.5">
                      <ArrowRight className="h-3 w-3 text-primary mt-0.5 shrink-0" />
                      {rec}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Candidate Highlights */}
        {candidateReport && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Candidate Observations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {candidateReport.summary && (
                <p className="text-xs text-foreground/80 leading-relaxed">{candidateReport.summary}</p>
              )}

              {/* Strengths */}
              {candidateReport.strengths?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-emerald-600">Observed Strengths</p>
                  {candidateReport.strengths.map((s: any, i: number) => (
                    <p key={i} className="text-xs text-foreground/80 flex items-start gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500 mt-0.5 shrink-0" />
                      {s.message || s}
                    </p>
                  ))}
                </div>
              )}

              {/* Areas for improvement */}
              {candidateReport.weaknesses?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-amber-600">Areas to Note</p>
                  {candidateReport.weaknesses.map((w: any, i: number) => (
                    <p key={i} className="text-xs text-foreground/80 flex items-start gap-1.5">
                      <AlertCircle className="h-3 w-3 text-amber-500 mt-0.5 shrink-0" />
                      {w.message || w}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Events Summary */}
      {events && events.total_events > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Hand className="h-4 w-4 text-primary" />
              Notable Events ({events.total_events})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(events.events || []).slice(0, 15).map((event: any, i: number) => (
                <div key={i} className="flex items-start gap-2 text-xs py-1 border-b border-border/30 last:border-0">
                  <Badge variant="outline" className={cn(
                    'text-2xs shrink-0',
                    event.severity === 'high' ? 'border-destructive text-destructive' :
                    event.severity === 'medium' ? 'border-amber-500 text-amber-600' :
                    'border-muted-foreground text-muted-foreground'
                  )}>
                    {event.type || 'event'}
                  </Badge>
                  <span className="text-foreground/70">{event.description || event.message || JSON.stringify(event)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Disclaimer */}
      <Card className="border-border bg-muted/20">
        <CardContent className="p-4 flex items-start gap-3">
          <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <p className="text-2xs text-muted-foreground leading-relaxed">
            These metrics represent observable behavioral signals from video analysis.
            They do not constitute proof of candidate misconduct.
            Environmental factors, accessibility needs, and individual differences may influence these observations.
            Use these signals as one input among many in your evaluation process.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
