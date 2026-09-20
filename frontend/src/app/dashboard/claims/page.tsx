'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { claimsApi, verificationApi, resumeApi, Claim } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LoadingState } from '@/components/LoadingState';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import {
    ShieldAlert,
    ShieldCheck,
    FileText,
    Briefcase,
    GraduationCap,
    FolderDot,
    CheckCircle2,
    Play,
    Loader2,
    Eye,
    AlertTriangle,
    XCircle,
    RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const getTypeIcon = (type: string) => {
    switch (type) {
        case 'Skill':      return <Briefcase className="h-3.5 w-3.5" />;
        case 'Experience': return <Briefcase className="h-3.5 w-3.5" />;
        case 'Education':  return <GraduationCap className="h-3.5 w-3.5" />;
        case 'Project':    return <FolderDot className="h-3.5 w-3.5" />;
        default:           return <FileText className="h-3.5 w-3.5" />;
    }
};

const STATUS_CONFIG: Record<string, { label: string; badgeClass: string; icon: React.ReactNode }> = {
    unverified: {
        label: 'UNVERIFIED',
        badgeClass: 'border-evidence-review text-evidence-review bg-evidence-review/10',
        icon: <ShieldAlert className="h-3.5 w-3.5" />,
    },
    verifying: {
        label: 'VERIFYING...',
        badgeClass: 'border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950/20',
        icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
    },
    verified: {
        label: 'VERIFIED',
        badgeClass: 'border-evidence-verified text-evidence-verified bg-evidence-verified/10',
        icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
    refuted: {
        label: 'REFUTED',
        badgeClass: 'border-evidence-risk text-evidence-risk bg-evidence-risk/10',
        icon: <XCircle className="h-3.5 w-3.5" />,
    },
};

// ─── Extraction Status Banner ─────────────────────────────────────────────────

function ExtractionStatusBanner({ resumeId }: { resumeId?: string }) {
    const queryClient = useQueryClient();

    const { data: statusData } = useQuery({
        queryKey: ['extraction-status', resumeId],
        queryFn: () => resumeApi.getExtractionStatus(resumeId!),
        enabled: !!resumeId,
        refetchInterval: (query) => {
            const status = query.state.data?.data?.data?.extractionStatus;
            if (status === 'PROCESSING' || status === 'PENDING') return 3000;
            return false;
        },
    });

    const retryMutation = useMutation({
        mutationFn: () => resumeApi.retryExtraction(resumeId!),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['extraction-status', resumeId] });
            queryClient.invalidateQueries({ queryKey: ['my-claims'] });
        },
    });

    const extraction = statusData?.data?.data;
    if (!extraction || extraction.extractionStatus === 'COMPLETED') return null;

    if (extraction.extractionStatus === 'PENDING' || extraction.extractionStatus === 'PROCESSING') {
        return (
            <Card className="border-amber-300/40 bg-amber-50/50 dark:bg-amber-950/10">
                <CardContent className="p-4 flex items-center gap-3">
                    <Loader2 className="h-4 w-4 text-amber-600 animate-spin shrink-0" />
                    <div className="flex-1">
                        <p className="text-sm font-medium text-amber-800 dark:text-amber-200">Extracting claims from your resume...</p>
                        <p className="text-xs text-muted-foreground">This usually takes 5-15 seconds. Claims will appear automatically.</p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (extraction.extractionStatus === 'FAILED') {
        return (
            <Card className="border-evidence-risk/30 bg-evidence-risk/5">
                <CardContent className="p-4 flex items-center gap-3">
                    <XCircle className="h-4 w-4 text-evidence-risk shrink-0" />
                    <div className="flex-1">
                        <p className="text-sm font-medium text-evidence-risk">Claim extraction failed</p>
                        <p className="text-xs text-muted-foreground">
                            {extraction.error?.message || 'An unexpected error occurred.'}
                            {extraction.retryCount > 0 && ` (${extraction.retryCount} attempts)`}
                        </p>
                    </div>
                    {extraction.error?.retryable !== false && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="shrink-0 gap-1.5 text-xs"
                            onClick={() => retryMutation.mutate()}
                            disabled={retryMutation.isPending}
                        >
                            {retryMutation.isPending
                                ? <Loader2 className="h-3 w-3 animate-spin" />
                                : <RefreshCw className="h-3 w-3" />
                            }
                            Retry
                        </Button>
                    )}
                </CardContent>
            </Card>
        );
    }

    return null;
}

// ─── Claim Card ───────────────────────────────────────────────────────────────

function ClaimCard({ claim }: { claim: Claim }) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [error, setError] = useState<string | null>(null);

    const statusCfg = STATUS_CONFIG[claim.status] || STATUS_CONFIG.unverified;

    const initiateVerification = useMutation({
        mutationFn: () => verificationApi.initiateClaim(claim._id),
        onSuccess: (res) => {
            const sessionId = res.data?.data?.session?._id;
            if (sessionId) {
                queryClient.invalidateQueries({ queryKey: ['my-claims'] });
                router.push(`/dashboard/claims/verify/${sessionId}`);
            }
        },
        onError: (err: any) => {
            setError(err?.response?.data?.error?.message || 'Failed to start verification. Please try again.');
        },
    });

    return (
        <Card className={cn(
            'overflow-hidden flex flex-col transition-all border',
            claim.status === 'unverified' && 'border-evidence-review/20 bg-gradient-to-br from-background to-evidence-review/5',
            claim.status === 'verifying'  && 'border-amber-200/40 bg-gradient-to-br from-background to-amber-50/30 dark:to-amber-950/10',
            claim.status === 'verified'   && 'border-evidence-verified/20 bg-gradient-to-br from-background to-evidence-verified/5',
            claim.status === 'refuted'    && 'border-evidence-risk/20 bg-gradient-to-br from-background to-evidence-risk/5',
        )}>
            <CardHeader className="pb-3 flex-row items-start justify-between space-y-0">
                <div className="space-y-1.5 pr-4">
                    <Badge
                        variant="outline"
                        className={cn('text-2xs font-mono gap-1 flex items-center w-fit', statusCfg.badgeClass)}
                    >
                        {statusCfg.icon}
                        {statusCfg.label}
                    </Badge>
                    <CardTitle className="text-base leading-tight">{claim.value}</CardTitle>
                    <CardDescription className="flex items-center gap-1.5 text-xs">
                        {getTypeIcon(claim.type)} {claim.type} · {claim.source}
                    </CardDescription>
                </div>
            </CardHeader>

            {claim.context && (
                <CardContent className="pt-0">
                    <p className="text-sm text-muted-foreground italic bg-muted/30 p-3 rounded-md border border-border/50 leading-relaxed">
                        &ldquo;{claim.context}&rdquo;
                    </p>
                </CardContent>
            )}

            {claim.verificationMethod && claim.status !== 'verified' && (
                <div className="mx-6 mb-3 text-xs bg-muted/20 border border-border/30 rounded-md p-2.5 flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                    <span className="text-muted-foreground">Recommended: <span className="text-foreground font-medium">{claim.verificationMethod}</span></span>
                </div>
            )}

            {error && (
                <div className="mx-6 mb-3 text-xs text-evidence-risk bg-evidence-risk/10 rounded-md p-2">{error}</div>
            )}

            <CardFooter className="mt-auto pt-4 border-t border-border/40 bg-background/50">
                {claim.status === 'unverified' && (
                    <Button
                        onClick={() => initiateVerification.mutate()}
                        disabled={initiateVerification.isPending}
                        className="w-full gap-2 bg-primary/90 hover:bg-primary shadow-sm"
                        size="sm"
                    >
                        {initiateVerification.isPending
                            ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Starting...</>
                            : <><Play className="h-3.5 w-3.5" />Verify This Claim</>
                        }
                    </Button>
                )}
                {claim.status === 'verifying' && claim.activeSessionId && (
                    <Link href={`/dashboard/claims/verify/${claim.activeSessionId}`} className="w-full">
                        <Button variant="outline" className="w-full gap-2" size="sm">
                            <ChevronRightIcon className="h-3.5 w-3.5" />Resume Verification
                        </Button>
                    </Link>
                )}
                {claim.status === 'verified' && (
                    <div className="w-full flex items-center gap-2 text-xs text-evidence-verified">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Verified — evidence on record</span>
                    </div>
                )}
                {claim.status === 'refuted' && (
                    <div className="w-full flex items-center gap-2 text-xs text-evidence-risk">
                        <XCircle className="h-4 w-4" />
                        <span>Evidence contradicts this claim</span>
                    </div>
                )}
            </CardFooter>
        </Card>
    );
}

// Helper icon since lucide doesn't export ChevronRightIcon separately
const ChevronRightIcon = ({ className }: { className?: string }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>
);

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ClaimsProfilePage() {
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['my-claims'],
        queryFn: () => claimsApi.getMyClaims(),
    });

    const { data: resumesData } = useQuery({
        queryKey: ['my-resumes'],
        queryFn: () => resumeApi.getAll(),
    });

    const latestResumeId = resumesData?.data?.data?.resumes?.[0]?._id;

    if (isLoading) return <LoadingState message="Loading your evidence profile..." />;
    if (isError) return (
        <ErrorState
            message={error instanceof Error ? error.message : 'Failed to load claims.'}
            onRetry={refetch}
        />
    );

    const claims: Claim[] = data?.data?.data?.claims || [];

    if (claims.length === 0) {
        return (
            <div className="space-y-6">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <ShieldCheck className="h-6 w-6 text-primary" />
                        Evidence Profile
                    </h1>
                    <p className="text-sm text-muted-foreground">Verified capabilities backed by platform evidence</p>
                </div>
                <ExtractionStatusBanner resumeId={latestResumeId} />
                <EmptyState
                    icon={FileText}
                    title="No claims found"
                    description="Upload your resume to automatically extract claims and begin the verification process."
                    action={{
                        label: 'Upload Resume',
                        onClick: () => window.location.href = '/dashboard/readiness',
                    }}
                />
            </div>
        );
    }

    const byStatus = {
        unverified: claims.filter(c => c.status === 'unverified'),
        verifying:  claims.filter(c => c.status === 'verifying'),
        verified:   claims.filter(c => c.status === 'verified'),
        refuted:    claims.filter(c => c.status === 'refuted'),
    };

    return (
        <div className="space-y-8 pb-10">
            {/* Header */}
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <ShieldCheck className="h-6 w-6 text-primary" />
                    Evidence Profile
                </h1>
                <p className="text-sm text-muted-foreground">
                    Claims extracted from your profile. Each claim remains <strong>UNVERIFIED</strong> until backed by platform evidence.
                </p>
            </div>

            {/* Extraction status banner */}
            <ExtractionStatusBanner resumeId={latestResumeId} />

            {/* Summary stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Total Claims',        value: claims.length,              color: '' },
                    { label: 'Unverified',          value: byStatus.unverified.length, color: 'text-evidence-review' },
                    { label: 'Verified',            value: byStatus.verified.length,   color: 'text-evidence-verified' },
                    { label: 'In Progress',         value: byStatus.verifying.length,  color: 'text-amber-600' },
                ].map(({ label, value, color }) => (
                    <Card key={label}>
                        <CardContent className="p-4">
                            <p className="text-xs text-muted-foreground mb-1">{label}</p>
                            <p className={cn('text-2xl font-bold font-mono', color)}>{value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* In-progress verifications */}
            {byStatus.verifying.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-base font-bold flex items-center gap-2">
                        <Loader2 className="h-4 w-4 text-amber-500 animate-spin" />
                        Verification In Progress
                    </h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {byStatus.verifying.map(claim => <ClaimCard key={claim._id} claim={claim} />)}
                    </div>
                </section>
            )}

            {/* Unverified claims inbox */}
            <section className="space-y-4">
                <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4 text-evidence-review" />
                        Claims Inbox
                        <span className="text-sm font-normal text-muted-foreground">— requires verification</span>
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                        These were extracted from your resume or profile. Each is treated as a claim until you provide evidence.
                    </p>
                </div>
                {byStatus.unverified.length === 0 ? (
                    <Card className="bg-muted/30 border-dashed">
                        <CardContent className="p-8 text-center text-muted-foreground">
                            <CheckCircle2 className="h-8 w-8 mx-auto mb-3 text-evidence-verified/50" />
                            <p className="text-sm">No unverified claims outstanding.</p>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {byStatus.unverified.map(claim => <ClaimCard key={claim._id} claim={claim} />)}
                    </div>
                )}
            </section>

            {/* Verified capabilities */}
            {byStatus.verified.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-base font-bold flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-evidence-verified" />
                        Verified Capabilities
                    </h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {byStatus.verified.map(claim => <ClaimCard key={claim._id} claim={claim} />)}
                    </div>
                </section>
            )}
        </div>
    );
}
