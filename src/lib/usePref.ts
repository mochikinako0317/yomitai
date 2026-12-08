import { useState } from 'react';

/** この端末だけの表示設定（リスト／表、パネルの開閉など）を覚えておく。 */
export function usePref<T extends string | boolean>(key: string, initial: T): [T, (v: T) => void] {
  const full = `yomitai:pref:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(full);
      return raw == null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(full, JSON.stringify(v));
    } catch {
      /* 保存できなくても表示はそのまま使える */
    }
  };
  return [value, set];
}
