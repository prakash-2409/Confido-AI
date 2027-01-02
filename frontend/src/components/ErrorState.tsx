'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  const titleId = useId();
  const messageId = useId();

  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center select-none w-full">
      <div className="h-12 w-12 rounded-xl bg-destructive/10 flex items-center justify-center mb-4">
        <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" focusable="false" />
      </div>
      <div
        role="alert"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="flex flex-col items-center"
      >
        <h3 id={titleId} className="text-sm font-semibold text-foreground mb-1">{title}</h3>
        <p id={messageId} className="text-xs text-muted-foreground max-w-sm leading-relaxed mb-4">{message}</p>
      </div>
      {onRetry && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-xs h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={onRetry}
        >
          Try Again
        </Button>
      )}
    </div>
  );
}
