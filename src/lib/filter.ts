import type { Entry, Kind, Status } from '../types';
import { freeServices, platformsOf } from './entries';

export type Sort = 'added' | 'title' | 'creator' | 'kind' | 'genre' | 'difficulty' | 'pages' | 'rating' | 'status';

export type Filters = {
  q: string;
  kinds: Kind[];
  statuses: Status[];
  genres: string[]; // どれかに当てはまれば残す
  services: string[]; // 無料（見放題を含む）で使えるサービス
  platforms: string[]; // ゲームのプラットフォーム
  keep: boolean;
  lvMin: number; // 1〜5
  lvMax: number;
  pgMin: number; // 0 = 下限なし
  pgMax: number; // 0 = 上限なし
  rMin: number; // 0 = 指定なし
  sort: Sort;
  desc: boolean;
};

export const DEFAULT_FILTERS: Filters = {
  q: '',
  kinds: [],
  statuses: [],
  genres: [],
  services: [],
  platforms: [],
  keep: false,
  lvMin: 1,
  lvMax: 5,
  pgMin: 0,
  pgMax: 0,
  rMin: 0,
  sort: 'added',
  desc: false,
};

/** 並び替えたとき最初に来てほしい向き（評価・ページは大きい順が自然）。 */
export const DESC_FIRST: Sort[] = ['rating', 'pages'];

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s・＝=]/g, '');
const STATUS_ORDER: Status[] = ['reading', 'unread', 'done'];

const sortKey: Record<Exclude<Sort, 'added'>, (e: Entry) => string | number | undefined> = {
  title: (e) => e.title,
  creator: (e) => e.creator || undefined,
  kind: (e) => e.kind,
  genre: (e) => e.genres[0],
  difficulty: (e) => e.difficulty?.level,
  pages: (e) => e.pages?.count ?? e.runtime ?? e.volumes?.count, // 「長さ」：本はページ、映画は分、漫画は巻
  rating: (e) => e.rating,
  status: (e) => STATUS_ORDER.indexOf(e.status),
};

/** 絞り込みのグループ。グループ同士は AND、グループ内の選択肢は OR。 */
export type Facet = 'q' | 'kinds' | 'statuses' | 'genres' | 'services' | 'platforms' | 'keep' | 'lv' | 'pg' | 'rating';

/** e が f の条件に合うか。skip に挙げたグループは見ない（選択肢ごとの件数を数えるため）。 */
export function matches(e: Entry, f: Filters, skip?: Facet): boolean {
  const q = skip === 'q' ? '' : fold(f.q);
  const lvOn = skip !== 'lv' && (f.lvMin > 1 || f.lvMax < 5);
  const lv = e.difficulty?.level;
  const pg = e.pages?.count;
  return (
    (!q || fold(e.title).includes(q) || fold(e.creator).includes(q)) &&
    (skip === 'kinds' || !f.kinds.length || f.kinds.includes(e.kind)) &&
    (skip === 'statuses' || !f.statuses.length || f.statuses.includes(e.status)) &&
    (skip === 'genres' || !f.genres.length || e.genres.some((g) => f.genres.includes(g))) &&
    (skip === 'services' || !f.services.length || freeServices(e).some((s) => f.services.includes(s))) &&
    (skip === 'platforms' || !f.platforms.length || platformsOf(e).some((p) => f.platforms.includes(p))) &&
    (skip === 'keep' || !f.keep || e.keep) &&
    (!lvOn || (lv != null && lv >= f.lvMin && lv <= f.lvMax)) &&
    (skip === 'pg' || !f.pgMin || (pg != null && pg >= f.pgMin)) &&
    (skip === 'pg' || !f.pgMax || (pg != null && pg <= f.pgMax)) &&
    (skip === 'rating' || !f.rMin || (e.rating ?? 0) >= f.rMin)
  );
}

export type FacetCounts = {
  kinds: Map<string, number>;
  statuses: Map<string, number>;
  genres: [string, number][];
  services: [string, number][];
  platforms: Map<string, number>;
  keep: number;
  ratings: Map<number, number>;
  hasLv: boolean;
  hasPg: boolean;
};

/** 選択肢ごとに「それを選んだら何件になるか」を数える（他のグループの条件はそのまま）。 */
export function facetCounts(entries: Entry[], f: Filters, ratingSteps: number[]): FacetCounts {
  const base = (skip: Facet) => entries.filter((e) => matches(e, f, skip));
  const tally = (list: Entry[], keys: (e: Entry) => string[]) => {
    const m = new Map<string, number>();
    for (const e of list) for (const k of keys(e)) m.set(k, (m.get(k) ?? 0) + 1);
    return m;
  };
  const byRating = base('rating');
  return {
    kinds: tally(base('kinds'), (e) => [e.kind]),
    statuses: tally(base('statuses'), (e) => [e.status]),
    genres: genreCounts(base('genres')),
    services: [...tally(base('services'), freeServices)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')),
    platforms: tally(base('platforms'), platformsOf),
    keep: base('keep').filter((e) => e.keep).length,
    ratings: new Map(ratingSteps.map((v) => [v, byRating.filter((e) => !v || (e.rating ?? 0) >= v).length])),
    hasLv: base('lv').some((e) => e.difficulty),
    hasPg: base('pg').some((e) => e.pages),
  };
}

export function applyFilters(entries: Entry[], f: Filters): Entry[] {
  const list = entries.filter((e) => matches(e, f));
  if (f.sort === 'added') return f.desc ? list.reverse() : list;
  const key = sortKey[f.sort];
  const dir = f.desc ? -1 : 1;
  const byTitle = (a: Entry, b: Entry) => a.title.localeCompare(b.title, 'ja');
  // 値のないものは向きにかかわらず最後に置く。
  return list.sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x == null || y == null) return x == null && y == null ? byTitle(a, b) : x == null ? 1 : -1;
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'ja') : x - (y as number);
    return c * dir || byTitle(a, b);
  });
}

/** 絞り込み条件（検索語と並び順を除く）がいくつ掛かっているか。 */
export function activeCount(f: Filters): number {
  return (
    f.kinds.length +
    f.statuses.length +
    f.genres.length +
    f.services.length +
    f.platforms.length +
    Number(f.keep) +
    Number(f.lvMin > 1 || f.lvMax < 5) +
    Number(f.pgMin > 0 || f.pgMax > 0) +
    Number(f.rMin > 0)
  );
}

export const clearFilters = (f: Filters): Filters => ({ ...DEFAULT_FILTERS, q: f.q, sort: f.sort, desc: f.desc });

/** 一覧に出てくるジャンルを、件数の多い順に返す。 */
export function genreCounts(entries: Entry[]): [string, number][] {
  const count = new Map<string, number>();
  for (const e of entries) for (const g of e.genres) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));
}

export const genresOf = (entries: Entry[]): string[] => genreCounts(entries).map(([g]) => g);

const LIST_KEYS = ['kinds', 'statuses', 'genres', 'services', 'platforms'] as const;
const NUM_KEYS = ['lvMin', 'lvMax', 'pgMin', 'pgMax', 'rMin'] as const;
const FLAG_KEYS = ['keep', 'desc'] as const;

export function filtersToParams(f: Filters, params = new URLSearchParams()): URLSearchParams {
  const put = (k: string, v: string | null) => (v == null ? params.delete(k) : params.set(k, v));
  put('q', f.q || null);
  for (const k of LIST_KEYS) put(k, f[k].length ? f[k].join(',') : null);
  for (const k of NUM_KEYS) put(k, f[k] === DEFAULT_FILTERS[k] ? null : String(f[k]));
  for (const k of FLAG_KEYS) put(k, f[k] ? '1' : null);
  put('sort', f.sort === 'added' ? null : f.sort);
  // 旧形式のパラメータは消しておく
  for (const k of ['kind', 'status', 'genre', 'level', 'free']) params.delete(k);
  return params;
}

export function paramsToFilters(p: URLSearchParams): Filters {
  const list = (k: string, legacy: string) => {
    const v = p.get(k) ?? p.get(legacy);
    return v ? v.split(',').filter(Boolean) : [];
  };
  const num = (k: (typeof NUM_KEYS)[number]) => {
    const n = Number(p.get(k));
    return p.has(k) && Number.isFinite(n) ? n : DEFAULT_FILTERS[k];
  };
  const level = Number(p.get('level')) || 0; // 旧形式（難易度ひとつ）
  return {
    q: p.get('q') ?? '',
    kinds: list('kinds', 'kind') as Kind[],
    statuses: list('statuses', 'status') as Status[],
    genres: list('genres', 'genre'),
    services: list('services', 'services'),
    platforms: list('platforms', 'platforms'),
    keep: p.get('keep') === '1',
    lvMin: level || num('lvMin'),
    lvMax: level || num('lvMax'),
    pgMin: num('pgMin'),
    pgMax: num('pgMax'),
    rMin: num('rMin'),
    sort: (p.get('sort') as Sort) ?? 'added',
    desc: p.get('desc') === '1',
  };
}
