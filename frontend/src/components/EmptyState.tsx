'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  announce?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  announce = true,
  className,
}: EmptyStateProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center py-16 px-6 text-center select-none",
        className
      )}
    >
      <div className="h-12 w-12 rounded-xl bg-muted/60 flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-muted-foreground/60" aria-hidden="true" focusable="false" />
      </div>
      <div
        role={announce ? 'status' : undefined}
        aria-labelledby={announce ? titleId : undefined}
        aria-describedby={announce ? descriptionId : undefined}
        className="flex flex-col items-center"
      >
        <h3 id={titleId} className="text-sm font-semibold text-foreground mb-1">{title}</h3>
        <p id={descriptionId} className="text-xs text-muted-foreground max-w-sm leading-relaxed">{description}</p>
      </div>
      {action && (
        <Button
          size="sm"
          type={action.href ? undefined : 'button'}
          className="mt-4 text-xs h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={action.onClick}
          asChild={!!action.href}
        >
          {action.href ? (
            <a href={action.href}>{action.label}</a>
          ) : (
            action.label
          )}
        </Button>
      )}
    </div>
  );
}
