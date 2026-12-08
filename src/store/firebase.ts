import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
} from 'firebase/firestore';
import type { UserRecord } from '../types';
import type { Records, Store, User } from './types';

export type FirebaseConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

/** Google アカウントでログインし、Firestore の users/{uid}/records に保存する。 */
export function createFirebaseStore(config: FirebaseConfig): Store {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // オフラインでも読み書きでき、つながったときに同期される。
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  return {
    mode: 'cloud',
    onUser(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(u ? ({ name: u.displayName ?? '', email: u.email ?? '', photoURL: u.photoURL ?? undefined } as User) : null),
      );
    },
    onRecords(cb) {
      let unsubData = () => {};
      const unsubAuth = onAuthStateChanged(auth, (u) => {
        unsubData();
        if (!u) {
          cb({});
          return;
        }
        unsubData = onSnapshot(collection(db, 'users', u.uid, 'records'), (snap) => {
          const records: Records = {};
          snap.forEach((d) => {
            records[d.id] = d.data() as UserRecord;
          });
          cb(records);
        });
      });
      return () => {
        unsubData();
        unsubAuth();
      };
    },
    async save(id, patch) {
      const u = auth.currentUser;
      if (!u) throw new Error('ログインしていません');
      const data: Record<string, unknown> = { updatedAt: Date.now() };
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        data[k] = v === null ? deleteField() : v;
      }
      // オフライン時もローカルにはすぐ反映されるので、送信完了は待たない。
      void setDoc(doc(db, 'users', u.uid, 'records', id), data, { merge: true });
    },
    async signIn() {
      const provider = new GoogleAuthProvider();
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, provider);
        } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          throw e;
        }
      }
    },
    async signOut() {
      await signOut(auth);
    },
  };
}
