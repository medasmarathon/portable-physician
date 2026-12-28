import type { CheckSuggestion, MedicineSuggestion } from '../src/core/schemas';
import type { Case, Facility, Patient } from '../src/core/types';

export const GUIDELINE_TITLE =
  'Diagnosis and Treatment of Adults with Community-acquired Pneumonia. An Official Clinical Practice Guideline of the American Thoracic Society and Infectious Diseases Society of America.';

export const article = (pmid: string, title: string, types: string[], abstract = 'Abstract text.') =>
  `<PubmedArticle><MedlineCitation><PMID Version="1">${pmid}</PMID><Article><Journal><JournalIssue><PubDate><Year>2019</Year></PubDate></JournalIssue><Title>Journal</Title><ISOAbbreviation>Am J Respir Crit Care Med</ISOAbbreviation></Journal><ArticleTitle>${title}</ArticleTitle><Abstract><AbstractText Label="RESULTS">${abstract}</AbstractText></Abstract><PublicationTypeList>${types.map((t) => `<PublicationType UI="D1">${t}</PublicationType>`).join('')}</PublicationTypeList></Article></MedlineCitation></PubmedArticle>`;

export const facility: Facility = {
  id: 'f1',
  name: 'Hillside Clinic',
  kind: 'Clinic',
  medicines: [
    { id: 'm1', name: 'Amoxicillin', form: 'capsule', strengths: ['250 mg', '500 mg'] },
    { id: 'm2', name: 'Doxycycline', form: 'tablet', strengths: ['100 mg'] },
  ],
  tests: [{ id: 't1', name: 'Full blood count', category: 'lab' }],
  updatedAt: 0,
};

export const patient: Patient = {
  id: 'p1', name: 'Jane Example', birthYear: 1980, sex: 'female', weightKg: '62', pregnancy: '', allergies: 'Penicillin (rash)',
  conditions: '', currentMedicines: '', updatedAt: 0,
};

export const makeCase = (over: Partial<Case> = {}): Case => ({
  id: 'c1', patientId: 'p1', facilityId: 'f1', complaint: 'Cough and fever for 3 days', status: 'open', conclusion: '',
  activeAction: 'check', entries: [], revision: 0, suggestions: {}, report: null, createdAt: 0, updatedAt: 0, ...over,
});

const ev = { ref: 'PMID:31573350', title: GUIDELINE_TITLE, supports: 'Recommends assessing severity before choosing treatment.' };

export const checkAnswer: CheckSuggestion = {
  alerts: [],
  differential: [
    { diagnosis: 'Community-acquired pneumonia', likelihood: 'leading', cantMiss: true, because: 'Fever and cough for 3 days.' },
    { diagnosis: 'Acute bronchitis', likelihood: 'possible', cantMiss: false, because: 'Cough without localising signs so far.' },
  ],
  next: { action: 'check', reason: 'Vital signs are still missing.' },
  items: [
    {
      ask: 'Respiratory rate', kind: 'vital', options: [], why: 'Raised rate makes pneumonia more likely and marks severity.',
      separates: ['Community-acquired pneumonia', 'Acute bronchitis'], evidence: [ev],
    },
    {
      ask: 'Crackles on auscultation?', kind: 'exam', options: ['None', 'Left base', 'Right base', 'Both sides'], why: 'Focal signs point to consolidation.',
      separates: ['Community-acquired pneumonia', 'Acute bronchitis'], evidence: [ev],
    },
  ],
};

export const medicineAnswer: MedicineSuggestion = {
  alerts: [],
  differential: checkAnswer.differential,
  next: { action: 'close', reason: 'Review in 48 hours.' },
  items: [
    {
      name: 'Doxycycline', facilityItemId: 'm2', strength: '100 mg', dose: '100 mg (1 tablet)', route: 'oral', frequency: 'twice daily', duration: '5 days',
      treats: 'Community-acquired pneumonia', why: 'Outpatient option when penicillin is unsuitable.', cautions: ['Confirm she is not pregnant'],
      monitor: 'Reassess at 48 hours.', evidence: [ev],
    },
  ],
};
