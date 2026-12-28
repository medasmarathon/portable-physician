import type {
  ActionKind,
  CaseReport,
  CheckSuggestion,
  MedicineSuggestion,
  TestSuggestion,
} from './schemas';

export type Medicine = {
  id: string;
  name: string;
  form: string;
  /** As typed by the physician, e.g. ["5 mg", "10 mg"]. Never reinterpreted. */
  strengths: string[];
};

export type FacilityTest = {
  id: string;
  name: string;
  category: 'lab' | 'imaging' | 'procedure';
};

export type Facility = {
  id: string;
  name: string;
  kind: string;
  medicines: Medicine[];
  tests: FacilityTest[];
  updatedAt: number;
};

export type Patient = {
  id: string;
  /** Stays on the device; never sent to the AI. */
  name: string;
  birthYear: number | null;
  sex: 'female' | 'male' | 'other' | '';
  weightKg: string;
  pregnancy: string;
  allergies: string;
  conditions: string;
  currentMedicines: string;
  updatedAt: number;
};

type EntryBase = { id: string; at: number };

export type FindingEntry = EntryBase & { kind: 'check'; question: string; answer: string };
export type TestEntry = EntryBase & {
  kind: 'test';
  name: string;
  category: FacilityTest['category'];
  /** Empty until the result comes back. */
  result: string;
  resultAt: number | null;
};
export type MedicineEntry = EntryBase & {
  kind: 'medicine';
  name: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  duration: string;
  /** How the patient responded. Empty until recorded. */
  response: string;
  responseAt: number | null;
};
export type Entry = FindingEntry | TestEntry | MedicineEntry;

export type SourceKind = 'guideline' | 'review' | 'trial' | 'article' | 'web';

export type Source = {
  ref: string;
  title: string;
  url: string;
  /** Journal, or the website for web sources. */
  publisher: string;
  year: string;
  kind: SourceKind;
  abstract: string;
  /**
   * retrieved: the AI read it during this request, through this app.
   * confirmed: cited by an outside AI; the app looked the article up in PubMed.
   * unchecked: cited by an outside AI; only the website is recognised.
   */
  status: 'retrieved' | 'confirmed' | 'unchecked';
};

export type Stamped<T> = {
  output: T;
  sources: Source[];
  /** Names of items removed because no usable source backed them. */
  withheld: string[];
  /** Case revision the output was based on; older than the case means stale. */
  revision: number;
  at: number;
  via: string;
};

export type Suggestions = {
  check?: Stamped<CheckSuggestion>;
  test?: Stamped<TestSuggestion>;
  medicine?: Stamped<MedicineSuggestion>;
};

export type Case = {
  id: string;
  patientId: string;
  facilityId: string;
  complaint: string;
  status: 'open' | 'closed';
  conclusion: string;
  activeAction: ActionKind;
  entries: Entry[];
  /** Increments whenever the clinical record changes. */
  revision: number;
  suggestions: Suggestions;
  report: Stamped<CaseReport> | null;
  createdAt: number;
  updatedAt: number;
};
