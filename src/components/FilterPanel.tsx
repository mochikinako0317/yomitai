import { useMemo, useState } from 'react';
import { Heart } from 'lucide-react';
import { KIND_LABEL, PLATFORMS, statusLabel } from '../lib/entries';
import { activeCount, clearFilters, facetCounts, type Filters } from '../lib/filter';
import type { Entry, Kind, Status } from '../types';

type Props = {
  entries: Entry[];
  filters: Filters;
  shownCount: number;
  onChange: (f: Filters) => void;
  onClose: () => void;
};

const STATUSES: Status[] = ['unread', 'reading', 'done'];
const LEVELS = [1, 2, 3, 4, 5];
const PAGE_MIN: [number, string][] = [[0, '下限なし'], [100, '100'], [200, '200'], [300, '300'], [400, '400'], [600, '600']];
const PAGE_MAX: [number, string][] = [[200, '200'], [300, '300'], [400, '400'], [600, '600'], [1000, '1000'], [0, '上限なし']];
const RATINGS: [number, string][] = [[0, 'すべて'], [3, '★3以上'], [4, '★4以上'], [4.5, '★4.5以上']];
const GENRE_TOP = 24; // これより多いジャンルは「ほか」で畳む
const SERVICE_TOP = 8;

const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function FilterPanel({ entries, filters: f, shownCount, onChange, onClose }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const n = activeCount(f);
  const [allGenres, setAllGenres] = useState(false);
  const [allServices, setAllServices] = useState(false);
  // 選択肢ごとの件数は、他の条件を掛けたうえで数え直す。0件の選択肢は出さない（選択中のものは外せるよう残す）。
  const c = useMemo(() => facetCounts(entries, f, RATINGS.map(([v]) => v)), [entries, f]);

  const kinds = (Object.keys(KIND_LABEL) as Kind[]).filter((k) => c.kinds.get(k) || f.kinds.includes(k));
  const statuses = STATUSES.filter((s) => c.statuses.get(s) || f.statuses.includes(s));
  const [openGenres, hiddenGenres] = fold(c.genres, f.genres, allGenres ? Infinity : GENRE_TOP);
  const [openServices, hiddenServices] = fold(c.services, f.services, allServices ? Infinity : SERVICE_TOP);
  const platforms = PLATFORMS.filter((p) => c.platforms.get(p) || f.platforms.includes(p));
  const ratings = RATINGS.filter(([v]) => v === 0 || c.ratings.get(v) || f.rMin === v);
  const showLv = c.hasLv || f.lvMin > 1 || f.lvMax < 5;
  const showPg = c.hasPg || f.pgMin > 0 || f.pgMax > 0;
  // 状態の呼び名は種類で変わる（未読／未視聴など）。タブの最初の種類に合わせる。
  const statusKind = entries[0]?.kind ?? 'book';

  return (
    <div className="panel">
      <div className="panel-head">
        <strong>絞り込み</strong>
        <button className="link" onClick={onClose}>
          <span className="pc-only">隠す</span>
          <span className="sp-only">閉じる</span>
        </button>
      </div>

      {kinds.length > 1 && (
        <Group title="種類">
          {kinds.map((k) => (
            <Chip key={k} on={f.kinds.includes(k)} onClick={() => set({ kinds: toggleIn(f.kinds, k) })}>
              {KIND_LABEL[k]}
              <span className="n">{c.kinds.get(k) ?? 0}</span>
            </Chip>
          ))}
        </Group>
      )}

      <Group title="状態">
        {statuses.map((s) => (
          <Chip key={s} on={f.statuses.includes(s)} onClick={() => set({ statuses: toggleIn(f.statuses, s) })}>
            {statusLabel(statusKind, s)}
            <span className="n">{c.statuses.get(s) ?? 0}</span>
          </Chip>
        ))}
        {(c.keep > 0 || f.keep) && (
          <Chip on={f.keep} className="keep" onClick={() => set({ keep: !f.keep })}>
            <Heart size={14} aria-hidden /> 手元に置きたい
            <span className="n">{c.keep}</span>
          </Chip>
        )}
      </Group>

      {openServices.length > 0 && (
        <Group title={statusKind === 'book' || statusKind === 'manga' || statusKind === 'other' ? '無料で読める' : '無料で観られる'}>
          {openServices.map(([s, count]) => (
            <Chip key={s} on={f.services.includes(s)} className="free" onClick={() => set({ services: toggleIn(f.services, s) })}>
              {s}
              <span className="n">{count}</span>
            </Chip>
          ))}
          {hiddenServices > 0 && (
            <button className="link" onClick={() => setAllServices(true)}>
              ほか {hiddenServices}
            </button>
          )}
        </Group>
      )}

      {platforms.length > 0 && (
        <Group title="プラットフォーム">
          {platforms.map((p) => (
            <Chip key={p} on={f.platforms.includes(p)} onClick={() => set({ platforms: toggleIn(f.platforms, p) })}>
              {p}
              <span className="n">{c.platforms.get(p) ?? 0}</span>
            </Chip>
          ))}
        </Group>
      )}

      {showLv && (
        <Group title="難易度">
          <span className="range">
            <select value={f.lvMin} aria-label="難易度の下限" onChange={(e) => set({ lvMin: Number(e.target.value) })}>
              {LEVELS.filter((l) => l <= f.lvMax).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            〜
            <select value={f.lvMax} aria-label="難易度の上限" onChange={(e) => set({ lvMax: Number(e.target.value) })}>
              {LEVELS.filter((l) => l >= f.lvMin).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </span>
        </Group>
      )}

      {showPg && (
        <Group title="ページ数">
          <span className="range">
            <select value={f.pgMin} aria-label="ページ数の下限" onChange={(e) => set({ pgMin: Number(e.target.value) })}>
              {PAGE_MIN.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            〜
            <select value={f.pgMax} aria-label="ページ数の上限" onChange={(e) => set({ pgMax: Number(e.target.value) })}>
              {PAGE_MAX.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </span>
        </Group>
      )}

      {ratings.length > 1 && (
        <Group title="評価">
          {ratings.map(([v, label]) => (
            <Chip key={v} on={f.rMin === v} onClick={() => set({ rMin: v })}>
              {label}
              {v > 0 && <span className="n">{c.ratings.get(v) ?? 0}</span>}
            </Chip>
          ))}
        </Group>
      )}

      {openGenres.length > 0 && (
        <Group title="ジャンル">
          {openGenres.map(([g, count]) => (
            <Chip key={g} on={f.genres.includes(g)} onClick={() => set({ genres: toggleIn(f.genres, g) })}>
              {g}
              <span className="n">{count}</span>
            </Chip>
          ))}
          {hiddenGenres > 0 && (
            <button className="link" onClick={() => setAllGenres(true)}>
              ほか {hiddenGenres}
            </button>
          )}
        </Group>
      )}

      <div className="panel-foot">
        {n > 0 && <button onClick={() => onChange(clearFilters(f))}>条件を外す</button>}
        <button className="primary sp-only" onClick={onClose}>
          {shownCount}件を表示
        </button>
      </div>
    </div>
  );
}

/** 件数の多い順の選択肢を、選択中のものを先頭にして top 個まで見せる。[見せるもの, 畳んだ数] */
function fold(counts: [string, number][], selected: string[], top: number): [[string, number][], number] {
  const rest = counts.filter(([k]) => !selected.includes(k));
  const chosen = selected.map((k) => [k, counts.find(([x]) => x === k)?.[1] ?? 0] as [string, number]);
  const open = [...chosen, ...rest.slice(0, Math.max(0, top - chosen.length))];
  return [open, chosen.length + rest.length - open.length];
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel-group">
      <h3>{title}</h3>
      <div className="wrapchips">{children}</div>
    </section>
  );
}

function Chip(props: { on: boolean; className?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`chip ${props.className ?? ''} ${props.on ? 'on' : ''}`}
      aria-pressed={props.on}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}
