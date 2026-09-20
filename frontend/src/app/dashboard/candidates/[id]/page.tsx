'use client';

import { PageHeader } from '@/components/PageHeader';
import { EvidenceBadge } from '@/components/EvidenceBadge';
import { ConfidenceScore } from '@/components/ConfidenceScore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { recruiterApi, claimsApi, verificationApi, Claim, Evidence } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import {
  ArrowLeft,
  User,
  Mail,
  Briefcase,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Star,
  MinusCircle,
} from 'lucide-react';
import Link from 'next/link';

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  VERIFIED:           { label: 'VERIFIED',           className: 'border-evidence-verified text-evidence-verified bg-evidence-verified/10' },
  PARTIALLY_VERIFIED: { label: 'PARTIAL',             className: 'border-evidence-review text-evidence-review bg-evidence-review/10' },
  CLAIMED:            { label: 'CLAIMED',             className: 'border-evidence-collected text-evidence-collected bg-evidence-collected/10' },
  MISSING:            { label: 'MISSING',             className: 'border-evidence-risk text-evidence-risk bg-evidence-risk/10' },
  CONTRADICTED:       { label: 'CONTRADICTED',        className: 'border-destructive text-destructive bg-destructive/10' },
};

export default function CandidateProfilePage() {
  const params = useParams();
  const id = params.id as string;

  const { data: candidateData, isLoading: isLoadingCandidate, isError, error, refetch } = useQuery({
    queryKey: ['candidate-detail', id],
    queryFn: () => recruiterApi.getCandidateById(id),
    enabled: !!id,
  });

  const { data: claimsData } = useQuery({
    queryKey: ['candidate-claims', id],
    queryFn: () => claimsApi.getCandidateClaims(id),
    enabled: !!id,
  });

  const { data: evidenceData } = useQuery({
    queryKey: ['candidate-evidence-recruiter', id],
    queryFn: () => verificationApi.getCandidateEvidenceForRecruiter(id),
    enabled: !!id,
  });

  if (isLoadingCandidate) return <LoadingState message="Loading candidate profile..." />;

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load candidate profile.'}
        onRetry={refetch}
      />
    );
  }

  const candidate = candidateData?.data?.data?.candidate;
  const claims: Claim[] = claimsData?.data?.data?.claims || [];
  const evidenceItems: Partial<Evidence>[] = evidenceData?.data?.data?.evidence || [];
  const verificationNodes: Array<{ claimValue: string; claimType: string; status: string; confidence: number }> =
    evidenceData?.data?.data?.verificationNodes || candidate?.verificationNodes || [];

  if (!candidate) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/candidates" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4">
          <ArrowLeft className="h-3 w-3" />
          Back to candidates
        </Link>
        <EmptyState
          icon={User}
          title="Candidate not found"
          description="This candidate has not applied to your organization's jobs, or the profile does not exist."
        />
      </div>
    );
  }

  // Build evidence map by claim ID for drill-down
  const evidenceByClaimId: Record<string, Partial<Evidence>[]> = {};
  evidenceItems.forEach(ev => {
    const claimId = String(ev.claim);
    if (!evidenceByClaimId[claimId]) evidenceByClaimId[claimId] = [];
    evidenceByClaimId[claimId].push(ev);
  });

  const verifiedClaims = claims.filter(c => c.status === 'verified');
  const unverifiedClaims = claims.filter(c => c.status === 'unverified' || c.status === 'verifying');

  const overallEvLevel =
    verifiedClaims.length > 0 && verifiedClaims.length / Math.max(claims.length, 1) > 0.5 ? 'verified' :
    verifiedClaims.length > 0 ? 'collected' :
    claims.length > 0 ? 'review' : 'risk';

  // Latest application for match snapshot
  const latestApp = candidate.applications?.[0];
  const matchRequirements = candidate.matchRequirements || [];

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div>
        <Link href="/dashboard/candidates" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4">
          <ArrowLeft className="h-3 w-3" />
          Back to candidates
        </Link>

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-xl bg-primary/5 border border-primary/10 flex items-center justify-center text-lg font-bold text-primary">
              {candidate.name.split(' ').map((n: string) => n[0]).join('')}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">{candidate.name}</h1>
                <EvidenceBadge level={overallEvLevel} />
              </div>
              <p className="text-sm text-muted-foreground">
                {candidate.role && `${candidate.role} · `}{candidate.experience}
              </p>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-2xs text-muted-foreground flex items-center gap-1">
                  <Mail className="h-3 w-3" /> {candidate.email}
                </span>
                {latestApp && (
                  <span className="text-2xs text-muted-foreground flex items-center gap-1">
                    <Briefcase className="h-3 w-3" /> Applied for {latestApp.jobTitle}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary */}
      {candidate.summary && (
        <Card className="border-border bg-muted/20">
          <CardContent className="p-4">
            <p className="text-sm text-foreground leading-relaxed">{candidate.summary}</p>
          </CardContent>
        </Card>
      )}

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">

          {/* Job Match Requirements — evidence-backed capability view */}
          {matchRequirements.length > 0 && (
            <Card className="border-border border-l-4 border-l-primary">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Star className="h-4 w-4 text-primary" />
                  Job Match: {latestApp?.jobTitle}
                  <span className="ml-auto text-xs font-mono text-primary">{latestApp?.matchScore ?? candidate.evidenceScore}%</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-2">
                {matchRequirements.map((req, i) => {
                  const badge = STATUS_BADGE[req.status] || STATUS_BADGE['MISSING'];
                  return (
                    <div key={i} className="flex items-center justify-between py-1.5 border-b border-border/40 last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">{req.skill}</span>
                        {req.type === 'REQUIRED' && (
                          <span className="text-2xs text-muted-foreground border border-border px-1 rounded">required</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {req.evidenceScore > 0 && (
                          <span className="text-2xs font-mono text-muted-foreground">{req.evidenceScore}%</span>
                        )}
                        <Badge variant="outline" className={cn('text-2xs', badge.className)}>
                          {badge.label}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {/* Verified Capabilities with Evidence Drill-Down */}
          <Card className="border-border border-l-4 border-l-evidence-verified">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-evidence-verified" />
                Verified Capabilities
                <Badge variant="outline" className="ml-auto text-2xs border-evidence-verified text-evidence-verified">
                  {verifiedClaims.length} verified
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              {verifiedClaims.length === 0 ? (
                <p className="text-xs text-muted-foreground">No claims have been verified by platform evidence yet.</p>
              ) : (
                verifiedClaims.map((claim) => {
                  const claimEvidence = evidenceByClaimId[claim._id] || [];
                  return (
                    <div key={claim._id} className="p-3 rounded-lg border border-evidence-verified/20 bg-evidence-verified/5">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{claim.value}</span>
                          <Badge variant="outline" className="text-2xs border-evidence-verified text-evidence-verified bg-evidence-verified/10">
                            VERIFIED
                          </Badge>
                        </div>
                        <span className="text-2xs text-muted-foreground">{claim.type}</span>
                      </div>
                      {claimEvidence.length > 0 && (
                        <div className="mt-2 space-y-2">
                          <p className="text-2xs font-semibold text-muted-foreground uppercase tracking-wide">Supporting Evidence</p>
                          {claimEvidence.map((ev, i) => (
                            <div key={i} className="bg-background border border-border/40 rounded-md p-3 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-medium">{ev.sourceMechanism}</span>
                                <span className="text-xs font-mono font-bold text-evidence-verified">{ev.evidenceScore}/100</span>
                              </div>
                              {ev.structuredEvaluation?.supported_claims?.slice(0, 2).map((obs, j) => (
                                <div key={j} className="flex items-start gap-1.5 text-2xs text-foreground/70">
                                  <CheckCircle2 className="h-3 w-3 text-evidence-verified mt-0.5 shrink-0" />
                                  {obs}
                                </div>
                              ))}
                              <p className="text-2xs text-muted-foreground">
                                Evaluated:{' '}
                                {ev.evaluatorMetadata?.evaluatedAt
                                  ? new Date(ev.evaluatorMetadata.evaluatedAt).toLocaleDateString()
                                  : 'N/A'}{' '}
                                · Method: {ev.structuredEvaluation?.evaluationMethod}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Unverified Claims */}
          <Card className="border-border border-l-4 border-l-evidence-review">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-evidence-review" />
                Unverified Claims
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Extracted from resume but not yet backed by platform evidence.
              </p>
            </CardHeader>
            <CardContent className="pt-0 space-y-2">
              {unverifiedClaims.length === 0 ? (
                <p className="text-xs text-muted-foreground">No pending unverified claims.</p>
              ) : (
                unverifiedClaims.map((claim) => (
                  <div key={claim._id} className="p-3 rounded-lg border border-border bg-card flex items-center justify-between">
                    <div>
                      <span className="text-sm font-semibold text-foreground/80">{claim.value}</span>
                      {claim.context && (
                        <p className="text-xs text-muted-foreground italic mt-0.5">&ldquo;{claim.context}&rdquo;</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-2xs border-evidence-review text-evidence-review">
                        {claim.status.toUpperCase()}
                      </Badge>
                      <span className="text-2xs text-muted-foreground">{claim.source}</span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right sidebar */}
        <div className="space-y-6">
          {/* Scores from match snapshot */}
          <Card className="border-border">
            <CardContent className="p-4 space-y-4">
              <ConfidenceScore
                score={candidate.evidenceScore}
                label="Overall Match"
                reasoning="Derived from job requirements vs verified/claimed capabilities."
                size="md"
              />
              <Separator />
              <ConfidenceScore
                score={candidate.hiringReadiness}
                label="Evidence Coverage"
                reasoning="Percentage of required skills covered by claims or evidence."
                size="md"
              />
              <Separator />
              <div>
                <p className="text-2xs font-semibold text-muted-foreground mb-2">Capability Breakdown</p>
                <div className="space-y-1.5">
                  {(['VERIFIED', 'PARTIALLY_VERIFIED', 'CLAIMED', 'MISSING'] as const).map(status => {
                    const count = (candidate.skills || []).filter((s: { status: string }) => s.status === status).length;
                    const badge = STATUS_BADGE[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge variant="outline" className={cn('text-2xs', badge.className)}>{badge.label}</Badge>
                        <span className="text-xs font-mono font-semibold">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Applications */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-muted-foreground" />
                Applications
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-2">
              {(candidate.applications || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No applications found.</p>
              ) : (
                (candidate.applications || []).map((app: { _id: string; jobTitle: string; status: string; matchScore: number; appliedAt: string }) => (
                  <div key={app._id} className="p-2.5 rounded-md border border-border">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold">{app.jobTitle}</span>
                      <span className="text-2xs font-mono text-muted-foreground">{app.matchScore}%</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-2xs text-muted-foreground">
                        {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : ''}
                      </span>
                      <span className="text-2xs font-medium">{app.status}</span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Activity Timeline */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {(candidate.timeline || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No timeline events yet.</p>
              ) : (
                <div className="relative border-l border-border pl-4 space-y-4">
                  {(candidate.timeline || []).slice(0, 8).map((event: { eventType: string; summary: string; timestamp: string }, i: number) => (
                    <div key={i} className="relative">
                      <div className="absolute -left-[21px] top-0.5 h-2.5 w-2.5 rounded-full bg-border border-2 border-background" />
                      <span className="text-2xs text-muted-foreground font-medium block">
                        {event.timestamp ? new Date(event.timestamp).toLocaleDateString() : ''}
                      </span>
                      <span className="text-xs font-semibold block">{event.eventType?.replace(/_/g, ' ')}</span>
                      {event.summary && <span className="text-2xs text-muted-foreground">{event.summary}</span>}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
