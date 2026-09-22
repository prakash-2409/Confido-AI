'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { EvidenceBadge } from '@/components/EvidenceBadge';
import { ConfidenceScore } from '@/components/ConfidenceScore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { recruiterApi, dashboardApi } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  AlertTriangle,
  Activity,
  ArrowRight,
  UserPlus,
  Bot,
  TrendingUp,
  Clock,
  Eye,
  FileText,
  MessageSquare,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  GraduationCap,
  Sparkles,
  Shield,
  Target,
  ChevronRight,
  Award,
} from 'lucide-react';

const PIPELINE_META = [
  { label: 'Applied', statuses: ['APPLIED'], color: 'bg-evidence-collected/10 text-evidence-collected border-evidence-collected/20' },
  { label: 'Screening', statuses: ['SCREENING', 'ASSESSMENT'], color: 'bg-evidence-review/10 text-evidence-review border-evidence-review/20' },
  { label: 'Interview', statuses: ['INTERVIEW', 'SHORTLISTED'], color: 'bg-primary/10 text-primary border-primary/20' },
  { label: 'Offer', statuses: ['OFFER'], color: 'bg-evidence-verified/10 text-evidence-verified border-evidence-verified/20' },
  { label: 'Hired', statuses: ['HIRED'], color: 'bg-evidence-verified/15 text-evidence-verified border-evidence-verified/25' },
];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// ─────────────────────────────────────────────────────────────────────────────
// STUDENT VIEW
// ─────────────────────────────────────────────────────────────────────────────
function StudentDashboard({ user }: { user: any }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['student-metrics'],
    queryFn: () => dashboardApi.getMetrics(),
  });

  if (isLoading) {
    return <LoadingState message="Loading your student command center..." />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load student dashboard metrics.'}
        onRetry={refetch}
      />
    );
  }

  const metrics = data?.data?.data;
  const careerReadiness = metrics?.careerReadiness || 0;
  const breakdown = metrics?.breakdown || { atsScore: 0, interviewScore: 0, roadmapProgress: 0, profileCompleteness: 30 };
  const recommendations = metrics?.recommendations || [];
  const timeline = metrics?.timeline || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${getGreeting()}, ${user?.name?.split(' ')[0] || 'Student'}`}
        description="Your verified evidence profile and career readiness hub"
        icon={GraduationCap}
      >
        <Link href="/dashboard/claims">
          <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Evidence Profile
          </Button>
        </Link>
        <Link href="/dashboard/readiness">
          <Button size="sm" className="text-xs h-8 gap-1.5">
            <Target className="h-3.5 w-3.5" />
            Check Readiness
          </Button>
        </Link>
      </PageHeader>

      {/* Hero Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">Overall Readiness</span>
              <Award className="h-3.5 w-3.5 text-primary" />
            </div>
            <span className="text-2xl font-bold font-mono">
              {careerReadiness > 0 ? `${careerReadiness}%` : <span className="text-base text-muted-foreground">Not assessed</span>}
            </span>
            <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${careerReadiness}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">ATS Resume Score</span>
              <FileText className="h-3.5 w-3.5 text-blue-500" />
            </div>
            <span className="text-2xl font-bold font-mono">
              {breakdown.atsScore > 0 ? `${breakdown.atsScore}%` : <span className="text-base text-muted-foreground">Not analyzed</span>}
            </span>
            <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-500"
                style={{ width: `${breakdown.atsScore}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">Interview Readiness</span>
              <Activity className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <span className="text-2xl font-bold font-mono">
              {breakdown.interviewScore > 0 ? `${breakdown.interviewScore}%` : <span className="text-base text-muted-foreground">Not assessed</span>}
            </span>
            <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${breakdown.interviewScore}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">Profile Integrity</span>
              <ShieldCheck className="h-3.5 w-3.5 text-purple-500" />
            </div>
            <span className="text-2xl font-bold font-mono">{breakdown.profileCompleteness}%</span>
            <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-purple-500"
                style={{ width: `${breakdown.profileCompleteness}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Two Column Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recommended Actions */}
        <Card className="lg:col-span-2 border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Recommended Steps For You
              </CardTitle>
              <Link href="/dashboard/claims">
                <Button variant="ghost" size="sm" className="text-xs h-7 text-muted-foreground">
                  Verify Skills
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            {recommendations.length > 0 ? (
              recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-start justify-between gap-4 p-3.5 rounded-lg bg-card/60 border border-border/70 hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{rec.title}</span>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-2xs py-0',
                          rec.priority === 'high'
                            ? 'border-red-500/40 text-red-500 bg-red-500/10'
                            : 'border-blue-500/40 text-blue-500 bg-blue-500/10'
                        )}
                      >
                        {rec.priority.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{rec.description}</p>
                  </div>
                  <Link href={rec.actionLink} className="shrink-0">
                    <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                      Start <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-muted-foreground">
                All profile steps up to date! Proceed to test your interview skills.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Launchpad */}
        <div className="space-y-6">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                Quick Launchpad
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-2">
              <Link href="/dashboard/claims" className="block">
                <div className="p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold">Evidence Profile</p>
                      <p className="text-2xs text-muted-foreground">Verify claims with code & credentials</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>

              <Link href="/dashboard/readiness" className="block">
                <div className="p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-blue-500/10 text-blue-500">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold">Placement Readiness</p>
                      <p className="text-2xs text-muted-foreground">Detailed benchmark & gap analysis</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>

              <Link href="/dashboard/interview" className="block">
                <div className="p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-500">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold">AI Interview Simulation</p>
                      <p className="text-2xs text-muted-foreground">Practice technical & behavioral rounds</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RECRUITER / PLACEMENT OFFICER VIEW
// ─────────────────────────────────────────────────────────────────────────────
function RecruiterDashboard({ user }: { user: any }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['recruiter-candidates'],
    queryFn: () => recruiterApi.getCandidates(),
  });

  if (isLoading) {
    return <LoadingState message="Loading recruiter pipeline..." />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load pipeline data.'}
        onRetry={refetch}
      />
    );
  }

  const candidates = data?.data?.data?.candidates || [];

  if (candidates.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`${getGreeting()}, ${user?.name?.split(' ')[0] || 'Recruiter'}`}
          description="Your hiring intelligence command center"
          icon={LayoutDashboard}
        />
        <EmptyState
          icon={Users}
          title="No candidates in pipeline"
          description="Publish jobs or invite candidates to see evidence-backed profiles."
          action={{
            label: 'Post New Job',
            href: '/dashboard/jobs/new',
          }}
        />
      </div>
    );
  }

  // Calculate stage counts dynamically
  const pipelineStages = PIPELINE_META.map((meta) => {
    const count = candidates.filter((c) => meta.statuses.includes(c.status)).length;
    return {
      label: meta.label,
      count,
      color: meta.color,
    };
  });

  // Calculate recent activity from applications
  const recentActivities = candidates
    .flatMap((c) =>
      (c.applications || []).map((app, idx) => ({
        id: `${c._id}-${idx}`,
        candidate: c.name,
        action: `Applied for ${app.jobTitle}`,
        detail: `Match: ${app.matchScore}%`,
        time: app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : '',
        timestamp: app.appliedAt ? new Date(app.appliedAt).getTime() : 0,
        icon:
          app.status === 'HIRED'
            ? CheckCircle2
            : app.status === 'REJECTED'
            ? XCircle
            : app.status === 'INTERVIEW'
            ? MessageSquare
            : FileText,
      }))
    )
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5);

  // Low evidence candidates (evidence score below 30)
  const lowEvidenceCandidates = candidates
    .filter((c) => c.evidenceScore < 30 && c.evidenceScore > 0)
    .map((c) => ({
      id: c._id,
      name: c.name,
      role: c.role,
      risk: 'Low evidence coverage',
      confidence: c.evidenceScore,
    }))
    .slice(0, 3);

  // Compute top skills dynamically
  const skillMap: Record<string, { count: number; totalConf: number }> = {};
  candidates.forEach((c) => {
    (c.skills || []).forEach((s) => {
      if (!skillMap[s.name]) {
        skillMap[s.name] = { count: 0, totalConf: 0 };
      }
      skillMap[s.name].count++;
      skillMap[s.name].totalConf += s.confidence;
    });
  });

  const topSkills = Object.entries(skillMap)
    .map(([skill, stats]) => ({
      skill,
      candidates: stats.count,
      avgConfidence: Math.round(stats.totalConf / stats.count),
    }))
    .sort((a, b) => b.candidates - a.candidates)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${getGreeting()}, ${user?.name?.split(' ')[0] || 'Recruiter'}`}
        description="Your hiring intelligence command center"
        icon={LayoutDashboard}
      >
        <Link href="/dashboard/jobs/new">
          <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5">
            <UserPlus className="h-3.5 w-3.5" />
            Create Job
          </Button>
        </Link>
        <Link href="/dashboard/copilot">
          <Button size="sm" className="text-xs h-8 gap-1.5">
            <Bot className="h-3.5 w-3.5" />
            Ask AI Copilot
          </Button>
        </Link>
      </PageHeader>

      {/* Pipeline overview */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {pipelineStages.map((stage) => (
          <Card key={stage.label} className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground">{stage.label}</span>
                <ArrowUpRight className="h-3 w-3 text-muted-foreground/40" />
              </div>
              <span className="text-2xl font-bold font-mono tabular-nums tracking-tight">{stage.count}</span>
              <div className={cn('mt-2 h-1 rounded-full w-full', stage.color.split(' ')[0])} />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Main grid: Activity + Risk + Skills */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Activity */}
        <Card className="lg:col-span-2 border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                Recent Activity
              </CardTitle>
              <Link href="/dashboard/workspace">
                <Button variant="ghost" size="sm" className="text-xs h-7 text-muted-foreground">
                  View all
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {recentActivities.length > 0 ? (
              <div className="space-y-0">
                {recentActivities.map((activity) => (
                  <div key={activity.id} className="flex items-start gap-3 py-3 border-b border-border/50 last:border-0">
                    <div className="h-7 w-7 rounded-md bg-muted/50 flex items-center justify-center shrink-0 mt-0.5">
                      <activity.icon className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{activity.candidate}</span>
                        <span className="text-2xs text-muted-foreground">·</span>
                        <span className="text-2xs text-muted-foreground">{activity.time}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {activity.action} — {activity.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No recent timeline activity.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right column */}
        <div className="space-y-6">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-evidence-risk" />
                Risk Indicators
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              {lowEvidenceCandidates.length > 0 ? (
                lowEvidenceCandidates.map((candidate) => (
                  <div key={candidate.id} className="p-3 rounded-lg bg-evidence-risk/5 border border-evidence-risk/10">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold">{candidate.name}</span>
                      <EvidenceBadge level="risk" size="sm" />
                    </div>
                    <p className="text-2xs text-muted-foreground mb-2">
                      {candidate.role} · {candidate.risk}
                    </p>
                    <ConfidenceScore
                      score={candidate.confidence}
                      size="sm"
                      reasoning="Evidence gaps detected across multiple sources"
                    />
                  </div>
                ))
              ) : (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No candidate risk indicators flagged.
                </div>
              )}
              <Link href="/dashboard/candidates" className="block">
                <Button variant="ghost" size="sm" className="w-full text-xs h-7 text-muted-foreground">
                  View all candidates
                  <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                Top Skills in Pipeline
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {topSkills.length > 0 ? (
                <div className="space-y-2.5">
                  {topSkills.map((skill) => (
                    <div key={skill.skill} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold w-20 truncate">{skill.skill}</span>
                        <span className="text-2xs text-muted-foreground">{skill.candidates} candidates</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-16 h-1 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary/60"
                            style={{ width: `${skill.avgConfidence}%` }}
                          />
                        </div>
                        <span className="text-2xs font-mono text-muted-foreground w-8 text-right">
                          {skill.avgConfidence}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No skill metrics cataloged yet.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN DASHBOARD COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth();

  const isRecruiterOrPlacement =
    user?.userType === 'recruiter' ||
    user?.userType === 'placement_officer' ||
    user?.role === 'admin';

  if (isRecruiterOrPlacement) {
    return <RecruiterDashboard user={user} />;
  }

  return <StudentDashboard user={user} />;
}
