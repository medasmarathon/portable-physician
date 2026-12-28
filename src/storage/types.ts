export type Collection = 'facilities' | 'patients' | 'cases' | 'settings';
export type Doc = { id: string };

export interface Database {
  /** False when records are stored in plain form (web, or Expo Go during development). */
  readonly encrypted: boolean;
  all<T extends Doc>(collection: Collection): Promise<T[]>;
  put(collection: Collection, doc: Doc): Promise<void>;
  remove(collection: Collection, id: string): Promise<void>;
}
