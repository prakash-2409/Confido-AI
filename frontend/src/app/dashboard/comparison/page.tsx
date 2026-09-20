'use client';

import { PageHeader } from '@/components/PageHeader';
import { EvidenceBadge } from '@/components/EvidenceBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { recruiterApi, Candidate } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { GitCompareArrows, CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import Link from 'next/link';

const STATUS_BADGE: Record<string, { label: string; className: string; icon: React.FC<{ className?: string }> }> = {
  VERIFIED:           { label: 'VERIFIED',   className: 'border-evidence-verified text-evidence-verified bg-evidence-verified/10', icon: CheckCircle2 },
  PARTIALLY_VERIFIED: { label: 'PARTIAL',    className: 'border-evidence-review text-evidence-review bg-evidence-review/10',       icon: MinusCircle },
  CLAIMED:            { label: 'CLAIMED',    className: 'border-evidence-collected text-evidence-collected bg-evidence-collected/10', icon: MinusCircle },
  MISSING:            { label: 'MISSING',    className: 'border-evidence-risk text-evidence-risk bg-evidence-risk/10',               icon: XCircle },
  CONTRADICTED:       { label: 'CONTRADICTED', className: 'border-destructive text-destructive bg-destructive/10',                  icon: XCircle },
};

function CandidateColumn({ candidate }: { candidate: Candidate }) {
  const verifiedSkills = (candidate.skills || []).filter(s => s.status === 'VERIFIED');
  const claimedSkills  = (candidate.skills || []).filter(s => s.status === 'CLAIMED');
  const missingSkills  = (candidate.skills || []).filter(s => s.status === 'MISSING');
  const evLevel =
    verifiedSkills.length / Math.max((candidate.skills || []).length, 1) > 0.5 ? 'verified' :
    verifiedSkills.length > 0 ? 'collected' :
    claimedSkills.length > 0 ? 'review' : 'risk';

  return (
    <div className="flex-1 min-w-[260px]">
      {/* Header */}
      <Card className="border-border mb-4">
        <CardContent className="p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-10 w-10 rounded-xl bg-primary/5 border border-primary/10 flex items-center justify-center text-sm font-bold text-primary">
              {candidate.name.split(' ').map((n: string) => n[0]).join('')}
            </div>
            <div>
              <Link href={`/dashboard/candidates/${candidate._id}`} className="text-sm font-semibold hover:text-primary transition-colors">
                {candidate.name}
              </Link>
              <p className="text-2xs text-muted-foreground">{candidate.role || candidate.email}</p>
            </div>
          </div>
          <EvidenceBadge level={evLevel} />
          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="text-center p-2 rounded bg-muted/30">
              <p className="text-lg font-bold font-mono">{candidate.evidenceScore}%</p>
              <p className="text-2xs text-muted-foreground">Match</p>
            </div>
            <div className="text-center p-2 rounded bg-muted/30">
              <p className="text-lg font-bold font-mono">{verifiedSkills.length}/{(candidate.skills || []).length}</p>
              <p className="text-2xs text-muted-foreground">Verified</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Skills by status */}
      {[
        { label: 'Verified Skills', items: verifiedSkills, status: 'VERIFIED' },
        { label: 'Claimed (Unverified)', items: claimedSkills, status: 'CLAIMED' },
        { label: 'Missing', items: missingSkills, status: 'MISSING' },
      ].map(group => (
        <Card key={group.label} className="border-border mb-3">
          <CardHeader className="pb-2 pt-3 px-4">
            <CardTitle className="text-2xs font-semibold text-muted-foreground uppercase tracking-wider">
              {group.label} ({group.items.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 px-4 pb-3">
            {group.items.length === 0 ? (
              <p className="text-2xs text-muted-foreground">None</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((skill, i) => {
                  const badge = STATUS_BADGE[group.status];
                  return (
                    <Badge key={i} variant="outline" className={cn('text-2xs', badge.className)}>
                      {skill.name}
                    </Badge>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ))}

      {/* Applications */}
      {(candidate.applications || []).length > 0 && (
        <Card className="border-border">
          <CardHeader className="pb-2 pt-3 px-4">
            <CardTitle className="text-2xs font-semibold text-muted-foreground uppercase tracking-wider">Applications</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 px-4 pb-3 space-y-1.5">
            {candidate.applications.slice(0, 3).map(app => (
              <div key={app._id} className="flex items-center justify-between text-xs">
                <span className="truncate mr-2">{app.jobTitle}</span>
                <span className="font-mono text-muted-foreground shrink-0">{app.matchScore}%</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ComparisonPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['candidates-comparison'],
    queryFn: () => recruiterApi.getCandidates(),
  });

  if (isLoading) return <LoadingState message="Loading candidate profiles for comparison..." />;

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load candidates.'}
        onRetry={refetch}
      />
    );
  }

  const candidatesList = data?.data?.data?.candidates || [];

  if (candidatesList.length < 2) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Candidate Comparison"
          description="Side-by-side evidence-backed capability comparison"
          icon={GitCompareArrows}
        />
        <EmptyState
          icon={GitCompareArrows}
          title="Not enough candidates to compare"
          description="You need at least 2 applicants in your pipeline. Post jobs and wait for students to apply."
          action={{ label: 'View Candidates', href: '/dashboard/candidates' }}
        />
      </div>
    );
  }

  // Compare first two candidates (future: allow selection)
  const c1 = candidatesList[0];
  const c2 = candidatesList[1];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidate Comparison"
        description="Side-by-side evidence-backed capability comparison (showing top 2 applicants)"
        icon={GitCompareArrows}
      />

      <div className="flex gap-4 items-start overflow-x-auto">
        <CandidateColumn candidate={c1} />
        <div className="flex flex-col items-center justify-center py-8 shrink-0">
          <GitCompareArrows className="h-6 w-6 text-muted-foreground/40" />
        </div>
        <CandidateColumn candidate={c2} />
      </div>

      <p className="text-2xs text-muted-foreground text-center">
        All scores are derived from verified evidence, partial verification, or unverified claims — never fabricated.
        <Link href="/dashboard/candidates" className="ml-1 underline hover:text-foreground">View all candidates →</Link>
      </p>
    </div>
  );
}
