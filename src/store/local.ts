import type { UserRecord } from '../types';
import type { Records, Store, User } from './types';

const KEY = 'yomitai:records';

/** Firebase の設定が無いときに使う、この端末だけの保存先。 */
export function createLocalStore(): Store {
  let records: Records = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  const listeners = new Set<(r: Records) => void>();
  const user: User = { name: 'この端末', email: '' };

  return {
    mode: 'local',
    onUser(cb) {
      cb(user);
      return () => {};
    },
    onRecords(cb) {
      listeners.add(cb);
      cb(records);
      return () => listeners.delete(cb);
    },
    async save(id, patch) {
      const next: UserRecord = { ...records[id], ...patch, updatedAt: Date.now() };
      for (const k of Object.keys(next) as (keyof UserRecord)[]) if (next[k] === null) delete next[k];
      records = { ...records, [id]: next };
      localStorage.setItem(KEY, JSON.stringify(records));
      listeners.forEach((cb) => cb(records));
    },
    async signIn() {},
    async signOut() {},
  };
}
