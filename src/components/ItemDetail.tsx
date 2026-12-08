import { ArrowLeft, BookOpen, Heart, MessageSquareText, NotebookPen, Pencil, Trash2, Tv, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { KIND_LABEL, formatRuntime, statusLabel } from '../lib/entries';
import type { Access, Entry, Status, UserRecord } from '../types';
import { Stars } from './Stars';

type Props = {
  entry: Entry;
  canEdit: boolean;
  onSave: (id: string, patch: Partial<UserRecord>) => void;
  onEdit: () => void;
  onClose: () => void;
  inModal?: boolean;
};

const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD

export function ItemDetail({ entry: e, canEdit, onSave, onEdit, onClose, inModal }: Props) {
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
  const video = e.kind === 'film' || e.kind === 'drama' || e.kind === 'anime';
  // 映像は「いま観られる場所」（JustWatch の配信情報）をひとまとめに出す。元リストの配信メモは注記に残る。
  const watch = video ? e.access.filter((a) => a.type === 'streaming') : [];
  const rest = e.access.filter((a) => !watch.includes(a));
  const free = rest.filter((a) => a.free);
  const paid = rest.filter((a) => !a.free);

  return (
    <article className="detail">
      <div className="detail-head">
        {!inModal && (
          <button className="back icon-btn" onClick={onClose} aria-label="一覧に戻る">
            <ArrowLeft size={22} />
          </button>
        )}
        <div className="grow">
          <h2>{e.title}</h2>
          <p className="creator">{e.creator}</p>
        </div>
        <button
          className={`icon-btn keep-toggle ${e.keep ? 'on' : ''}`}
          aria-pressed={e.keep}
          aria-label="手元に置きたい"
          title="手元に置きたい"
          disabled={!canEdit}
          onClick={() => onSave(e.id, { keep: e.keep ? null : true })}
        >
          <Heart size={22} fill={e.keep ? 'currentColor' : 'none'} />
        </button>
        {/* 右パネルでは×で閉じる（スマホは全画面なので←で戻る） */}
        <button className={`icon-btn ${inModal ? '' : 'pane-close'}`} onClick={onClose} aria-label="閉じる" title="閉じる">
          <X size={22} />
        </button>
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
      {!canEdit && <p className="hint">ログインすると記録できます。</p>}

      {video && e.tmdbCheckedAt && (
        <section>
          <h3>
            <Tv size={16} aria-hidden /> いま観られる場所
          </h3>
          {watch.length > 0 ? (
            <dl className="watch">
              {WATCH_ORDER.map((kind) => {
                const names = [...new Set(watch.filter((a) => a.note === kind).map((a) => a.label))];
                return names.length > 0 ? (
                  <div key={kind}>
                    <dt>{kind}</dt>
                    <dd>
                      <a href={watch[0].url} target="_blank" rel="noopener noreferrer">
                        {names.join('、')}
                      </a>
                    </dd>
                  </div>
                ) : null;
              })}
            </dl>
          ) : (
            <p className="hint">国内の配信は見つかりませんでした。</p>
          )}
          <p className="source">
            {e.tmdbCheckedAt} 時点・配信情報：
            <a href="https://www.justwatch.com/jp" target="_blank" rel="noopener noreferrer">
              JustWatch
            </a>
          </p>
        </section>
      )}
      {free.length > 0 && <AccessList title="無料で読める" items={free} />}
      {paid.length > 0 && <AccessList title={e.kind === 'game' ? '遊べる場所' : '配信・購入'} items={paid} />}

      {e.synopsis && (
        <section>
          <h3>
            <BookOpen size={16} aria-hidden /> あらすじ
          </h3>
          <p>{e.synopsis.text}</p>
          {e.synopsis.source && <SourceLink {...e.synopsis.source} />}
        </section>
      )}

      {(e.difficulty || e.pages || e.runtime || e.episodes || e.volumes) && (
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
          {e.volumes && (
            <p>
              {e.volumes.ongoing ? '既刊' : '全'}
              {e.volumes.count}巻{e.volumes.edition && `（${e.volumes.edition}）`}
              {e.volumes.source && (
                <>
                  {' '}
                  <SourceLink {...e.volumes.source} />
                </>
              )}
            </p>
          )}
          {e.runtime && <p>上映時間 {formatRuntime(e.runtime)}（TMDB）</p>}
          {e.episodes && <p>全{e.episodes}話（TMDB）</p>}
        </section>
      )}
      {(e.note || e.source) && (
        <p className="note">
          {e.note}
          {e.source && (
            <>
              {e.note && ' '}
              <SourceLink {...e.source} />
            </>
          )}
        </p>
      )}

      <section>
        <h3>
          <MessageSquareText size={16} aria-hidden /> 感想
        </h3>
        <Stars value={e.rating} disabled={!canEdit} onChange={(rating) => onSave(e.id, { rating })} />
        <AutoSaveText
          key={`${e.id}-review`}
          value={e.review ?? ''}
          disabled={!canEdit}
          placeholder={e.kind === 'book' || e.kind === 'manga' || e.kind === 'other' ? '読んで思ったこと' : e.kind === 'game' ? '遊んで思ったこと' : '観て思ったこと'}
          onSave={(review) => onSave(e.id, { review: review || null })}
        />
      </section>
      <section>
        <h3>
          <NotebookPen size={16} aria-hidden /> メモ
        </h3>
        <AutoSaveText
          key={`${e.id}-memo`}
          value={e.memo ?? ''}
          disabled={!canEdit}
          placeholder={e.kind === 'book' || e.kind === 'manga' ? 'どの版で読むか、気になった点など' : '気になった点など'}
          onSave={(memo) => onSave(e.id, { memo: memo || null })}
        />
      </section>

      {canEdit && (
        <div className="actions">
          <button onClick={onEdit}>
            <Pencil size={16} aria-hidden /> 編集
          </button>
          <button className="danger" onClick={remove}>
            <Trash2 size={16} aria-hidden /> 外す
          </button>
        </div>
      )}
    </article>
  );
}

const WATCH_ORDER = ['見放題', '広告つき無料', '無料', 'レンタル', '購入'];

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
