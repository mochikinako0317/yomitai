import type { Level } from '../types';

type Props = { value?: Level; disabled?: boolean; onChange: (v: Level | null) => void };

/** 同じ★をもう一度押すと評価を消す。 */
export function Stars({ value, disabled, onChange }: Props) {
  return (
    <div className="stars-input" role="radiogroup" aria-label="評価">
      {([1, 2, 3, 4, 5] as Level[]).map((n) => (
        <button
          key={n}
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}`}
          disabled={disabled}
          className={value && n <= value ? 'on' : ''}
          onClick={() => onChange(value === n ? null : n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}
