export type Kind = 'book' | 'manga' | 'anime' | 'film' | 'drama' | 'game' | 'other';
export type Status = 'unread' | 'reading' | 'done';
export type Level = 1 | 2 | 3 | 4 | 5;

export type Source = { label: string; url: string };

export type AccessType =
  | 'aozora'
  | 'ndl_internet'
  | 'ndl_individual'
  | 'free_web'
  | 'streaming'
  | 'platform';

export type Access = {
  type: AccessType;
  label: string;
  title?: string;
  url?: string;
  free: boolean;
  note?: string | null;
  checkedAt?: string;
  /** 情報の出典（配信情報なら JustWatch） */
  source?: Source;
};

export type Item = {
  id: string;
  kind: Kind;
  title: string;
  creator: string;
  genres: string[];
  note?: string;
  /** 作品情報（題名・監督・年など）の出典 */
  source?: Source;
  wikidata?: string;
  synopsis?: { text: string; source?: Source };
  difficulty?: { level: Level; basis: string; source?: Source };
  pages?: { count: number; edition?: string; source?: Source };
  /** 漫画の巻数。ongoing は連載中（既刊） */
  volumes?: { count: number; edition?: string; ongoing?: boolean; source?: Source };
  /** 映画の上映時間（分）・テレビの話数。TMDB から */
  runtime?: number;
  episodes?: number;
  access: Access[];
  /** TMDB（配信情報は JustWatch）を確かめた日 */
  tmdbCheckedAt?: string;
};

/** Firestore / localStorage に保存する個人の記録。null は「未設定に戻す」。 */
export type UserRecord = {
  status?: Status;
  /** 0.5〜5.0（小数可） */
  rating?: number | null;
  /** 手元に置きたい */
  keep?: boolean | null;
  review?: string | null;
  memo?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  overrides?: Partial<Pick<Item, 'title' | 'creator' | 'kind' | 'genres' | 'note' | 'pages'>> | null;
  custom?: Item | null;
  deleted?: boolean;
  updatedAt?: number;
};

/** 画面で使う、作品情報と個人の記録を合わせたもの。 */
export type Entry = Item & {
  status: Status;
  rating?: number;
  keep: boolean;
  review?: string;
  memo?: string;
  startedAt?: string;
  finishedAt?: string;
  isCustom: boolean;
};
