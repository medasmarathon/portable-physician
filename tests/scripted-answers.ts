import type { CaseReport, TestSuggestion } from '../src/core/schemas';
import { checkAnswer, GUIDELINE_TITLE, medicineAnswer } from './fixtures';

const evidence = [{ ref: 'PMID:31573350', title: GUIDELINE_TITLE, supports: 'Recommends chest radiography when pneumonia is suspected.' }];

export type Body = { system: { text: string }[]; messages: { role: string; content: unknown }[]; tools: { name: string }[] };
const idOf = (text: string, name: string) => text.match(new RegExp(`(\\w+) \\| ${name}`))?.[1] ?? '';

/** What the fake Claude submits at each step of the routine. */
export function answerFor(tool: string, body: Body): unknown {
  const facility = body.system[1]!.text;
  if (tool === 'submit_check') {
    const answered = String(body.messages[0]!.content).includes('Left base');
    return answered
      ? { ...checkAnswer, items: [], next: { action: 'test', reason: 'Focal crackles with fever: a chest X-ray now tells more than further questions.' } }
      : checkAnswer;
  }
  if (tool === 'submit_test') {
    return {
      alerts: ['Oxygen saturation is not recorded. Measure it now.'],
      differential: checkAnswer.differential,
      next: { action: 'medicine', reason: 'Treat once consolidation is confirmed.' },
      items: [
        {
          name: 'Chest X-ray', facilityItemId: idOf(facility, 'Chest X-ray'), category: 'imaging', priority: 'now', why: 'Confirms or excludes consolidation.',
          separates: ['Community-acquired pneumonia', 'Acute bronchitis'], ifPositive: 'Consolidation confirms pneumonia.', ifNegative: 'Bronchitis becomes more likely.', evidence,
        },
      ],
    } satisfies TestSuggestion;
  }
  if (tool === 'submit_medicine') {
    return { ...medicineAnswer, items: [{ ...medicineAnswer.items[0]!, facilityItemId: idOf(facility, 'Doxycycline') }] };
  }
  return {
    summary: 'Adult with 3 days of fever and cough and left basal crackles.',
    alerts: [],
    known: [{ finding: 'Crackles at the left base', meaning: 'Points to consolidation.' }],
    unknown: ['Oxygen saturation'],
    differential: checkAnswer.differential.map((d) => ({ ...d, supports: ['Fever'], against: [], wouldConfirm: 'Chest X-ray', evidence })),
    onScreen: [{ item: 'Chest X-ray', separates: ['Community-acquired pneumonia', 'Acute bronchitis'], meaning: 'A clear film makes pneumonia unlikely.' }],
    actions: [{ action: 'test', what: 'Chest X-ray', why: 'Settles the main question.', separates: ['Community-acquired pneumonia'], evidence }],
  } satisfies CaseReport;
}
