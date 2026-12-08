import { KIND_LABEL } from '../lib/entries';
import type { Filters, Sort } from '../lib/filter';
import type { Kind, Status } from '../types';

type Props = {
  filters: Filters;
  genres: string[];
  count: number;
  onChange: (f: Filters) => void;
};

const KINDS = Object.entries(KIND_LABEL) as [Kind, string][];
const STATUSES: [Status, string][] = [
  ['unread', '未読'],
  ['reading', '途中'],
  ['done', '済み'],
];
const SORTS: [Sort, string][] = [
  ['added', '登録順'],
  ['title', '題名順'],
  ['difficulty', 'やさしい順'],
  ['rating', '評価順'],
];

export function FilterBar({ filters: f, genres, count, onChange }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const toggle = <K extends keyof Filters>(key: K, value: Filters[K], empty: Filters[K]) =>
    set({ [key]: f[key] === value ? empty : value } as Partial<Filters>);

  return (
    <div className="filters">
      <input
        type="search"
        className="search"
        placeholder="題名・作者で検索"
        value={f.q}
        onChange={(e) => set({ q: e.target.value })}
      />
      <div className="chips" role="group" aria-label="種類">
        {KINDS.map(([k, label]) => (
          <button key={k} className={`chip ${f.kind === k ? 'on' : ''}`} onClick={() => toggle('kind', k, '')}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="状態">
        {STATUSES.map(([s, label]) => (
          <button key={s} className={`chip ${f.status === s ? 'on' : ''}`} onClick={() => toggle('status', s, '')}>
            {label}
          </button>
        ))}
        <button className={`chip free ${f.free ? 'on' : ''}`} onClick={() => set({ free: !f.free })}>
          無料で読める
        </button>
        <button className={`chip keep ${f.keep ? 'on' : ''}`} onClick={() => set({ keep: !f.keep })}>
          ♥ 手元に置きたい
        </button>
      </div>
      <div className="selects">
        <select value={f.genre} onChange={(e) => set({ genre: e.target.value })} aria-label="ジャンル">
          <option value="">ジャンル</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <select value={f.level} onChange={(e) => set({ level: Number(e.target.value) })} aria-label="難易度">
          <option value={0}>難易度</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              難易度 {n}
            </option>
          ))}
        </select>
        <select value={f.sort} onChange={(e) => set({ sort: e.target.value as Sort })} aria-label="並び順">
          {SORTS.map(([s, label]) => (
            <option key={s} value={s}>
              {label}
            </option>
          ))}
        </select>
        <span className="count">{count}件</span>
      </div>
    </div>
  );
}
