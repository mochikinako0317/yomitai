import { createLocalStore } from './local';
import type { Store } from './types';

export type { Records, Store, User } from './types';

const env = import.meta.env;

/** Firebase の設定があればクラウド同期、無ければこの端末だけに保存する。 */
export async function createStore(): Promise<Store> {
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
    const { createFirebaseStore } = await import('./firebase');
    return createFirebaseStore({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID ?? '',
    });
  }
  return createLocalStore();
}
