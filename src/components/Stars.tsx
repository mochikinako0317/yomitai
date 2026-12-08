import { useEffect, useRef, useState } from 'react';

type Props = { value?: number; disabled?: boolean; onChange: (v: number | null) => void };

export const formatRating = (v: number) => v.toFixed(1);

/** ★の上をタップ・ドラッグして 0.1 刻みで評価する。指を止めてから少しして保存する。 */
export function Stars({ value, disabled, onChange }: Props) {
  const [v, setV] = useState(value ?? 0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => setV(value ?? 0), [value]);

  const change = (next: number) => {
    setV(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onChange(next > 0 ? next : null), 500);
  };

  return (
    <div className="rating">
      <div className="stars-track">
        <span className="stars-bg" aria-hidden>
          ★★★★★
        </span>
        <span className="stars-fg" aria-hidden style={{ width: `${(v / 5) * 100}%` }}>
          ★★★★★
        </span>
        <input
          type="range"
          min={0}
          max={5}
          step={0.1}
          value={v}
          disabled={disabled}
          aria-label="評価"
          aria-valuetext={v > 0 ? `${formatRating(v)}` : '未評価'}
          onChange={(e) => change(Number(e.target.value))}
        />
      </div>
      <span className="rating-value">{v > 0 ? formatRating(v) : '未評価'}</span>
      {v > 0 && !disabled && (
        <button className="link" onClick={() => change(0)}>
          消す
        </button>
      )}
    </div>
  );
}
