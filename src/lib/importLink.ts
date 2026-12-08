import type { UserRecord } from '../types';

/** 取り込みリンクで受け付ける項目。作品情報や削除は受け付けない。 */
const ALLOWED = ['status', 'rating', 'keep', 'review', 'memo', 'startedAt', 'finishedAt'] as const;
type ImportPatch = Pick<UserRecord, (typeof ALLOWED)[number]>;

export function encodeImport(records: Record<string, ImportPatch>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(records));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeImport(param: string): Record<string, ImportPatch> | null {
  try {
    const bin = atob(param.replace(/-/g, '+').replace(/_/g, '/'));
    const data: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const out: Record<string, ImportPatch> = {};
    for (const [id, rec] of Object.entries(data as Record<string, Record<string, unknown>>)) {
      if (!/^[a-z]\w{1,30}$/.test(id) || !rec || typeof rec !== 'object') return null;
      const patch: Record<string, unknown> = {};
      for (const k of ALLOWED) if (k in rec) patch[k] = rec[k];
      const r = patch.rating;
      if (r != null && (typeof r !== 'number' || r < 0 || r > 5)) return null;
      out[id] = patch as ImportPatch;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}
