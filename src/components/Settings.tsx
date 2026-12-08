import { X } from 'lucide-react';
import type { User } from '../store';

export type OpenMode = 'pane' | 'modal';

type Props = {
  openMode: OpenMode;
  onOpenMode: (m: OpenMode) => void;
  user: User | null | undefined;
  cloud: boolean;
  onSignOut: () => void;
  onClose: () => void;
};

export function Settings({ openMode, onOpenMode, user, cloud, onSignOut, onClose }: Props) {
  return (
    <div className="settings">
      <div className="detail-head">
        <h2>設定</h2>
        <button className="icon-btn" onClick={onClose} aria-label="閉じる">
          <X size={20} />
        </button>
      </div>
      <section>
        <h3>作品の開き方</h3>
        <div className="segmented two" role="radiogroup" aria-label="作品の開き方">
          {(
            [
              ['pane', '右に並べる'],
              ['modal', '重ねて開く'],
            ] as [OpenMode, string][]
          ).map(([m, label]) => (
            <button key={m} role="radio" aria-checked={openMode === m} className={openMode === m ? 'on' : ''} onClick={() => onOpenMode(m)}>
              {label}
            </button>
          ))}
        </div>
      </section>
      {cloud && user && (
        <section>
          <h3>アカウント</h3>
          <p className="account">{user.email}</p>
          <button onClick={onSignOut}>ログアウト</button>
        </section>
      )}
    </div>
  );
}
