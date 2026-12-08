import { useState } from "react";
import { Heart } from "lucide-react";
import { KIND_LABEL } from "../lib/entries";
import {
  activeCount,
  clearFilters,
  genreCounts,
  type Filters,
} from "../lib/filter";
import type { Entry, Kind, Status } from "../types";

type Props = {
  entries: Entry[];
  filters: Filters;
  shownCount: number;
  onChange: (f: Filters) => void;
  onClose: () => void;
};

const STATUSES: [Status, string][] = [
  ["unread", "未読"],
  ["reading", "途中"],
  ["done", "済み"],
];
const LEVELS = [1, 2, 3, 4, 5];
const PAGE_MIN: [number, string][] = [
  [0, "下限なし"],
  [100, "100"],
  [200, "200"],
  [300, "300"],
  [400, "400"],
  [600, "600"],
];
const PAGE_MAX: [number, string][] = [
  [200, "200"],
  [300, "300"],
  [400, "400"],
  [600, "600"],
  [1000, "1000"],
  [0, "上限なし"],
];
const RATINGS: [number, string][] = [
  [0, "すべて"],
  [3, "★3以上"],
  [4, "★4以上"],
  [4.5, "★4.5以上"],
];

const GENRE_TOP = 24; // これより多いジャンルは「ほか」で畳む

const toggleIn = <T,>(list: T[], v: T) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export function FilterPanel({
  entries,
  filters: f,
  shownCount,
  onChange,
  onClose,
}: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const kinds = (Object.keys(KIND_LABEL) as Kind[])
    .map((k) => [k, entries.filter((e) => e.kind === k).length] as const)
    .filter(([, n]) => n > 0);
  const n = activeCount(f);
  const [allGenres, setAllGenres] = useState(false);
  const genres = genreCounts(entries);
  // 映像・ゲームには難易度もページ数もないので、その欄は出さない（条件が付いているときは外せるよう残す）
  const showLv =
    entries.some((e) => e.difficulty) || f.lvMin > 1 || f.lvMax < 5;
  const showPg = entries.some((e) => e.pages) || f.pgMin > 0 || f.pgMax > 0;
  const shownGenres = allGenres
    ? genres
    : genres.filter(([g], i) => i < GENRE_TOP || f.genres.includes(g));

  return (
    <div className="panel">
      <div className="panel-head">
        <strong>絞り込み</strong>
        <button className="link" onClick={onClose}>
          <span className="pc-only">隠す</span>
          <span className="sp-only">閉じる</span>
        </button>
      </div>

      <Group title="種類">
        {kinds.map(([k, count]) => (
          <Chip
            key={k}
            on={f.kinds.includes(k)}
            onClick={() => set({ kinds: toggleIn(f.kinds, k) })}
          >
            {KIND_LABEL[k]}
            <span className="n">{count}</span>
          </Chip>
        ))}
      </Group>

      <Group title="状態">
        {STATUSES.map(([s, label]) => (
          <Chip
            key={s}
            on={f.statuses.includes(s)}
            onClick={() => set({ statuses: toggleIn(f.statuses, s) })}
          >
            {label}
          </Chip>
        ))}
        <Chip
          on={f.keep}
          className="keep"
          onClick={() => set({ keep: !f.keep })}
        >
          <Heart size={14} aria-hidden /> 手元に置きたい
        </Chip>
        <Chip
          on={f.free}
          className="free"
          onClick={() => set({ free: !f.free })}
        >
          無料で読める
        </Chip>
      </Group>

      {showLv && (
        <Group title="難易度">
          <span className="range">
            <select
              value={f.lvMin}
              aria-label="難易度の下限"
              onChange={(e) => set({ lvMin: Number(e.target.value) })}
            >
              {LEVELS.filter((l) => l <= f.lvMax).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            〜
            <select
              value={f.lvMax}
              aria-label="難易度の上限"
              onChange={(e) => set({ lvMax: Number(e.target.value) })}
            >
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
            <select
              value={f.pgMin}
              aria-label="ページ数の下限"
              onChange={(e) => set({ pgMin: Number(e.target.value) })}
            >
              {PAGE_MIN.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            〜
            <select
              value={f.pgMax}
              aria-label="ページ数の上限"
              onChange={(e) => set({ pgMax: Number(e.target.value) })}
            >
              {PAGE_MAX.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </span>
        </Group>
      )}

      <Group title="評価">
        {RATINGS.map(([v, label]) => (
          <Chip key={v} on={f.rMin === v} onClick={() => set({ rMin: v })}>
            {label}
          </Chip>
        ))}
      </Group>

      <Group title="ジャンル">
        {shownGenres.map(([g, count]) => (
          <Chip
            key={g}
            on={f.genres.includes(g)}
            onClick={() => set({ genres: toggleIn(f.genres, g) })}
          >
            {g}
            <span className="n">{count}</span>
          </Chip>
        ))}
        {genres.length > shownGenres.length && (
          <button className="link" onClick={() => setAllGenres(true)}>
            ほか {genres.length - shownGenres.length}
          </button>
        )}
      </Group>

      <div className="panel-foot">
        {n > 0 && (
          <button onClick={() => onChange(clearFilters(f))}>条件を外す</button>
        )}
        <button className="primary sp-only" onClick={onClose}>
          {shownCount}件を表示
        </button>
      </div>
    </div>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel-group">
      <h3>{title}</h3>
      <div className="wrapchips">{children}</div>
    </section>
  );
}

function Chip(props: {
  on: boolean;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`chip ${props.className ?? ""} ${props.on ? "on" : ""}`}
      aria-pressed={props.on}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}
