import { describe, expect, it } from 'vitest';

import { allergyConflict } from '../../src/core/allergies';
import { currentAlerts } from '../../src/core/case';
import { caseText, facilityText } from '../../src/core/context';
import { isTrustedHost, normaliseRef, parsePubmedXml, PubMed, SourceRegistry, titlesMatch } from '../../src/core/evidence';
import { mergeMedicines, parseMedicineLine, parseMedicines, parseTests } from '../../src/core/formulary';
import { jsonSchemaFor } from '../../src/core/schemas';
import { reviewOutput } from '../../src/core/validate';
import { article, checkAnswer, facility, GUIDELINE_TITLE, makeCase, medicineAnswer, patient } from '../fixtures';

describe('medicine lines', () => {
  it.each([
    ['Amlodipine pill 5mg, pill 10mg', 'Amlodipine', 'pill', ['5 mg', '10 mg']],
    ['Amoxicillin capsule 250 mg, 500 mg', 'Amoxicillin', 'capsule', ['250 mg', '500 mg']],
    ['Amoxicillin caps 250, 500 mg', 'Amoxicillin', 'capsule', ['250 mg', '500 mg']],
    ['Prednisolone tab 5, 20 and 25mg', 'Prednisolone', 'tablet', ['5 mg', '20 mg', '25 mg']],
    ['Co-amoxiclav tablet 500/125 mg', 'Co-amoxiclav', 'tablet', ['500/125 mg']],
    ['- Amoxicillin suspension 250 mg/5 ml', 'Amoxicillin', 'suspension', ['250 mg/5 ml']],
    ['Salbutamol inhaler 100 mcg/dose', 'Salbutamol', 'inhaler', ['100 mcg/dose']],
    ['Paracetamol 1,000 mg tablet', 'Paracetamol', 'tablet', ['1,000 mg']],
    ['Bisoprolol 2,5 mg', 'Bisoprolol', '', ['2,5 mg']],
    ['Bisoprolol 1.25mg; 2.5mg', 'Bisoprolol', '', ['1.25 mg', '2.5 mg']],
    ['Sodium chloride 0.9% infusion', 'Sodium chloride', 'infusion', ['0.9%']],
    ['Insulin glargine 100 units/ml injection', 'Insulin glargine', 'injection', ['100 units/ml']],
    ['Vitamin B12 injection 1 mg', 'Vitamin B12', 'injection', ['1 mg']],
    ['Oral rehydration salts sachet', 'Oral rehydration salts', 'sachet', []],
    ['Magnesium sulfate 50% injection', 'Magnesium sulfate', 'injection', ['50%']],
  ])('%s', (line, name, form, strengths) => {
    expect(parseMedicineLine(line)).toEqual({ name, form, strengths });
  });

  it('skips blank lines and merges strengths', () => {
    let n = 0;
    const id = () => `x${++n}`;
    const first = mergeMedicines([], parseMedicines('Metformin tablet 500mg\n\n'), id);
    const merged = mergeMedicines(first, parseMedicines('metformin tablets 500 mg, 850 mg'), id);
    expect(merged).toEqual([{ id: 'x1', name: 'Metformin', form: 'tablet', strengths: ['500 mg', '850 mg'] }]);
  });

  it('sorts tests by type', () => {
    expect(parseTests('CBC\nChest X-ray\nECG; Lumbar puncture\nAbdominal ultrasound\nCulture and sensitivity').map((t) => t.category)).toEqual([
      'lab', 'imaging', 'procedure', 'procedure', 'imaging', 'lab',
    ]);
  });
});

describe('allergies', () => {
  it('finds class conflicts and ignores negatives', () => {
    expect(allergyConflict('Penicillin (rash)', 'Amoxicillin')).toBeTruthy();
    expect(allergyConflict('penicillin', 'Ceftriaxone')).toMatch(/cross-reaction/);
    expect(allergyConflict('sulfa drugs', 'Co-trimoxazole')).toBeTruthy();
    expect(allergyConflict('sulfa drugs', 'Ferrous sulfate')).toBeNull();
    expect(allergyConflict('None', 'Amoxicillin')).toBeNull();
    expect(allergyConflict('Penicillin', 'Doxycycline')).toBeNull();
    expect(allergyConflict('peanuts, metronidazole', 'Metronidazole')).toBe('metronidazole');
  });
});

describe('evidence', () => {
  it('reads articles and drops retracted ones', () => {
    const xml = `<PubmedArticleSet>${article('31573350', GUIDELINE_TITLE, ['Journal Article', 'Practice Guideline'], 'P &lt; 0.05 <b>bold</b>')}${article('111111', 'Bad paper', ['Retracted Publication'])}</PubmedArticleSet>`;
    const [source, ...rest] = parsePubmedXml(xml);
    expect(rest).toHaveLength(0);
    expect(source).toMatchObject({ ref: 'PMID:31573350', kind: 'guideline', year: '2019', abstract: 'RESULTS: P < 0.05 bold' });
  });

  it('prefers recent work and falls back to older work', async () => {
    const terms: string[] = [];
    const pubmed = new PubMed(async (url, init) => {
      expect(url).not.toContain('?'); // Search terms must stay out of the address, which phones cache unencrypted.
      const term = new URLSearchParams(String(init?.body)).get('term');
      if (term) terms.push(term);
      const recent = term?.includes('3000[dp]');
      if (url.includes('esearch')) return new Response(JSON.stringify({ esearchresult: { idlist: recent ? [] : ['31573350'] } }));
      return new Response(article('31573350', GUIDELINE_TITLE, ['Practice Guideline']));
    }, 0);
    expect(await pubmed.search('rare disease', 'any')).toHaveLength(1);
    expect(terms).toEqual([expect.stringContaining('3000[dp]'), 'rare disease']);
  });

  it('retries, then says PubMed is unreachable', async () => {
    let calls = 0;
    const pubmed = new PubMed(async () => (calls++, new Response('', { status: 500 })), 0);
    await expect(pubmed.search('x', 'any')).rejects.toThrow('PubMed is not reachable (500)');
    expect(calls).toBe(3);
  });

  it('normalises references', () => {
    for (const ref of ['31573350', 'pmid 31573350', 'PMID: 31573350', 'https://pubmed.ncbi.nlm.nih.gov/31573350/?x=1']) {
      expect(normaliseRef(ref)).toBe('PMID:31573350');
    }
    expect(normaliseRef('https://www.nice.org.uk/guidance/ng138/#top')).toBe('https://nice.org.uk/guidance/ng138');
  });

  it('recognises trusted sites only by real host', () => {
    expect(isTrustedHost('https://www.cdc.gov/flu')).toBe(true);
    expect(isTrustedHost('https://www.health.gov.au/x')).toBe(true);
    expect(isTrustedHost('https://nice.org.uk.evil.com/x')).toBe(false);
    expect(isTrustedHost('https://notwho.int.example.com')).toBe(false);
    expect(isTrustedHost('https://randomblog.com/cdc.gov')).toBe(false);
  });

  it('spots a real article number on the wrong title', () => {
    expect(titlesMatch('Community-acquired Pneumonia guideline: diagnosis and treatment of adults', GUIDELINE_TITLE)).toBe(true);
    expect(titlesMatch('Statins for primary prevention of cardiovascular disease', GUIDELINE_TITLE)).toBe(false);
  });
});

describe('what is sent to the AI', () => {
  it('leaves out names and marks pending results', () => {
    const c = makeCase({
      complaint: 'Jane  Example has had a cough for 3 days',
      entries: [{ id: 'e1', at: 60_000, kind: 'test', name: 'Chest X-ray', category: 'imaging', result: '', resultAt: null }],
    });
    const text = caseText(c, patient, { includeScreen: true, knownSources: [] }) + facilityText(facility);
    expect(text).not.toMatch(/Jane|Example|Hillside|1980/);
    expect(text).toContain('[patient] has had a cough');
    expect(text).toContain('RESULT PENDING');
    expect(text).toContain('m1 | Amoxicillin capsule 250 mg, 500 mg');
  });
});

describe('review of answers', () => {
  const registry = () =>
    new SourceRegistry(parsePubmedXml(article('31573350', GUIDELINE_TITLE, ['Practice Guideline'])));

  it('accepts a supported answer', () => {
    const review = reviewOutput('medicine', medicineAnswer, facility, registry());
    expect(review.problems).toEqual([]);
    expect(review.sources).toHaveLength(1);
  });

  it('withholds items whose sources were never retrieved', () => {
    const review = reviewOutput('check', checkAnswer, facility, new SourceRegistry());
    expect(review.output.items).toHaveLength(0);
    expect(review.withheld).toEqual(['Respiratory rate', 'Crackles on auscultation?']);
  });

  it('does not present an unstocked strength as in stock', () => {
    const answer = { ...medicineAnswer, items: [{ ...medicineAnswer.items[0]!, strength: '200 mg' }] };
    const review = reviewOutput('medicine', answer, facility, registry());
    expect(review.problems.join()).toContain('Stocked: 100 mg');
    expect(review.output.items[0]!.facilityItemId).toBe('');
  });
});

describe('alerts', () => {
  it('keeps an alert when a later answer about the same record omits it, and drops it once reassessed', () => {
    const stamp = (alerts: string[], revision: number, at: number) => ({
      output: { ...checkAnswer, alerts }, sources: [], withheld: [], revision, at, via: 'x',
    });
    const c = makeCase({ revision: 2, suggestions: { check: stamp(['SpO2 is 86%'], 2, 1), test: { ...stamp([], 2, 2), output: { ...checkAnswer, items: [] } } } });
    expect(currentAlerts(c)).toEqual(['SpO2 is 86%']);
    expect(currentAlerts({ ...c, suggestions: { ...c.suggestions, check: stamp([], 3, 3) } })).toEqual([]);
    expect(currentAlerts(makeCase())).toEqual([]);
  });
});

describe('strict schemas', () => {
  it('uses only supported keywords', () => {
    for (const task of ['check', 'test', 'medicine', 'report'] as const) {
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk);
        if (typeof node !== 'object' || node === null) return;
        const n = node as Record<string, unknown>;
        if (n.type === 'object') {
          expect(n.additionalProperties).toBe(false);
          expect([...(n.required as string[])].sort()).toEqual(Object.keys(n.properties as object).sort());
          Object.values(n.properties as object).forEach(walk);
          return;
        }
        const allowed = ['type', 'items', 'enum', 'description'];
        expect(Object.keys(n).filter((k) => !allowed.includes(k))).toEqual([]);
        walk(n.items);
      };
      walk(jsonSchemaFor(task));
    }
  });
});
