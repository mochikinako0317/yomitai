"""TMDB API の小さな窓口。キーは環境変数 TMDB_API_KEY か .env から読む（ログには出さない）。

TMDB の利用条件（https://www.themoviedb.org/api-terms-of-use）:
- 非商用のみ。ロゴと所定の注記を表示する。取得したデータは6か月を超えて保持しない。
- 配信情報（watch/providers）は JustWatch のデータなので、出典として JustWatch を表示する。
間隔を空けて1件ずつ問い合わせ、429 が返ったら待つ。
"""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://api.themoviedb.org/3"
INTERVAL = 0.5  # 公表されている上限（毎秒40件程度）よりずっと遅くする
UA = "yomitai-catalog/0.1 (personal, non-commercial)"
_last = 0.0


def key() -> str:
    k = os.environ.get("TMDB_API_KEY", "").strip()
    if not k and (ROOT / ".env").exists():
        for line in (ROOT / ".env").read_text("utf-8").splitlines():
            if line.startswith("TMDB_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"').strip("'")
    return k


def get(path: str, **params) -> dict | None:
    """GET して JSON を返す。404 は None。"""
    global _last
    k = key()
    if not k:
        raise RuntimeError("TMDB_API_KEY がありません")
    url = f"{API}{path}?" + urllib.parse.urlencode({**params, "api_key": k})
    for attempt in range(6):
        wait = INTERVAL - (time.time() - _last)
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                _last = time.time()
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            _last = time.time()
            if e.code == 404:
                return None
            if e.code == 429:
                time.sleep(int(e.headers.get("Retry-After") or 10) + 1)
                continue
            print(f"  TMDB {path}: HTTP {e.code}（再試行 {attempt}）", flush=True)
        except Exception as e:  # noqa: BLE001  （URL にキーが入るので例外の中身は出さない）
            print(f"  TMDB {path}: {type(e).__name__}（再試行 {attempt}）", flush=True)
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"TMDB に繋がりません: {path}")
