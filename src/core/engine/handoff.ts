import { caseText, facilityText, knownSources } from '../context';
import { isTrustedHost, normaliseRef, SourceRegistry, webSource, type PubMed } from '../evidence';
import { handoffPrompt } from '../prompts';
import { outputSchemas, type EvidenceRef, type Task, type TaskOutput } from '../schemas';
import type { Case, Facility, Patient } from '../types';
import { reviewOutput, type Review } from '../validate';
import { EngineError } from './claude';

/**
 * Handoff lets a physician use the AI app they already subscribe to: the app
 * writes the prompt, the physician pastes the reply back, and the citations
 * are looked up here before anything is shown.
 */
export function buildHandoff(task: Task, c: Case, patient: Patient, facility: Facility): string {
  return handoffPrompt(
    task,
    facilityText(facility),
    caseText(c, patient, { includeScreen: task === 'report', knownSources: knownSources(c) }),
  );
}

export async function acceptHandoff<T extends Task>(
  task: T,
  reply: string,
  c: Case,
  facility: Facility,
  pubmed: PubMed,
  signal: AbortSignal,
): Promise<Review<T>> {
  const parsed = outputSchemas[task].safeParse(extractJson(reply));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new EngineError(
      `The reply is not in the expected format${issue ? ` (${issue.path.join('.') || 'answer'}: ${issue.message})` : ''}. Make sure you copied all of it, and that it answers the current action.`,
    );
  }
  const output = parsed.data as TaskOutput[T];
  const registry = new SourceRegistry(knownSources(c));
  const refs = [...new Set(citations(task, output).map((e) => normaliseRef(e.ref)))].filter((ref) => !registry.get(ref));

  const pmids = refs.flatMap((r) => r.match(/^PMID:(\d+)$/)?.[1] ?? []);
  if (pmids.length) {
    (await pubmed.fetchByIds(pmids, signal)).forEach((s) => registry.add({ ...s, status: 'confirmed' }));
  }
  const all = citations(task, output);
  for (const ref of refs) {
    if (!isTrustedHost(ref)) continue;
    const title = all.find((e) => normaliseRef(e.ref) === ref)?.title ?? '';
    registry.add({ ...webSource(ref, title), status: 'unchecked' });
  }
  return reviewOutput(task, output, facility, registry);
}

function citations(task: Task, output: TaskOutput[Task]): EvidenceRef[] {
  if (task === 'report') {
    const report = output as TaskOutput['report'];
    return [...report.differential, ...report.actions].flatMap((x) => x.evidence);
  }
  return (output as TaskOutput['check' | 'test' | 'medicine']).items.flatMap((i: { evidence: EvidenceRef[] }) => i.evidence);
}

export function extractJson(reply: string): unknown {
  const fenced = [...reply.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1]!);
  const braces = reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1);
  for (const candidate of [...fenced.reverse(), braces]) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Chat apps often turn straight quotes into curly ones when copying.
      try {
        return JSON.parse(candidate.replace(/[“”]/g, '"'));
      } catch {
        continue;
      }
    }
  }
  throw new EngineError('No answer was found in the pasted text. Copy the whole reply from your AI app, including the code block.');
}
