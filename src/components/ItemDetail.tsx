import { useEffect, useRef, useState } from 'react';
import { KIND_LABEL, statusLabel } from '../lib/entries';
import type { Access, Entry, Status, UserRecord } from '../types';
import { Stars } from './Stars';

type Props = {
  entry: Entry;
  canEdit: boolean;
  onSave: (id: string, patch: Partial<UserRecord>) => void;
  onEdit: () => void;
  onClose: () => void;
};

const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD

export function ItemDetail({ entry: e, canEdit, onSave, onEdit, onClose }: Props) {
  const setStatus = (status: Status) => {
    const patch: Partial<UserRecord> = { status };
    if (status === 'reading' && !e.startedAt) patch.startedAt = today();
    if (status === 'done' && !e.finishedAt) patch.finishedAt = today();
    onSave(e.id, patch);
  };
  const remove = () => {
    if (confirm(`「${e.title}」を一覧から外しますか？`)) {
      onSave(e.id, { deleted: true });
      onClose();
    }
  };
  const free = e.access.filter((a) => a.free);
  const paid = e.access.filter((a) => !a.free);

  return (
    <article className="detail">
      <div className="detail-head">
        <button className="back" onClick={onClose} aria-label="一覧に戻る">
          ←
        </button>
        <div>
          <h2>{e.title}</h2>
          <p className="creator">{e.creator}</p>
        </div>
      </div>

      <p className="genres">
        <span className="tag">{KIND_LABEL[e.kind]}</span>
        {e.genres.map((g) => (
          <span key={g} className="tag">
            {g}
          </span>
        ))}
      </p>

      <div className="segmented" role="radiogroup" aria-label="状態">
        {(['unread', 'reading', 'done'] as Status[]).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={e.status === s}
            className={e.status === s ? 'on' : ''}
            disabled={!canEdit}
            onClick={() => setStatus(s)}
          >
            {statusLabel(e.kind, s)}
          </button>
        ))}
      </div>
      {(e.startedAt || e.finishedAt) && (
        <p className="dates">
          {e.startedAt && <>開始 {e.startedAt}　</>}
          {e.finishedAt && <>完了 {e.finishedAt}</>}
        </p>
      )}
      <button
        className={`keep-toggle ${e.keep ? 'on' : ''}`}
        aria-pressed={e.keep}
        disabled={!canEdit}
        onClick={() => onSave(e.id, { keep: e.keep ? null : true })}
      >
        {e.keep ? '♥ 手元に置きたい' : '♡ 手元に置きたい'}
      </button>
      {!canEdit && <p className="hint">ログインすると記録できます。</p>}

      {free.length > 0 && <AccessList title="無料で読める" items={free} />}
      {paid.length > 0 && <AccessList title={e.kind === 'game' ? '遊べる場所' : '配信・購入'} items={paid} />}

      {e.synopsis && (
        <section>
          <h3>あらすじ</h3>
          <p>{e.synopsis.text}</p>
          {e.synopsis.source && <SourceLink {...e.synopsis.source} />}
        </section>
      )}

      {(e.difficulty || e.pages) && (
        <section className="facts">
          {e.difficulty && (
            <p>
              <strong>難易度 {e.difficulty.level}</strong>（目安）　{e.difficulty.basis}
              {e.difficulty.source && <SourceLink {...e.difficulty.source} />}
            </p>
          )}
          {e.pages && (
            <p>
              {e.pages.count}ページ{e.pages.edition && `（${e.pages.edition}）`}
            </p>
          )}
        </section>
      )}
      {e.note && <p className="note">{e.note}</p>}

      <section>
        <h3>感想</h3>
        <Stars value={e.rating} disabled={!canEdit} onChange={(rating) => onSave(e.id, { rating })} />
        <AutoSaveText
          key={`${e.id}-review`}
          value={e.review ?? ''}
          disabled={!canEdit}
          placeholder="読んで思ったこと"
          onSave={(review) => onSave(e.id, { review: review || null })}
        />
      </section>
      <section>
        <h3>メモ</h3>
        <AutoSaveText
          key={`${e.id}-memo`}
          value={e.memo ?? ''}
          disabled={!canEdit}
          placeholder="どの版で読むか、気になった点など"
          onSave={(memo) => onSave(e.id, { memo: memo || null })}
        />
      </section>

      {canEdit && (
        <div className="actions">
          <button onClick={onEdit}>情報を編集</button>
          <button className="danger" onClick={remove}>
            一覧から外す
          </button>
        </div>
      )}
    </article>
  );
}

function AccessList({ title, items }: { title: string; items: Access[] }) {
  return (
    <section>
      <h3>{title}</h3>
      <ul className="access">
        {items.map((a, i) => (
          <li key={i}>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="access-link">
              <span className="access-label">{a.label}</span>
              {a.title && <span className="access-title">{a.title}</span>}
              {a.note && <span className="access-note">{a.note}</span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SourceLink({ label, url }: { label: string; url: string }) {
  return (
    <a className="source" href={url} target="_blank" rel="noopener noreferrer">
      出典：{label}
    </a>
  );
}

/** 入力が止まって少ししたら、または欄を離れたら保存する。 */
function AutoSaveText(props: {
  value: string;
  disabled: boolean;
  placeholder: string;
  onSave: (v: string) => void;
}) {
  const { value, disabled, placeholder, onSave } = props;
  const [text, setText] = useState(value);
  const saved = useRef(value);
  const timer = useRef<number | undefined>(undefined);
  const flush = (v: string) => {
    window.clearTimeout(timer.current);
    if (v !== saved.current) {
      saved.current = v;
      onSave(v);
    }
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <textarea
      value={text}
      disabled={disabled}
      placeholder={placeholder}
      rows={4}
      onChange={(ev) => {
        const v = ev.target.value;
        setText(v);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => flush(v), 1000);
      }}
      onBlur={() => flush(text)}
    />
  );
}
