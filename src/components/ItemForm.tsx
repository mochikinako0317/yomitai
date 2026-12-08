import { useState, type FormEvent } from 'react';
import { KIND_LABEL } from '../lib/entries';
import type { Entry, Item, Kind, UserRecord } from '../types';

type Props = {
  entry?: Entry; // 無ければ新規追加
  defaultKind?: Kind;
  genres: string[];
  onCancel: () => void;
  onSave: (id: string, patch: Partial<UserRecord>) => void;
};

const splitGenres = (s: string) =>
  s
    .split(/[,、，\n]/)
    .map((g) => g.trim())
    .filter(Boolean);

export function ItemForm({ entry, defaultKind = 'book', genres, onCancel, onSave }: Props) {
  const [title, setTitle] = useState(entry?.title ?? '');
  const [creator, setCreator] = useState(entry?.creator ?? '');
  const [kind, setKind] = useState<Kind>(entry?.kind ?? defaultKind);
  const [genreText, setGenreText] = useState(entry?.genres.join('、') ?? '');
  const [pages, setPages] = useState(entry?.pages?.count ? String(entry.pages.count) : '');
  const [note, setNote] = useState(entry?.note ?? '');

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const pageCount = Number(pages);
    const fields = {
      title: title.trim(),
      creator: creator.trim(),
      kind,
      genres: splitGenres(genreText),
      note: note.trim() || undefined,
      pages: pageCount > 0 ? { count: pageCount, edition: entry?.pages?.edition } : undefined,
    };
    if (!fields.title) return;
    if (!entry) {
      const id = `u${Date.now().toString(36)}`;
      const custom: Item = { id, ...fields, access: [] };
      onSave(id, { custom: JSON.parse(JSON.stringify(custom)), status: 'unread' });
    } else if (entry.isCustom) {
      const { status, rating, keep, review, memo, startedAt, finishedAt, isCustom, ...item } = entry;
      void [status, rating, keep, review, memo, startedAt, finishedAt, isCustom];
      onSave(entry.id, { custom: JSON.parse(JSON.stringify({ ...item, ...fields })) });
    } else {
      onSave(entry.id, { overrides: JSON.parse(JSON.stringify(fields)) });
    }
  };

  return (
    <form className="detail form" onSubmit={submit}>
      <div className="detail-head">
        <button type="button" className="back" onClick={onCancel} aria-label="やめる">
          ←
        </button>
        <h2>{entry ? '情報を編集' : '作品を追加'}</h2>
      </div>
      <label>
        題名
        <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus={!entry} />
      </label>
      <label>
        作者・監督など
        <input value={creator} onChange={(e) => setCreator(e.target.value)} />
      </label>
      <label>
        種類
        <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          {(Object.entries(KIND_LABEL) as [Kind, string][]).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        ジャンル（「、」区切り）
        <input value={genreText} onChange={(e) => setGenreText(e.target.value)} list="genre-list" />
        <datalist id="genre-list">
          {genres.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </label>
      <label>
        ページ数
        <input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} />
      </label>
      <label>
        補足
        <textarea value={note} rows={3} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="actions">
        <button type="submit" className="primary">
          保存
        </button>
        <button type="button" onClick={onCancel}>
          やめる
        </button>
      </div>
    </form>
  );
}
