import type { Entry, Item, Kind, Status, UserRecord } from '../types';

export const KIND_LABEL: Record<Kind, string> = {
  book: '本',
  manga: '漫画',
  anime: 'アニメ',
  film: '映画',
  drama: 'ドラマ',
  game: 'ゲーム',
  other: 'その他',
};

const STATUS_WORDS: Record<'read' | 'watch' | 'play' | 'other', Record<Status, string>> = {
  read: { unread: '未読', reading: '読書中', done: '読了' },
  watch: { unread: '未視聴', reading: '視聴中', done: '視聴済' },
  play: { unread: '未プレイ', reading: 'プレイ中', done: 'クリア' },
  other: { unread: '未着手', reading: '進行中', done: '済' },
};

export function statusLabel(kind: Kind, status: Status): string {
  const group =
    kind === 'book' || kind === 'manga'
      ? 'read'
      : kind === 'game'
        ? 'play'
        : kind === 'other'
          ? 'other'
          : 'watch';
  return STATUS_WORDS[group][status];
}

const clean = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);

/** catalog と個人の記録を合わせて、画面に出す一覧を作る。 */
export function mergeEntries(catalog: Item[], records: Record<string, UserRecord>): Entry[] {
  const out: Entry[] = [];
  const toEntry = (base: Item, rec: UserRecord | undefined, isCustom: boolean): Entry => ({
    ...base,
    ...(rec?.overrides ?? {}),
    status: rec?.status ?? 'unread',
    rating: clean(rec?.rating),
    keep: rec?.keep === true,
    review: clean(rec?.review),
    memo: clean(rec?.memo),
    startedAt: clean(rec?.startedAt),
    finishedAt: clean(rec?.finishedAt),
    isCustom,
  });
  for (const item of catalog) {
    const rec = records[item.id];
    if (rec?.deleted) continue;
    out.push(toEntry(item, rec, false));
  }
  for (const [id, rec] of Object.entries(records)) {
    if (rec.custom && !rec.deleted) out.push(toEntry({ ...rec.custom, id }, rec, true));
  }
  return out;
}

export function hasFreeAccess(e: Item): boolean {
  return e.access.some((a) => a.free);
}
