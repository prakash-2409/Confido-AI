'use client';

import { PageHeader } from '@/components/PageHeader';
import { EvidenceBadge } from '@/components/EvidenceBadge';
import { ConfidenceScore } from '@/components/ConfidenceScore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { recruiterApi } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import Link from 'next/link';
import {
  ShieldCheck,
  Upload,
  FileText,
  Github,
  Linkedin,
  Code,
  MessageSquare,
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

const ICON_MAP: Record<string, any> = {
  'Resume': FileText,
  'GitHub': Github,
  'Interview': MessageSquare,
  'Assessment': Code,
  'LinkedIn': Linkedin,
  'Certificates': Award
};

export default function EvidenceEnginePage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['evidence-summary'],
    queryFn: () => recruiterApi.getEvidenceSummary()
  });

  if (isLoading) {
    return <LoadingState message="Loading evidence matrix..." />;
  }

  if (isError) {
    return (
      <ErrorState 
        message={error instanceof Error ? error.message : "Failed to load evidence engine matrix."} 
        onRetry={refetch}
      />
    );
  }

  const coverage = data?.data?.data?.coverage || [];

  if (coverage.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Evidence Engine"
          description="Multi-source evidence collection and verification dashboard"
          icon={ShieldCheck}
        />
        <EmptyState
          icon={ShieldCheck}
          title="No evidence indexed"
          description="Upload resumes or assessments to start collecting evidence."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evidence Engine"
        description="Multi-source evidence collection and verification dashboard"
        icon={ShieldCheck}
      >
        <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => refetch()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </PageHeader>

      {/* Evidence coverage matrix — real data from Applications+Evidence */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Evidence Coverage Matrix</CardTitle>
          <p className="text-xs text-muted-foreground">Verification status for candidates in your pipeline.</p>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Candidate</th>
                  <th className="text-center text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Claims</th>
                  <th className="text-center text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Verified</th>
                  <th className="text-center text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Evidence Items</th>
                  <th className="text-center text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Verification %</th>
                  <th className="text-center text-2xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2">Match</th>
                </tr>
              </thead>
              <tbody>
                {coverage.map((row) => (
                  <tr key={row.candidateId} className="border-b border-border/50">
                    <td className="px-3 py-2.5 text-xs font-semibold">
                      <Link href={`/dashboard/candidates/${row.candidateId}`} className="hover:text-primary transition-colors">
                        {row.candidate}
                      </Link>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className="text-xs font-mono">{row.totalClaims ?? 0}</span>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className="text-xs font-mono text-evidence-verified">{row.verifiedClaims ?? 0}</span>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className="text-xs font-mono">{row.totalEvidence ?? 0}</span>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className={cn(
                        "text-xs font-mono font-bold",
                        (row.overallVerification ?? 0) >= 70 ? 'text-evidence-verified' :
                        (row.overallVerification ?? 0) >= 30 ? 'text-evidence-review' : 'text-evidence-risk'
                      )}>{row.overallVerification ?? 0}%</span>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className={cn(
                        "text-xs font-mono font-bold",
                        (row.overall ?? 0) >= 70 ? 'text-evidence-verified' :
                        (row.overall ?? 0) >= 40 ? 'text-evidence-review' : 'text-evidence-risk'
                      )}>{row.overall ?? 0}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
