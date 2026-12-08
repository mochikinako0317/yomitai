import { KIND_LABEL, hasFreeAccess, lengthShort, statusLabel } from '../lib/entries';
import { DESC_FIRST, type Filters, type Sort } from '../lib/filter';
import { Heart } from 'lucide-react';
import type { Entry } from '../types';
import { Preview } from './Preview';
import { formatRating } from './Stars';

type Props = {
  entries: Entry[];
  filters: Filters;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onSort: (f: Filters) => void;
  /** 「長さ」列の見出し（本はページ、映像は上映時間） */
  lengthLabel?: string;
};

const COLS: { key: Sort | 'preview'; label: string; cls?: string }[] = [
  { key: 'title', label: '題名', cls: 'col-title' },
  { key: 'creator', label: '作者', cls: 'col-creator' },
  { key: 'preview', label: 'あらすじ・感想', cls: 'col-preview' },
  { key: 'kind', label: '種類' },
  { key: 'genre', label: 'ジャンル' },
  { key: 'difficulty', label: '難易度', cls: 'num' },
  { key: 'pages', label: 'ページ', cls: 'num' },
  { key: 'rating', label: '評価', cls: 'num' },
  { key: 'status', label: '状態' },
];

export function ItemTable({ entries, filters: f, selectedId, onOpen, onSort, lengthLabel = 'ページ' }: Props) {
  if (entries.length === 0) return <p className="empty">条件に合う作品はありません。</p>;
  const sortBy = (key: Sort) =>
    onSort(f.sort === key ? { ...f, desc: !f.desc } : { ...f, sort: key, desc: DESC_FIRST.includes(key) });

  return (
    <div className="table-wrap">
      <table className="items-table">
        <thead>
          <tr>
            {COLS.map((c) => (
              <th
                key={c.key}
                className={`${c.cls ?? ''} ${f.sort === c.key ? 'sorted' : ''}`}
                aria-sort={f.sort === c.key ? (f.desc ? 'descending' : 'ascending') : undefined}
              >
                {c.key === 'preview' ? (
                  <span className="th-plain">{c.label}</span>
                ) : (
                  <button onClick={() => sortBy(c.key as Sort)}>
                    {c.key === 'pages' ? lengthLabel : c.label}
                    {f.sort === c.key && <span className="arrow">{f.desc ? '▼' : '▲'}</span>}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className={e.id === selectedId ? 'selected' : ''} onClick={() => onOpen(e.id)}>
              <td className="col-title">
                <button className="cell-link" onClick={(ev) => (ev.stopPropagation(), onOpen(e.id))}>
                  {e.title}
                </button>
                {e.keep && (
                  <span className="tag keep" aria-label="手元に置きたい">
                    <Heart size={12} fill="currentColor" />
                  </span>
                )}
                {hasFreeAccess(e) && <span className="tag free">無料</span>}
              </td>
              <td className="col-creator">{e.creator}</td>
              <td className="col-preview">
                <Preview entry={e} />
              </td>
              <td>{KIND_LABEL[e.kind]}</td>
              <td className="col-genres">{e.genres.join('・')}</td>
              <td className="num">{e.difficulty?.level ?? '—'}</td>
              <td className="num">{e.pages?.count ?? lengthShort(e) ?? '—'}</td>
              <td className="num">{e.rating ? `★${formatRating(e.rating)}` : '—'}</td>
              <td>
                {e.status === 'unread' ? (
                  <span className="muted">{statusLabel(e.kind, e.status)}</span>
                ) : (
                  <span className={`tag status ${e.status}`}>{statusLabel(e.kind, e.status)}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
