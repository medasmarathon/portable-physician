import { router } from 'expo-router';

import { pendingResponses, pendingTests, setAction } from '@/core/case';
import type { ActionKind, Task } from '@/core/schemas';
import { runWithClaude } from '@/state/runs';
import { updateCase, useStore } from '@/state/store';

export function useCase(id: string) {
  const c = useStore((s) => s.cases[id]);
  const patient = useStore((s) => (c ? s.patients[c.patientId] : undefined));
  const facility = useStore((s) => (c ? s.facilities[c.facilityId] : undefined));
  return c && patient && facility ? { c, patient, facility } : null;
}

export type Connection = 'claude' | 'handoff' | 'none';

export const useConnection = (): Connection =>
  useStore((s) => (s.settings.connection === 'handoff' ? 'handoff' : s.settings.connection === 'api' && s.apiKey ? 'claude' : 'none'));

const connectionNow = (): Connection => {
  const { settings, apiKey } = useStore.getState();
  return settings.connection === 'handoff' ? 'handoff' : settings.connection === 'api' && apiKey ? 'claude' : 'none';
};

/** Asks for the next suggestion in whichever way the physician has connected. */
export function askAi(caseId: string, task: Task) {
  const connection = connectionNow();
  if (connection === 'claude') void runWithClaude(caseId, task);
  else if (connection === 'handoff') router.push({ pathname: '/case/[id]/handoff', params: { id: caseId, task } });
  else router.push('/settings');
}

/** Moves to another action and, when the app can ask Claude itself, fetches its suggestions if they are missing or out of date. */
export function goToAction(caseId: string, action: ActionKind, fetchSuggestions: boolean) {
  updateCase(caseId, (c) => setAction(c, action));
  const c = useStore.getState().cases[caseId];
  if (!c || !fetchSuggestions || connectionNow() !== 'claude') return;
  const suggestion = c.suggestions[action];
  if (!suggestion || suggestion.revision !== c.revision) void runWithClaude(caseId, action);
}

export const waitingCount = (c: Parameters<typeof pendingTests>[0], action: ActionKind) =>
  action === 'test' ? pendingTests(c).length : action === 'medicine' ? pendingResponses(c).length : 0;
