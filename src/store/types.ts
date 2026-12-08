import type { UserRecord } from '../types';

export type Records = Record<string, UserRecord>;
export type User = { name: string; email: string; photoURL?: string };

export interface Store {
  /** local = この端末だけに保存、cloud = Google アカウントで同期 */
  readonly mode: 'local' | 'cloud';
  /** ログイン状態の変化を受け取る。戻り値で購読解除。 */
  onUser(cb: (user: User | null) => void): () => void;
  /** 個人の記録の変化を受け取る。ログイン中のみ値が来る。 */
  onRecords(cb: (records: Records) => void): () => void;
  /** 記録の一部を保存する。null は項目を消す。 */
  save(id: string, patch: Partial<UserRecord>): Promise<void>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}
