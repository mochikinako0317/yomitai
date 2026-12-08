# よみたい

読みたい本・観たい作品を、スマホとPCで同じデータで管理する個人用アプリ。設計は [docs/DESIGN.md](docs/DESIGN.md)。

## 開発

```sh
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
```

Firebase の設定が無いときは、この端末（ブラウザ）だけに保存するローカルモードで動く。

## 作品データの更新

```sh
python3 -I scripts/check_aozora.py   # 青空文庫と照合 → data/research/aozora.json
python3 -I scripts/check_ndl.py      # NDL の公開範囲（ゆっくり実行、途中再開可）→ data/research/ndl.json
npm run catalog                      # public/catalog.json を作り直す（リポジトリには入れない。TMDB のキーがあれば先に scripts/fetch_tmdb.py）
```

作品の追加・修正は `data/items.json`、あらすじ・難易度・ページ数・配信先は `data/enrich.json` に書く。

## 公開までの手順（初回のみ）

1. [Firebase コンソール](https://console.firebase.google.com/)でプロジェクトを作る。
2. Authentication → ログイン方法 → **Google** を有効にする。
3. Firestore Database を作成し、ルールに `firestore.rules` の内容を貼り付けて公開する。
4. プロジェクトの設定 → マイアプリ → ウェブアプリを追加し、表示された `apiKey` などを控える。
5. GitHub にリポジトリを作って push する。
6. リポジトリの Settings → Secrets and variables → Actions → **Variables** に `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_AUTH_DOMAIN` / `VITE_FIREBASE_PROJECT_ID` / `VITE_FIREBASE_APP_ID` を登録する。
7. Settings → Pages → Source を **GitHub Actions** にする。
8. Firebase の Authentication → 設定 → 承認済みドメインに `<ユーザー名>.github.io` を追加する。

手元で同期を試すときは `.env.example` を `.env.local` にコピーして値を入れる。
