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

/** 追加料金なしで観られる配信の種類（見放題も含める。レンタル・購入は除く）。 */
const INCLUDED = ['見放題', '広告つき無料', '無料'];

/** 配信サービス名をまとめる（Amazon のチャンネル類は Prime 本体と別料金なのでひとまとめにする）。 */
function serviceName(label: string): string {
  const l = label.trim();
  if (/Amazon Channel$/i.test(l)) return 'Amazonチャンネル';
  if (/^Netflix/i.test(l)) return 'Netflix';
  if (/U-?Next/i.test(l)) return 'U-NEXT';
  if (/^Disney Plus$/i.test(l)) return 'Disney+';
  if (l.startsWith('NDL個人送信')) return 'NDL個人送信';
  return l;
}

/** 無料（または見放題）で利用できるサービス名の一覧。 */
export function freeServices(e: Item): string[] {
  const names = e.access
    .filter((a) => a.free || (a.type === 'streaming' && INCLUDED.includes(a.note ?? '')))
    .map((a) => serviceName(a.label));
  return [...new Set(names)];
}

/** ゲームのプラットフォーム。表記ゆれを PC / PlayStation / Nintendo Switch などにまとめる。 */
export const PLATFORMS = ['PC', 'PlayStation', 'Nintendo Switch', 'Nintendo Switch 2', 'Xbox', 'スマホ'] as const;

export function platformsOf(e: Item): string[] {
  if (e.kind !== 'game') return [];
  const text = e.access.filter((a) => a.type === 'platform').map((a) => a.label).join(' / ');
  const found = new Set<string>();
  if (/Steam|PC|Windows|Mac/i.test(text)) found.add('PC');
  if (/PlayStation|PS\s?\d|PS Vita/i.test(text)) found.add('PlayStation');
  if (/Switch\s?2/i.test(text)) found.add('Nintendo Switch 2');
  if (/Switch(?!\s?2)/i.test(text)) found.add('Nintendo Switch');
  if (/Xbox/i.test(text)) found.add('Xbox');
  if (/iOS|Android|iPhone|スマホ|スマートフォン/i.test(text)) found.add('スマホ');
  return PLATFORMS.filter((p) => found.has(p));
}

/** 上映時間を「2時間6分」の形にする。 */
export function formatRuntime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}時間${m ? `${m}分` : ''}` : `${m}分`;
}

/** 一覧・表に出す短い「長さ」（ページ・上映時間・巻数・話数）。 */
export function lengthShort(e: Entry): string | null {
  if (e.pages) return `${e.pages.count}p`;
  if (e.runtime) return `${e.runtime}分`;
  if (e.volumes) return `${e.volumes.ongoing ? '既刊' : '全'}${e.volumes.count}巻`;
  if (e.episodes) return `全${e.episodes}話`;
  return null;
}
