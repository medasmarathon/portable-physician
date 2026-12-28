import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import type { Collection, Database, Doc } from './types';

const SECRET_NAME = 'record-database';

const randomHex = async (bytes: number) =>
  Array.from(await Crypto.getRandomBytesAsync(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The database's key together with its file name. A phone-to-phone transfer
 * copies the file but never the key, so a device without a key must start a
 * new file: opening the copied one would fail on every launch.
 */
async function databaseSecret(): Promise<{ file: string; key: string }> {
  const saved = await SecureStore.getItemAsync(SECRET_NAME);
  if (saved) return JSON.parse(saved) as { file: string; key: string };
  const secret = { file: `records-${await randomHex(4)}.db`, key: await randomHex(32) };
  await SecureStore.setItemAsync(SECRET_NAME, JSON.stringify(secret), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return secret;
}

/** Patient records, encrypted with SQLCipher. The key lives in the device keychain / keystore. */
export async function openDatabase(): Promise<Database> {
  const { file, key } = await databaseSecret();
  const db = await SQLite.openDatabaseAsync(file);
  const cipher = await db.getFirstAsync('PRAGMA cipher_version');
  if (cipher) {
    await db.execAsync(`PRAGMA key = "x'${key}'"`);
  } else if (!__DEV__) {
    throw new Error('This build cannot encrypt patient records.');
  }
  await db.execAsync(
    'PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS docs (collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (collection, id));',
  );

  return {
    encrypted: cipher !== null,
    async all<T extends Doc>(collection: Collection) {
      const rows = await db.getAllAsync<{ json: string }>('SELECT json FROM docs WHERE collection = ?', collection);
      return rows.map((r) => JSON.parse(r.json) as T);
    },
    async put(collection, doc) {
      await db.runAsync('INSERT OR REPLACE INTO docs (collection, id, json) VALUES (?, ?, ?)', collection, doc.id, JSON.stringify(doc));
    },
    async remove(collection, id) {
      await db.runAsync('DELETE FROM docs WHERE collection = ? AND id = ?', collection, id);
    },
  };
}
