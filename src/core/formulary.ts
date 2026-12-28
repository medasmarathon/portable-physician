import type { Facility, FacilityTest, Medicine } from './types';

const FORMS = [
  'tablets?', 'tabs?', 'pills?', 'capsules?', 'caps?', 'syrup', 'suspension', 'solution', 'injection', 'inj',
  'vials?', 'ampoules?', 'amps?', 'cream', 'ointment', 'gel', 'lotion', 'inhalers?', 'nebules?', 'nebuli[sz]er',
  'drops', 'suppositor(?:y|ies)', 'pessar(?:y|ies)', 'patch(?:es)?', 'sachets?', 'powder', 'spray', 'iv fluid', 'infusion',
];
const FORM_RE = new RegExp(`(?<![\\w-])(?:${FORMS.join('|')})(?![\\w-])\\.?`, 'gi');
const CANONICAL_FORM: Record<string, string> = {
  tab: 'tablet', tabs: 'tablet', tablets: 'tablet', pills: 'pill', cap: 'capsule', caps: 'capsule', capsules: 'capsule',
  inj: 'injection', vials: 'vial', amp: 'ampoule', amps: 'ampoule', ampoules: 'ampoule', inhalers: 'inhaler',
  sachets: 'sachet', patches: 'patch', suppositories: 'suppository', pessaries: 'pessary', nebules: 'nebule',
};

const UNIT = '(?:mg|mcg|µg|μg|ug|ng|g|kg|ml|l|iu|units?|u|%|mmol|meq)';
const NUMBER = '\\d+(?:[.,]\\d+)*';
// "5 mg", "500/125 mg", "250 mg/5 ml", "100 mcg/dose", "500 mg + 125 mg", "1 g/10 ml"
const STRENGTH_RE = new RegExp(
  `${NUMBER}(?:\\s?/\\s?${NUMBER})*\\s?${UNIT}(?![a-z])` +
    `(?:\\s?[/+]\\s?(?:${NUMBER}\\s?${UNIT}(?![a-z])|(?:ml|l|dose|puff|actuation|spray|drop|tab(?:let)?|h|hr|hour)(?![a-z])))*`,
  'gi',
);
// "5, 10 mg": numbers separated by comma AND space share the unit that follows.
// "2,5 mg" (no space) is left exactly as typed; it may be a decimal comma.
const SHARED_UNIT_RE = new RegExp(`(${NUMBER})\\s*(?:,\\s+|;\\s*|\\s+(?:and|or)\\s+)(?=${NUMBER}(?:\\s*(?:,\\s+|;\\s*|\\s+(?:and|or)\\s+)${NUMBER})*\\s?(${UNIT})(?![a-z]))`, 'gi');

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

export type ParsedMedicine = Omit<Medicine, 'id'>;

/** Parses one typed line, e.g. "Amlodipine pill 5mg, pill 10mg". */
export function parseMedicineLine(line: string): ParsedMedicine | null {
  let text = tidy(line.replace(/^[\s\-*•·]+/, ''));
  if (!text) return null;
  text = text.replace(SHARED_UNIT_RE, (_m, n: string, unit: string) => `${n} ${unit}, `);

  const strengths: string[] = [];
  let rest = text.replace(STRENGTH_RE, (match) => {
    const strength = tidy(match).replace(/^([\d.,/ ]*\d)\s?(?=[a-zµμ%])/i, '$1 ').replace(/ %/, '%');
    if (!strengths.includes(strength)) strengths.push(strength);
    return ' ';
  });

  let form = '';
  rest = rest.replace(FORM_RE, (match) => {
    const found = match.toLowerCase().replace(/\.$/, '');
    if (!form) form = CANONICAL_FORM[found] ?? found;
    return ' ';
  });

  const name = tidy(rest.replace(/[,;:|()[\]]+/g, ' ')).replace(/^[-–\s]+|[-–\s]+$/g, '');
  return name ? { name, form, strengths } : null;
}

const IMAGING_RE = /x-?ray|radiograph|ultraso|\bus\b|\bct\b|\bmri\b|echo|doppler|scan|mammogra|fluorosc/i;
const PROCEDURE_RE =
  /\becg\b|\bekg\b|electrocardio|spirometr|puncture|biops|endoscop|colonoscop|paracentesis|thoracentesis|aspirat|drain|sutur|incision|nebuli|catheter|intubat|splint|procedure|peak flow|audiometr|colposcop/i;

export type ParsedTest = Omit<FacilityTest, 'id'>;

export function parseTestLine(line: string): ParsedTest | null {
  const name = tidy(line.replace(/^[\s\-*•·]+/, ''));
  if (!name) return null;
  const category = PROCEDURE_RE.test(name) ? 'procedure' : IMAGING_RE.test(name) ? 'imaging' : 'lab';
  return { name, category };
}

/** One item per line. Tests may also be separated by semicolons. */
export const parseMedicines = (text: string) =>
  text.split(/\r?\n/).map(parseMedicineLine).filter((m): m is ParsedMedicine => m !== null);
export const parseTests = (text: string) =>
  text.split(/\r?\n|;/).map(parseTestLine).filter((t): t is ParsedTest => t !== null);

export const medicineLine = (m: ParsedMedicine) => tidy(`${m.name} ${m.form} ${m.strengths.join(', ')}`);

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Adds parsed medicines, merging strengths into an existing item with the same name and form. */
export function mergeMedicines(existing: Medicine[], added: ParsedMedicine[], newId: () => string): Medicine[] {
  const result = existing.map((m) => ({ ...m, strengths: [...m.strengths] }));
  for (const item of added) {
    const match = result.find((m) => key(m.name) === key(item.name) && m.form === item.form);
    if (!match) {
      result.push({ ...item, id: newId() });
      continue;
    }
    for (const s of item.strengths) {
      if (!match.strengths.some((x) => sameStrength(x, s))) match.strengths.push(s);
    }
  }
  return result;
}

export function mergeTests(existing: FacilityTest[], added: ParsedTest[], newId: () => string): FacilityTest[] {
  const result = [...existing];
  for (const item of added) {
    if (!result.some((t) => key(t.name) === key(item.name))) result.push({ ...item, id: newId() });
  }
  return result;
}

export const sameStrength = (a: string, b: string) => {
  const norm = (s: string) => s.toLowerCase().replace(/\s/g, '').replace(/[µμu]g/g, 'mcg');
  return norm(a) === norm(b);
};

export const findMedicine = (facility: Facility, id: string) => facility.medicines.find((m) => m.id === id);
export const findTest = (facility: Facility, id: string) => facility.tests.find((t) => t.id === id);
