import { BookOpen, MessageSquareText } from 'lucide-react';
import type { Entry } from '../types';

/** 一覧に出す、あらすじと感想の1行ずつ。長いものは「…」で省略する。 */
export function Preview({ entry: e }: { entry: Entry }) {
  if (!e.synopsis && !e.review) return null;
  return (
    <span className="preview">
      {e.synopsis && (
        <span className="pv syn" title={e.synopsis.text}>
          <BookOpen size={14} aria-label="あらすじ" />
          <span className="pv-text">{e.synopsis.text}</span>
        </span>
      )}
      {e.review && (
        <span className="pv rev" title={e.review}>
          <MessageSquareText size={14} aria-label="感想" />
          <span className="pv-text">{e.review}</span>
        </span>
      )}
    </span>
  );
}
