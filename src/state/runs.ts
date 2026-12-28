import Anthropic from '@anthropic-ai/sdk';
import { fetch as streamingFetch } from 'expo/fetch';
import { create } from 'zustand';

import { applyOutput } from '@/core/case';
import { ClaudeEngine, MODELS } from '@/core/engine/claude';
import { acceptHandoff } from '@/core/engine/handoff';
import { PubMed } from '@/core/evidence';
import type { Task } from '@/core/schemas';
import type { Case, Facility, Patient } from '@/core/types';
import type { Review } from '@/core/validate';

import { updateCase, useStore } from './store';

/** Requests in progress. They live outside the screens so leaving a case does not cancel its suggestion. */
type Run = { status: 'running' | 'failed'; progress: string; error: string };
export const useRuns = create<Record<string, Run | undefined>>(() => ({}));

const controllers = new Map<string, AbortController>();
const runKey = (caseId: string, task: Task) => `${caseId}:${task}`;
export const useRun = (caseId: string, task: Task) => useRuns((s) => s[runKey(caseId, task)]);

const pubmed = new PubMed((url, init) => streamingFetch(url, init) as unknown as Promise<Response>);

export function createClient(apiKey: string) {
  return new Anthropic({
    apiKey,
    // Optional override for a hospital gateway or a test server; unset means the real Claude API.
    baseURL: process.env.EXPO_PUBLIC_CLAUDE_BASE_URL || undefined,
    // The key belongs to the physician using this device and is stored only here.
    dangerouslyAllowBrowser: true,
    fetch: streamingFetch as unknown as typeof globalThis.fetch,
  });
}

type Work = (input: { case: Case; patient: Patient; facility: Facility; signal: AbortSignal; onProgress: (m: string) => void }) => Promise<Review<Task>>;

async function execute(caseId: string, task: Task, via: string, work: Work): Promise<boolean> {
  const { cases, patients, facilities } = useStore.getState();
  const c = cases[caseId];
  const patient = c && patients[c.patientId];
  const facility = c && facilities[c.facilityId];
  if (!c || !patient || !facility) return false;

  const key = runKey(caseId, task);
  controllers.get(key)?.abort();
  const controller = new AbortController();
  controllers.set(key, controller);
  const current = () => controllers.get(key) === controller;
  const set = (run: Run | undefined) => current() && useRuns.setState({ [key]: run });

  set({ status: 'running', progress: 'Reading the case', error: '' });
  try {
    const review = await work({
      case: c,
      patient,
      facility,
      signal: controller.signal,
      onProgress: (progress) => set({ status: 'running', progress, error: '' }),
    });
    if (!current()) return false;
    const { output, sources, withheld } = review;
    const now = Date.now();
    updateCase(caseId, (latest) => applyOutput(latest, task, { output, sources, withheld, revision: c.revision, at: now, via }, now));
    set(undefined);
    return true;
  } catch (error) {
    if (controller.signal.aborted) set(undefined);
    else set({ status: 'failed', progress: '', error: error instanceof Error ? error.message : String(error) });
    return false;
  } finally {
    if (current()) controllers.delete(key);
  }
}

export function runWithClaude(caseId: string, task: Task) {
  const { apiKey, settings } = useStore.getState();
  const engine = new ClaudeEngine(createClient(apiKey), pubmed, { model: settings.model, webSearch: settings.webSearch });
  const via = MODELS.find((m) => m.id === settings.model)?.label ?? settings.model;
  return execute(caseId, task, via, (input) => engine.run({ task, ...input }));
}

export const runWithPastedReply = (caseId: string, task: Task, reply: string) =>
  execute(caseId, task, 'your AI app', ({ case: c, facility, signal, onProgress }) => {
    onProgress('Looking up the cited articles in PubMed');
    return acceptHandoff(task, reply, c, facility, pubmed, signal);
  });

export function cancelRun(caseId: string, task: Task) {
  controllers.get(runKey(caseId, task))?.abort();
}

export function clearRun(caseId: string, task: Task) {
  useRuns.setState({ [runKey(caseId, task)]: undefined });
}
