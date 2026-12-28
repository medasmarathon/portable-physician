import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import type { ModelId } from '@/core/engine/claude';
import type { Case, Facility, Patient } from '@/core/types';
import { loadApiKey, saveApiKey } from '@/storage/api-key';
import { openDatabase } from '@/storage/database';
import type { Collection, Database, Doc } from '@/storage/types';

export type Settings = {
  id: 'settings';
  /** null until the physician has chosen how to connect. */
  connection: 'api' | 'handoff' | null;
  model: ModelId;
  webSearch: boolean;
  lastFacilityId: string;
  noticeAccepted: boolean;
};

const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  connection: null,
  model: 'claude-opus-5-6',
  webSearch: true,
  lastFacilityId: '',
  noticeAccepted: false,
};

type ById<T> = Record<string, T>;

type State = {
  status: 'loading' | 'ready' | 'failed';
  loadError: string;
  /** Set when a change could not be written, so the physician knows the record is not safe. */
  saveError: string;
  encrypted: boolean;
  facilities: ById<Facility>;
  patients: ById<Patient>;
  cases: ById<Case>;
  settings: Settings;
  apiKey: string;
};

export const useStore = create<State>(() => ({
  status: 'loading',
  loadError: '',
  saveError: '',
  encrypted: false,
  facilities: {},
  patients: {},
  cases: {},
  settings: DEFAULT_SETTINGS,
  apiKey: '',
}));

let database: Database | null = null;
let writes: Promise<unknown> = Promise.resolve();

const byId = <T extends Doc>(docs: T[]): ById<T> => Object.fromEntries(docs.map((d) => [d.id, d]));

export async function loadStore() {
  try {
    const db = await openDatabase();
    const [facilities, patients, cases, settings, apiKey] = await Promise.all([
      db.all<Facility>('facilities'),
      db.all<Patient>('patients'),
      db.all<Case>('cases'),
      db.all<Settings>('settings'),
      loadApiKey(),
    ]);
    database = db;
    useStore.setState({
      status: 'ready',
      loadError: '',
      encrypted: db.encrypted,
      facilities: byId(facilities),
      patients: byId(patients),
      cases: byId(cases),
      settings: { ...DEFAULT_SETTINGS, ...settings[0] },
      apiKey,
    });
  } catch (error) {
    useStore.setState({ status: 'failed', loadError: error instanceof Error ? error.message : String(error) });
  }
}

/** Writes run one after another so an older version can never land on top of a newer one. */
function persist(work: (db: Database) => Promise<void>) {
  const db = database;
  if (!db) return;
  writes = writes.then(async () => {
    try {
      await work(db);
      if (useStore.getState().saveError) useStore.setState({ saveError: '' });
    } catch (error) {
      useStore.setState({ saveError: error instanceof Error ? error.message : String(error) });
    }
  });
}

type Records = { facilities: Facility; patients: Patient; cases: Case };

export function save<K extends keyof Records>(collection: K, doc: Records[K]) {
  useStore.setState((s) => ({ [collection]: { ...s[collection], [doc.id]: doc } }) as Partial<State>);
  persist((db) => db.put(collection as Collection, doc));
}

function drop<K extends keyof Records>(collection: K, id: string) {
  useStore.setState((s) => {
    const { [id]: _removed, ...rest } = s[collection];
    return { [collection]: rest } as Partial<State>;
  });
  persist((db) => db.remove(collection as Collection, id));
}

export function updateCase(id: string, change: (c: Case) => Case) {
  const current = useStore.getState().cases[id];
  if (current) save('cases', change(current));
}

export const deleteCase = (id: string) => drop('cases', id);

/** Deleting a patient deletes their cases too. */
export function deletePatient(id: string) {
  for (const c of Object.values(useStore.getState().cases)) if (c.patientId === id) drop('cases', c.id);
  drop('patients', id);
}

export const facilityInUse = (id: string) => Object.values(useStore.getState().cases).some((c) => c.facilityId === id);
export const deleteFacility = (id: string) => drop('facilities', id);

export function changeSettings(change: Partial<Settings>) {
  const settings = { ...useStore.getState().settings, ...change };
  useStore.setState({ settings });
  persist((db) => db.put('settings', settings));
}

export async function changeApiKey(apiKey: string) {
  await saveApiKey(apiKey);
  useStore.setState({ apiKey });
}

export const newId = () => randomUUID();
/** Short ids for medicines and tests: the AI copies them back, so they must be easy to repeat exactly. */
export const newItemId = (prefix: 'm' | 't') => `${prefix}${randomUUID().slice(0, 6)}`;
