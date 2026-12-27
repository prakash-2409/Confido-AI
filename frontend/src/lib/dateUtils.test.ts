import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate, formatDistanceToNow } from './dateUtils';

const NOW = new Date('2026-06-15T12:00:00.000Z');

test('formatDistanceToNow returns Unknown date for invalid timestamps', () => {
  assert.equal(formatDistanceToNow('not-a-date', NOW), 'Unknown date');
  assert.equal(formatDistanceToNow('', NOW), 'Unknown date');
  assert.equal(formatDistanceToNow(new Date(Number.NaN), NOW), 'Unknown date');
  assert.equal(formatDistanceToNow(NOW, new Date(Number.NaN)), 'Unknown date');
  assert.equal(formatDate('not-a-date'), 'Unknown date');
});

test('formatDistanceToNow handles future timestamps explicitly', () => {
  assert.equal(formatDistanceToNow('2026-06-15T12:00:30.000Z', NOW), 'in less than a minute');
  assert.equal(formatDistanceToNow('2026-06-15T12:01:00.000Z', NOW), 'in 1 minute');
  assert.equal(formatDistanceToNow('2026-06-15T12:15:00.000Z', NOW), 'in 15 minutes');
  assert.equal(formatDistanceToNow('2026-06-15T13:00:00.000Z', NOW), 'in 1 hour');
  assert.equal(formatDistanceToNow('2026-06-15T17:00:00.000Z', NOW), 'in 5 hours');
  assert.equal(formatDistanceToNow('2026-06-16T12:00:00.000Z', NOW), 'in 1 day');
  assert.equal(formatDistanceToNow('2026-06-18T12:00:00.000Z', NOW), 'in 3 days');
  assert.equal(formatDistanceToNow('2026-06-29T12:00:00.000Z', NOW), 'in 2 weeks');
  assert.equal(formatDistanceToNow('2026-08-20T12:00:00.000Z', NOW), 'in 2 months');
  assert.equal(formatDistanceToNow('2027-07-01T12:00:00.000Z', NOW), 'in over a year');
});

test('formatDistanceToNow preserves existing outputs for past and current timestamps', () => {
  assert.equal(formatDistanceToNow('2026-06-15T12:00:00.000Z', NOW), 'just now');
  assert.equal(formatDistanceToNow('2026-06-15T11:59:10.000Z', NOW), 'just now');
  assert.equal(formatDistanceToNow('2026-06-15T11:59:00.000Z', NOW), '1 minute ago');
  assert.equal(formatDistanceToNow('2026-06-15T11:45:00.000Z', NOW), '15 minutes ago');
  assert.equal(formatDistanceToNow('2026-06-15T11:00:00.000Z', NOW), '1 hour ago');
  assert.equal(formatDistanceToNow('2026-06-15T07:00:00.000Z', NOW), '5 hours ago');
  assert.equal(formatDistanceToNow('2026-06-14T12:00:00.000Z', NOW), '1 day ago');
  assert.equal(formatDistanceToNow('2026-06-12T12:00:00.000Z', NOW), '3 days ago');
  assert.equal(formatDistanceToNow('2026-06-01T12:00:00.000Z', NOW), '2 weeks ago');
  assert.equal(formatDistanceToNow('2026-04-01T12:00:00.000Z', NOW), '2 months ago');
  assert.equal(formatDistanceToNow('2025-01-01T12:00:00.000Z', NOW), 'over a year ago');
});

test('formatDistanceToNow compares timestamps consistently across time-zone offsets', () => {
  // 2026-06-15T17:30:00+05:30 is the exact same instant as 2026-06-15T12:00:00Z
  assert.equal(formatDistanceToNow('2026-06-15T17:30:00+05:30', NOW), 'just now');
  // 2026-06-15T19:30:00+05:30 is 2 hours after NOW
  assert.equal(formatDistanceToNow('2026-06-15T19:30:00+05:30', NOW), 'in 2 hours');
  // 2026-06-15T06:00:00-04:00 is 2 hours before NOW
  assert.equal(formatDistanceToNow('2026-06-15T06:00:00-04:00', NOW), '2 hours ago');
});
