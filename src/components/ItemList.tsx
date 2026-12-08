import { KIND_LABEL, hasFreeAccess, lengthShort, statusLabel } from '../lib/entries';
import { Heart } from 'lucide-react';
import { Preview } from './Preview';
import { formatRating } from './Stars';
import type { Entry } from '../types';

type Props = { entries: Entry[]; selectedId: string | null; onOpen: (id: string) => void };

export function ItemList({ entries, selectedId, onOpen }: Props) {
  if (entries.length === 0) return <p className="empty">条件に合う作品はありません。</p>;
  return (
    <ul className="items">
      {entries.map((e) => (
        <li key={e.id}>
          <button className={`row ${e.id === selectedId ? 'selected' : ''}`} onClick={() => onOpen(e.id)}>
            <span className="row-main">
              <span className="title">{e.title}</span>
              <span className="creator">
                {e.kind !== 'book' && <span className="kind">{KIND_LABEL[e.kind]}</span>}
                {e.creator}
              </span>
              <Preview entry={e} />
            </span>
            <span className="row-meta">
              {e.keep && (
                <span className="tag keep" aria-label="手元に置きたい">
                  <Heart size={12} fill="currentColor" />
                </span>
              )}
              {hasFreeAccess(e) && <span className="tag free">無料</span>}
              {e.difficulty && <span className="tag">難{e.difficulty.level}</span>}
              {!e.pages && lengthShort(e) && <span className="tag">{lengthShort(e)}</span>}
              {e.rating && <span className="tag stars">★{formatRating(e.rating)}</span>}
              {e.status !== 'unread' && (
                <span className={`tag status ${e.status}`}>{statusLabel(e.kind, e.status)}</span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
