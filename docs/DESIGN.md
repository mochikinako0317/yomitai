# よみたい — 設計

読みたい本・観たい作品を、スマホとPCの両方から同じデータで管理する個人用アプリ。

## 方針

- 対象：本・漫画・アニメ・映画・ドラマ・ゲーム（`kind`）。
- 1作品に複数ジャンル。分類は `data/items.json` で整理する。
- 状態は「未読／読書中／読了」の3段階。映像・ゲームも同じ3段階を使い、画面の文言だけ「未視聴／視聴中／視聴済」「未プレイ／プレイ中／クリア」に変える。
- 無料で読める場所は日本語で読めるものだけ載せる（英語原文のみの公開は載せない）。
- 図書館での貸出は対象外。NDL個人送信は「要登録」と明示したうえで無料に含める。

## 構成

| 層 | 採用 | 理由 |
|---|---|---|
| 画面 | Vite + React + TypeScript、PWA | スマホ・PCとも同じURL。ホーム画面に追加できる |
| 公開 | GitHub Pages（GitHub Actions でビルド） | 無料、サーバー管理なし |
| 認証 | Firebase Authentication（Google） | 端末をまたいで同じ人だと分かれば十分 |
| 個人データ | Cloud Firestore（オフラインキャッシュ有効） | 端末間の同期を自動で行う。無料枠で足りる |
| 作品の基本情報 | `public/catalog.json`（リポジトリで管理） | 調査結果の更新をデプロイで配れる |

Firebase の設定が無いときは、ブラウザの localStorage に保存するローカルモードで動く（開発・お試し用）。

### データを2つに分ける理由

- **作品情報（catalog）**：題名・作者・ジャンル・あらすじ・難易度・ページ数・無料で読める場所。調査スクリプトで更新し、`public/catalog.json` としてアプリに同梱する。
- **個人の記録（record）**：状態・評価・感想・メモ・自分で直した項目。Firestore の `users/{uid}/records/{itemId}` に保存する。

こうしておくと、あらすじや無料公開の情報を後から更新しても、個人の記録は上書きされない。自分で追加した作品は record の `custom` に作品情報ごと保存する。作品情報を自分で直した場合は record の `overrides` に入り、catalog より優先される。

## データ

### 作品（catalog の1件）

```ts
type Item = {
  id: string;            // b001, m001, a001 …（kind の頭文字＋連番）
  kind: 'book' | 'manga' | 'anime' | 'film' | 'drama' | 'game' | 'other';
  title: string;
  creator: string;       // 作者・監督・原作など
  genres: string[];
  note?: string;
  synopsis?: { text: string; source?: Source };
  difficulty?: { level: 1|2|3|4|5; basis: string; source?: Source };
  pages?: { count: number; edition: string; source?: Source };
  access: Access[];      // 読める・観られる・遊べる場所
};
type Access = {
  type: 'aozora' | 'ndl_internet' | 'ndl_individual' | 'free_web'
      | 'streaming' | 'platform';
  label: string;          // 「青空文庫」「Netflix」「Steam」など
  url?: string;
  free: boolean;          // 追加料金なしで読める・観られるか（サブスク見放題は false）
  note?: string;          // 訳者、要登録、見放題/レンタルなど
  checkedAt: string;      // 確認日（YYYY-MM-DD）
};
type Source = { label: string; url: string };
```

### 個人の記録

```ts
type Record = {
  status: 'unread' | 'reading' | 'done';
  rating?: number;        // 0.1〜5.0（★の上をタップ・ドラッグ、0.1刻み）
  keep?: boolean;         // 手元に置きたい
  review?: string;
  memo?: string;
  startedAt?: string; finishedAt?: string;
  overrides?: Partial<Item>;
  custom?: Item;          // 自分で追加した作品
  deleted?: boolean;      // catalog の作品を一覧から外す
  updatedAt: number;
};
```

記録はリンク `#/?import=<base64url(JSON)>` からも取り込める（ログイン後に確認ダイアログを出し、状態・評価・手元・感想・メモ・日付だけを受け付ける）。

### 難易度の目安

| 段階 | 目安 |
|---|---|
| 1 | 短編・平易。数時間で読める |
| 2 | 一般的な長さで読みやすい |
| 3 | 長編、または背景知識があると楽しめる |
| 4 | 大長編・難解な文体・専門的な議論 |
| 5 | 哲学の原典など、解説書と併読したいもの |

根拠（ページ数・巻数、ジャンル、レビューでの評判）と出典を `basis` / `source` に残す。

## データの流れ

```
data/items.json ─┐
data/research/aozora.json ─┤  scripts/build_catalog.py
data/research/ndl.json ─┼──────────────▶ public/catalog.json
data/enrich.json ─┘   （あらすじ・難易度・ページ数・配信先など手で調べた情報）
```

- `scripts/check_aozora.py`：青空文庫の公開作品リストと照合する。
- `scripts/check_ndl.py`：NDLデジタルコレクションの公開範囲を調べる。8秒間隔、429のときは5分以上待つ。途中から再開できる。
- NDL の公開範囲（`permission.rule`）：`internet`＝インターネット公開（無料）、`ndl_only`＝館内限定（載せない）、`handicapped`＝視覚障害者等用（載せない）。個人送信の値は調査結果で確認して対応する。

## 画面

- **一覧**：検索欄（題名・作者）、並び替え（昇順・降順）、表示切り替え（リスト／表）。絞り込みはパネルにまとめる（種類・状態・手元に置きたい・無料で読める／観られるサービス・ゲームのプラットフォーム・難易度の範囲・ページ数の範囲・評価・ジャンル複数）。無料のサービスは青空文庫・NDL・見放題や広告つき無料の配信（Netflix など）を数え、レンタル・購入は含めない。Amazon の追加チャンネルは Prime 本体と別料金なので「Amazonチャンネル」にまとめる。プラットフォームは PC／PlayStation／Nintendo Switch／Nintendo Switch 2／Xbox／スマホ にまとめる。PCは左に出し、隠せる。スマホは下から出るシート。表は列見出しでも並び替えられ、題名の列は横スクロールしても残る、並び替え。1行に題名・作者・状態・★・難易度・「無料」印。
- **詳細**：作品情報、読める場所ボタン、状態切り替え、手元に置きたい、★評価（小数）、感想、メモ。その場で保存。
- **追加・編集**：題名・作者・種類・ジャンル・ページ数など。
- PC（幅900px以上）は一覧と詳細を左右に並べる。スマホは一覧→詳細を切り替える。
- 絞り込み条件はURLに残し、戻ったときに同じ一覧が出るようにする。

## 拡張の余地

- JSON の書き出し・読み込み（バックアップ）
- ISBN からの自動入力（NDLサーチ API）
- 無料公開・配信先の定期的な再確認

## 2026-12-08 追加：タブ・設定・プレビュー

- **媒体タブ**：上部で「本（本・漫画）／映像（映画・ドラマ・アニメ）／ゲーム」を切り替える（`#/?tab=video`）。絞り込みの種類・件数はタブ内で数える。タブを替えると種類・ジャンルの条件は外す。
- **設定**（歯車）：作品の開き方を「右に並べる（既定）／重ねて開く（モーダル）」から選ぶ。端末ごとに記憶。ログアウトもここ。
- **プレビュー行**：一覧・表に、あらすじ（本のアイコン）と感想（吹き出しのアイコン）を1行ずつ出し、長いものは「…」で省略する。
- **アイコン**：[Lucide](https://lucide.dev/)（ISC ライセンス、`lucide-react`）。ボタンの文字は減らし、`aria-label` と `title` で名前を付ける。

## 2026-12-08 追加：映像リストの取り込み

- `IWantToWatchFilms.txt` を `scripts/import_films.py`（Wikidata、2.5秒間隔）→ `scripts/search_jawiki.py`（見つからない行を日本語版ウィキペディアで再検索）→ `scripts/build_films.py` の順で取り込む。
- 曖昧な行の判定は `data/films_manual.json`（QID 指定／種類の訂正／題名のみ登録／登録しない）に残す。
- 監督・ジャンル・公開年は Wikidata（CC0）、出典リンクは日本語版ウィキペディア。リストの見出し（配信サービス名）は「リスト作成時の配信メモ」として注記に残す。現在の配信状況は未確認。
- 映像・ゲームのタブでは難易度・ページ数の絞り込みを出さない。ジャンルは上位24件を出し、残りは「ほか N」で開く。

## 2026-12-08 追加：TMDB・絞り込みの件数

- 映像作品は `data/tmdb_ids.json` で TMDB の作品 ID に結び付ける（`scripts/tmdb_ids.py`：Wikidata の TMDB ID → 題名検索。手で決めたものは `data/tmdb_additions.json` と `scripts/tmdb_add.py`）。
- あらすじ（日本語優先）と日本の配信状況は `scripts/fetch_tmdb.py` がビルド時に取得し、`.cache/tmdb.json` に置く（リポジトリには入れない。Actions ではキャッシュで持ち越し、7日より古いものだけ取り直す）。`build_catalog.py` は取得から180日を超えたものを使わない。`public/catalog.json` はビルド時に作り、リポジトリには入れない。
- 利用条件（https://www.themoviedb.org/api-terms-of-use）：非商用、TMDB のロゴと所定の英文注記を表示、6か月を超えて保持しない。配信情報は JustWatch のデータなので出典として表示する。映像タブのフッターと設定の「クレジット」に表示している。
- 詳細の「いま観られる場所」は取得日と JustWatch を示す。元リストの見出しは「リスト作成時の配信メモ」として注記に残し、区別する。
- 絞り込み：グループ同士は AND、グループ内の選択肢は OR。各選択肢の件数は「他のグループの条件を掛けた件数」を数え直し、0件の選択肢は出さない（選択中のものは外せるよう残す）。
- 詳細パネル：PC では×で閉じる。開いている作品をもう一度押しても閉じる。
- 2026-12-08 追記：詳細の×は一覧まで戻る（履歴に積んだ数だけ戻る。別の作品に切り替えるときは履歴を積まない）。映画の上映時間・テレビの話数は TMDB から、漫画の巻数は日本語版ウィキペディアから（`data/enrich.json` の volumes）。表と並び順の「長さ」は本はページ、映像は上映時間。
