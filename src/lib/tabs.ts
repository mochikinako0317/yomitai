import type { Kind } from '../types';

export type Tab = 'book' | 'video' | 'game';

/** 媒体ごとのタブ。作品数が多い映像・ゲームは本と分けて扱う。 */
export const TABS: { id: Tab; label: string; kinds: Kind[] }[] = [
  { id: 'book', label: '本', kinds: ['book', 'manga', 'other'] },
  { id: 'video', label: '映像', kinds: ['film', 'drama', 'anime'] },
  { id: 'game', label: 'ゲーム', kinds: ['game'] },
];

export const tabOf = (kind: Kind): Tab => TABS.find((t) => t.kinds.includes(kind))?.id ?? 'book';
export const parseTab = (v: string | null): Tab => (TABS.some((t) => t.id === v) ? (v as Tab) : 'book');
