import type { Entry, Kind, Status } from '../types';
import { hasFreeAccess } from './entries';

export type Sort = 'added' | 'title' | 'difficulty' | 'rating';

export type Filters = {
  q: string;
  kind: Kind | '';
  status: Status | '';
  free: boolean;
  keep: boolean;
  genre: string;
  level: number; // 0 = 指定なし
  sort: Sort;
};

export const DEFAULT_FILTERS: Filters = {
  q: '',
  kind: '',
  status: '',
  free: false,
  keep: false,
  genre: '',
  level: 0,
  sort: 'added',
};

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s・＝=]/g, '');

export function applyFilters(entries: Entry[], f: Filters): Entry[] {
  const q = fold(f.q);
  const list = entries.filter(
    (e) =>
      (!q || fold(e.title).includes(q) || fold(e.creator).includes(q)) &&
      (!f.kind || e.kind === f.kind) &&
      (!f.status || e.status === f.status) &&
      (!f.free || hasFreeAccess(e)) &&
      (!f.keep || e.keep) &&
      (!f.genre || e.genres.includes(f.genre)) &&
      (!f.level || e.difficulty?.level === f.level),
  );
  const byTitle = (a: Entry, b: Entry) => a.title.localeCompare(b.title, 'ja');
  switch (f.sort) {
    case 'title':
      return list.sort(byTitle);
    case 'difficulty':
      // 難易度の低い順。未設定は最後。
      return list.sort((a, b) => (a.difficulty?.level ?? 9) - (b.difficulty?.level ?? 9) || byTitle(a, b));
    case 'rating':
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b));
    default:
      return list;
  }
}

/** 一覧に出てくるジャンルを、件数の多い順に返す。 */
export function genresOf(entries: Entry[]): string[] {
  const count = new Map<string, number>();
  for (const e of entries) for (const g of e.genres) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')).map(([g]) => g);
}

const KEYS: (keyof Filters)[] = ['q', 'kind', 'status', 'free', 'keep', 'genre', 'level', 'sort'];

export function filtersToParams(f: Filters, params = new URLSearchParams()): URLSearchParams {
  for (const k of KEYS) {
    const v = f[k];
    if (v === DEFAULT_FILTERS[k]) params.delete(k);
    else params.set(k, typeof v === 'boolean' ? '1' : String(v));
  }
  return params;
}

export function paramsToFilters(p: URLSearchParams): Filters {
  return {
    q: p.get('q') ?? '',
    kind: (p.get('kind') as Kind) ?? '',
    status: (p.get('status') as Status) ?? '',
    free: p.get('free') === '1',
    keep: p.get('keep') === '1',
    genre: p.get('genre') ?? '',
    level: Number(p.get('level') ?? 0) || 0,
    sort: (p.get('sort') as Sort) ?? 'added',
  };
}
