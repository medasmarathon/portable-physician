import type { ActionKind, Task, TaskOutput } from './schemas';
import type { Case, Entry, MedicineEntry, Source, Stamped, TestEntry } from './types';

/** Pure changes to a case. Anything that alters the clinical record bumps `revision`. */

type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, 'id' | 'at'> : never) : never;

export function createCase(input: { id: string; patientId: string; facilityId: string; complaint: string; now: number }): Case {
  const { now, ...rest } = input;
  return {
    ...rest,
    status: 'open',
    conclusion: '',
    activeAction: 'check',
    entries: [],
    revision: 0,
    suggestions: {},
    report: null,
    createdAt: now,
    updatedAt: now,
  };
}

const recordChanged = (c: Case, entries: Entry[], now: number): Case => ({ ...c, entries, revision: c.revision + 1, updatedAt: now });

export const addEntry = (c: Case, entry: NewEntry, id: string, now: number): Case =>
  recordChanged(c, [...c.entries, { ...entry, id, at: now } as Entry], now);

export const removeEntry = (c: Case, id: string, now: number): Case =>
  recordChanged(c, c.entries.filter((e) => e.id !== id), now);

/** Sets the part of an entry that arrives later: the answer, the result or the response. */
export function setOutcome(c: Case, id: string, text: string, now: number): Case {
  const at = text ? now : null;
  return recordChanged(
    c,
    c.entries.map((e): Entry => {
      if (e.id !== id) return e;
      if (e.kind === 'check') return { ...e, answer: text };
      if (e.kind === 'test') return { ...e, result: text, resultAt: at };
      return { ...e, response: text, responseAt: at };
    }),
    now,
  );
}

export const setAction = (c: Case, activeAction: ActionKind): Case => ({ ...c, activeAction });

export function applyOutput<T extends Task>(c: Case, task: T, stamped: Stamped<TaskOutput[T]>, now: number): Case {
  if (task === 'report') return { ...c, report: stamped as Case['report'], updatedAt: now };
  return { ...c, suggestions: { ...c.suggestions, [task]: stamped }, updatedAt: now };
}

export const pendingTests = (c: Case) => c.entries.filter((e): e is TestEntry => e.kind === 'test' && !e.result);
export const pendingResponses = (c: Case) => c.entries.filter((e): e is MedicineEntry => e.kind === 'medicine' && !e.response);

type Assessment = Stamped<Pick<TaskOutput['check'], 'differential' | 'alerts'>>;

const assessments = (c: Case): Assessment[] =>
  [c.suggestions.check, c.suggestions.test, c.suggestions.medicine, c.report].filter((s): s is NonNullable<typeof s> => !!s);

/** The newest AI differential, from whichever suggestion or report was produced last. */
export const latestDifferential = (c: Case): Assessment | null => assessments(c).sort((a, b) => b.at - a.at)[0] ?? null;

/**
 * Alerts from every answer based on the most recently assessed record. An
 * alert must not vanish because another answer about the same record left it out.
 */
export function currentAlerts(c: Case): string[] {
  const all = assessments(c);
  const revision = Math.max(...all.map((s) => s.revision));
  return [...new Set(all.filter((s) => s.revision === revision).flatMap((s) => s.output.alerts))];
}

export const entriesSince = (c: Case, stamped: { revision: number }) => c.revision - stamped.revision;

const SOURCE_NOTE: Record<Source['status'], string> = { retrieved: '', confirmed: '', unchecked: ' (page not opened by the app)' };

/** Plain text for a referral letter or the clinic's own record system. */
export function reportAsText(c: Case): string {
  const r = c.report?.output;
  if (!r) return '';
  const section = (title: string, lines: string[]) => (lines.length ? `\n${title}\n${lines.map((l) => `- ${l}`).join('\n')}\n` : '');
  return `CASE REPORT TO DATE (AI-assisted draft, needs physician review)\n\n${r.summary}\n${section('Needs action now', r.alerts)}${section(
    'What we know',
    r.known.map((k) => `${k.finding}: ${k.meaning}`),
  )}${section('What is missing', r.unknown)}${section(
    'Differential',
    r.differential.map((d) => `${d.diagnosis} (${d.likelihood}${d.cantMiss ? ", can't miss" : ''}): ${d.because}`),
  )}${section('Suggested actions', r.actions.map((a) => `${a.what}: ${a.why}`))}${section(
    'Sources',
    (c.report?.sources ?? []).map((s) => `${s.title} ${s.publisher} ${s.year}. ${s.url}${SOURCE_NOTE[s.status]}`),
  )}`.trim();
}
