import type { SourceRegistry } from './evidence';
import { titlesMatch } from './evidence';
import { findMedicine, findTest, sameStrength } from './formulary';
import type { EvidenceRef, MedicineItem, Task, TaskOutput, TestItem } from './schemas';
import type { Facility, Source } from './types';

export type Review<T extends Task> = {
  /** Problems to send back to the AI so it can correct itself. */
  problems: string[];
  /** The output with unusable citations and unsupported items removed. */
  output: TaskOutput[T];
  withheld: string[];
  sources: Source[];
};

/**
 * Checks an AI answer against what was really retrieved and what the facility
 * really has. An item whose citations all fail is withheld, not shown.
 */
export function reviewOutput<T extends Task>(
  task: T,
  output: TaskOutput[T],
  facility: Facility,
  registry: SourceRegistry,
): Review<T> {
  const problems: string[] = [];
  const withheld: string[] = [];
  const cited = new Map<string, Source>();

  const checkEvidence = (label: string, refs: EvidenceRef[]): EvidenceRef[] =>
    refs.flatMap((e) => {
      const source = registry.get(e.ref);
      if (!source) {
        problems.push(`"${label}" cites ${e.ref}, which was not retrieved from an accepted source.`);
        return [];
      }
      if (!titlesMatch(e.title, source.title)) {
        problems.push(`"${label}" cites ${e.ref} as "${e.title}", but that source is "${source.title}".`);
        return [];
      }
      cited.set(source.ref, source);
      return [{ ...e, ref: source.ref, title: source.title }];
    });

  const keepSupported = <I extends { evidence: EvidenceRef[] }>(items: I[], labelOf: (item: I) => string): I[] =>
    items.flatMap((item) => {
      const label = labelOf(item);
      const evidence = checkEvidence(label, item.evidence);
      if (evidence.length) return [{ ...item, evidence }];
      if (!item.evidence.length) problems.push(`"${label}" has no evidence.`);
      withheld.push(label);
      return [];
    });

  if (task === 'report') {
    const report = output as TaskOutput['report'];
    const reviewed: TaskOutput['report'] = {
      ...report,
      // A diagnosis under consideration stays visible without a citation: hiding it would be less safe.
      differential: report.differential.map((d) => ({ ...d, evidence: checkEvidence(d.diagnosis, d.evidence) })),
      actions: keepSupported(report.actions, (a) => a.what),
    };
    return { problems, output: reviewed as TaskOutput[T], withheld, sources: [...cited.values()] };
  }

  const checkTest = (item: TestItem): TestItem => {
    if (!item.facilityItemId || findTest(facility, item.facilityItemId)) return item;
    problems.push(`"${item.name}" uses facilityItemId "${item.facilityItemId}", which is not in the facility test list.`);
    return { ...item, facilityItemId: '' };
  };
  const checkMedicine = (item: MedicineItem): MedicineItem => {
    if (!item.facilityItemId) return item;
    const stocked = findMedicine(facility, item.facilityItemId);
    if (!stocked) {
      problems.push(`"${item.name}" uses facilityItemId "${item.facilityItemId}", which is not in the facility medicine list.`);
      return { ...item, facilityItemId: '', strength: '' };
    }
    const strength = stocked.strengths.find((s) => sameStrength(s, item.strength));
    if (stocked.strengths.length && !strength) {
      problems.push(`"${item.name}" ${item.strength || '(no strength)'} is not stocked. Stocked: ${stocked.strengths.join(', ')}.`);
      return { ...item, facilityItemId: '' };
    }
    return { ...item, strength: strength ?? item.strength };
  };

  if (task === 'check') {
    const o = output as TaskOutput['check'];
    if (!o.items.length && o.next.action === 'check') problems.push('No questions were given although next.action is "check".');
    return { problems, output: { ...o, items: keepSupported(o.items, (i) => i.ask) } as TaskOutput[T], withheld, sources: [...cited.values()] };
  }
  if (task === 'test') {
    const o = output as TaskOutput['test'];
    const items = keepSupported(o.items, (i) => i.name).map(checkTest);
    return { problems, output: { ...o, items } as TaskOutput[T], withheld, sources: [...cited.values()] };
  }
  const o = output as TaskOutput['medicine'];
  const items = keepSupported(o.items, (i) => i.name).map(checkMedicine);
  return { problems, output: { ...o, items } as TaskOutput[T], withheld, sources: [...cited.values()] };
}
