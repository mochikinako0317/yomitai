import { ArrowDown, ArrowUp, List, SlidersHorizontal, Table2 } from 'lucide-react';
import { DESC_FIRST, activeCount, type Filters, type Sort } from '../lib/filter';

export type View = 'list' | 'table';

type Props = {
  filters: Filters;
  count: number;
  view: View;
  panelOpen: boolean;
  onChange: (f: Filters) => void;
  onView: (v: View) => void;
  onTogglePanel: () => void;
  lengthLabel?: string;
};

export const SORTS: [Sort, string][] = [
  ['added', '登録順'],
  ['title', '題名'],
  ['creator', '作者'],
  ['difficulty', '難易度'],
  ['pages', 'ページ数'],
  ['rating', '評価'],
  ['status', '状態'],
];

export function ListToolbar({ filters: f, count, view, panelOpen, onChange, onView, onTogglePanel, lengthLabel = 'ページ数' }: Props) {
  const n = activeCount(f);
  return (
    <div className="toolbar">
      <input
        type="search"
        className="search"
        placeholder="題名・作者で検索"
        value={f.q}
        onChange={(e) => onChange({ ...f, q: e.target.value })}
      />
      <div className="toolbar-row">
        <button
          className={`filter-btn ${n ? 'active' : ''}`}
          aria-expanded={panelOpen}
          aria-label="絞り込み"
          title="絞り込み"
          onClick={onTogglePanel}
        >
          <SlidersHorizontal size={18} aria-hidden />
          {n > 0 && <span className="badge-n">{n}</span>}
        </button>
        <select
          value={f.sort}
          aria-label="並び順"
          onChange={(e) => {
            const sort = e.target.value as Sort;
            onChange({ ...f, sort, desc: DESC_FIRST.includes(sort) });
          }}
        >
          {SORTS.map(([s, label]) => (
            <option key={s} value={s}>
              {s === 'pages' ? lengthLabel : label}
            </option>
          ))}
        </select>
        <button
          className="dir"
          aria-label={f.desc ? '降順（押すと昇順）' : '昇順（押すと降順）'}
          onClick={() => onChange({ ...f, desc: !f.desc })}
        >
          {f.desc ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
        </button>
        <span className="count">{count}件</span>
        <div className="view-toggle" role="radiogroup" aria-label="表示">
          {(
            [
              ['list', 'リスト', List],
              ['table', '表', Table2],
            ] as const
          ).map(([v, label, Icon]) => (
            <button
              key={v}
              role="radio"
              aria-checked={view === v}
              aria-label={label}
              title={label}
              className={view === v ? 'on' : ''}
              onClick={() => onView(v as View)}
            >
              <Icon size={18} aria-hidden />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
