import type { PromptLensStore } from './store';
import type { PromptRecord } from './types';

export interface DetectionThresholds {
  /** latency above this (ms) marks a prompt as slow */
  slowMs: number;
  /** latency above this (ms) marks a prompt as critical-slow */
  criticalMs?: number;
}

export const DEFAULT_THRESHOLDS: DetectionThresholds = {
  slowMs: 5000,
  criticalMs: 15000,
};

export type IssueKind = 'failed' | 'slow' | 'critical-slow';

export interface PromptIssue {
  promptId: string;
  kind: IssueKind;
  detail: string;
  latencyMs?: number;
}

/** Classify a single prompt against thresholds. */
export function classifyPrompt(p: PromptRecord, thresholds: DetectionThresholds = DEFAULT_THRESHOLDS): PromptIssue[] {
  const issues: PromptIssue[] = [];
  if (p.status === 'failed' || p.error) {
    issues.push({ promptId: p.id, kind: 'failed', detail: p.error ?? 'prompt failed' });
  }
  if (p.latencyMs !== undefined) {
    if (thresholds.criticalMs !== undefined && p.latencyMs >= thresholds.criticalMs) {
      issues.push({ promptId: p.id, kind: 'critical-slow', detail: `latency ${p.latencyMs}ms >= critical ${thresholds.criticalMs}ms`, latencyMs: p.latencyMs });
    } else if (p.latencyMs >= thresholds.slowMs) {
      issues.push({ promptId: p.id, kind: 'slow', detail: `latency ${p.latencyMs}ms >= slow threshold ${thresholds.slowMs}ms`, latencyMs: p.latencyMs });
    }
  }
  return issues;
}

/** Scan the store and return all issues for all prompts. */
export function detectIssues(store: PromptLensStore, thresholds: DetectionThresholds = DEFAULT_THRESHOLDS): PromptIssue[] {
  const out: PromptIssue[] = [];
  for (const p of store.listPrompts()) out.push(...classifyPrompt(p, thresholds));
  return out;
}

/** Return prompts flagged as slow (or critical-slow). */
export function findSlowPrompts(store: PromptLensStore, thresholds: DetectionThresholds = DEFAULT_THRESHOLDS): PromptRecord[] {
  return store.listPrompts().filter(p => {
    const issues = classifyPrompt(p, thresholds);
    return issues.some(i => i.kind === 'slow' || i.kind === 'critical-slow');
  });
}

/** Return prompts flagged as failed. */
export function findFailedPrompts(store: PromptLensStore): PromptRecord[] {
  return store.listPrompts().filter(p => p.status === 'failed' || !!p.error);
}

/**
 * Re-evaluate all prompts and persist status/severity updates.
 * Returns the number of prompts updated.
 */
export function applyDetection(store: PromptLensStore, thresholds: DetectionThresholds = DEFAULT_THRESHOLDS): number {
  let updated = 0;
  for (const p of store.listPrompts()) {
    const issues = classifyPrompt(p, thresholds);
    const failed = issues.some(i => i.kind === 'failed');
    const critical = issues.some(i => i.kind === 'critical-slow');
    const slow = issues.some(i => i.kind === 'slow');
    const newStatus = failed ? 'failed' : slow || critical ? 'slow' : 'success';
    const newSeverity = failed ? 'high' : critical ? 'high' : slow ? 'medium' : undefined;
    if (p.status !== newStatus || (p.severity ?? undefined) !== newSeverity) {
      store.updatePromptStatus(p.id, newStatus, newSeverity);
      updated++;
    }
  }
  return updated;
}
