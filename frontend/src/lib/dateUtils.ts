/**
 * Date utility functions — lightweight alternative to date-fns
 * Avoids adding external dependencies for simple formatting.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Format date string as "MMM D, YYYY"
 */
export const formatDate = (dateStr: string | Date): string => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Unknown date';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

/**
 * Format relative time (e.g., "3 days ago" or "in 3 days").
 * Returns "Unknown date" for invalid timestamps.
 * Comparisons use UTC epoch milliseconds (`Date.prototype.getTime`), so ISO-8601
 * timestamps with explicit time-zone offsets are compared unambiguously.
 */
export const formatDistanceToNow = (
  dateStr: string | Date,
  now: Date = new Date()
): string => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime()) || isNaN(now.getTime())) return 'Unknown date';

  const diffMs = now.getTime() - d.getTime();
  if (diffMs < 0) {
    const futureSecs = Math.floor(-diffMs / 1000);
    const futureMins = Math.floor(futureSecs / 60);
    const futureHours = Math.floor(futureMins / 60);
    const futureDays = Math.floor(futureHours / 24);
    const futureWeeks = Math.floor(futureDays / 7);
    const futureMonths = Math.floor(futureDays / 30);

    if (futureSecs < 60) return 'in less than a minute';
    if (futureMins < 60) return `in ${futureMins} minute${futureMins === 1 ? '' : 's'}`;
    if (futureHours < 24) return `in ${futureHours} hour${futureHours === 1 ? '' : 's'}`;
    if (futureDays < 7) return `in ${futureDays} day${futureDays === 1 ? '' : 's'}`;
    if (futureWeeks < 4) return `in ${futureWeeks} week${futureWeeks === 1 ? '' : 's'}`;
    if (futureMonths < 12) return `in ${futureMonths} month${futureMonths === 1 ? '' : 's'}`;
    return 'in over a year';
  }

  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  if (diffWeeks < 4) return `${diffWeeks} week${diffWeeks === 1 ? '' : 's'} ago`;
  if (diffMonths < 12) return `${diffMonths} month${diffMonths === 1 ? '' : 's'} ago`;
  return `over a year ago`;
};

/**
 * Format duration in seconds to "MM:SS"
 */
export const formatDuration = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};
