import { medicineLine } from './formulary';
import type { ActionKind } from './schemas';
import type { Case, Entry, Facility, Patient, Source } from './types';

/**
 * Text sent to the AI. The patient's name, the facility's name and all record
 * ids stay on the device; exact birth year is reduced to an age.
 */

const list = (lines: string[], empty: string) => (lines.length ? lines.map((l) => `- ${l}`).join('\n') : empty);
const orUnknown = (value: string) => value.trim() || 'not recorded';

export function patientAge(patient: Patient, now = new Date()): number | null {
  return patient.birthYear === null ? null : Math.max(0, now.getFullYear() - patient.birthYear);
}

/** Enough to tell two patients with similar names apart. */
export const patientFacts = (p: Patient): string =>
  [patientAge(p) === null ? '' : `${patientAge(p)} y`, p.sex, p.conditions].filter(Boolean).join(' · ');

/** Changes only when the facility list is edited, so it can be cached between requests. */
export function facilityText(facility: Facility): string {
  return `<facility>
Medicines in stock (id | medicine):
${list(facility.medicines.map((m) => `${m.id} | ${medicineLine(m)}`), 'None entered. Treat every medicine as not stocked.')}

Tests and procedures available (id | name | type):
${list(facility.tests.map((t) => `${t.id} | ${t.name} | ${t.category}`), 'None entered. Treat every test as not available.')}
</facility>`;
}

export function entryText(entry: Entry): string {
  switch (entry.kind) {
    case 'check':
      return entry.question ? `${entry.question} → ${entry.answer}` : entry.answer;
    case 'test':
      return `${entry.name} → ${entry.result || 'RESULT PENDING'}`;
    case 'medicine': {
      const order = [entry.name, entry.strength, entry.dose, entry.route, entry.frequency, entry.duration].filter(Boolean).join(', ');
      return `${order} → ${entry.response || 'response not recorded yet'}`;
    }
  }
}

const ACTION_LABEL: Record<ActionKind, string> = {
  check: 'Patient check',
  test: 'Test or procedure',
  medicine: 'Medicine given',
};

function onScreenText(c: Case): string {
  const suggestion = c.suggestions[c.activeAction];
  if (!suggestion?.output.items.length) return 'Nothing. Fill onScreen with an empty list and concentrate on suggested actions.';
  const items = suggestion.output.items.map((i) => ('ask' in i ? i.ask : i.name));
  return `Current action: ${ACTION_LABEL[c.activeAction]}\n${list(items, '')}`;
}

export function caseText(c: Case, patient: Patient, opts: { includeScreen: boolean; knownSources: Source[] }): string {
  const age = patientAge(patient);
  const start = c.createdAt;
  const elapsed = (at: number) => {
    const minutes = Math.max(0, Math.round((at - start) / 60000));
    if (minutes < 60) return `+${minutes} min`;
    return minutes < 48 * 60 ? `+${Math.round(minutes / 60)} h` : `+${Math.round(minutes / 1440)} days`;
  };

  const text = `<patient>
Age: ${age === null ? 'not recorded' : age === 0 ? 'under 1 year' : `${age} years`}
Sex: ${orUnknown(patient.sex)}
Weight: ${patient.weightKg.trim() ? `${patient.weightKg.trim()} kg` : 'not recorded'}
Pregnancy / breastfeeding: ${orUnknown(patient.pregnancy)}
Allergies: ${orUnknown(patient.allergies)}
Conditions: ${orUnknown(patient.conditions)}
Current medicines: ${orUnknown(patient.currentMedicines)}
</patient>

<case_record>
Presenting complaint: ${c.complaint}
${list(c.entries.map((e) => `[${elapsed(e.at)}] ${ACTION_LABEL[e.kind]}: ${entryText(e)}`), 'Nothing else recorded yet.')}
</case_record>${opts.includeScreen ? `\n\n<on_screen>\n${onScreenText(c)}\n</on_screen>` : ''}${
    opts.knownSources.length
      ? `\n\n<sources_already_retrieved>\nThese were retrieved earlier in this case and may be cited again without searching.\n${opts.knownSources
          .map((s) => `${s.ref} | ${s.title} | ${s.publisher} ${s.year} | ${s.kind}\n${s.abstract.slice(0, 700)}`)
          .join('\n\n')}\n</sources_already_retrieved>`
      : ''
  }`;

  return removeName(text, patient.name);
}

/** Free text sometimes repeats the patient's full name; it is replaced before anything leaves the device. */
export function removeName(text: string, name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 3) return text;
  const pattern = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'giu'), '[patient]');
}

/** Sources worth offering again: those cited by the case's current suggestions and report. */
export function knownSources(c: Case): Source[] {
  const all = [c.suggestions.check, c.suggestions.test, c.suggestions.medicine, c.report].flatMap((s) => s?.sources ?? []);
  const unique = new Map(all.filter((s) => s.status !== 'unchecked').map((s) => [s.ref, s]));
  return [...unique.values()].slice(0, 15);
}
