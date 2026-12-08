"""data/tmdb_ids.json の作品について、TMDB から日本語のあらすじと日本の配信状況を取ってくる → .cache/tmdb.json

使い方: python3 -I scripts/fetch_tmdb.py [--max-age 日数（既定7）]
- キャッシュはリポジトリに入れない（.gitignore）。GitHub Actions では actions/cache で持ち越す。
- 取得から max-age 日を過ぎたものだけ取り直す。TMDB の条件により、6か月を超えたものは使わない（build_catalog.py 側で捨てる）。
- 配信情報（watch/providers）は JustWatch のデータ。表示するときは JustWatch を出典として示す。
- キーが無いときは何もしない（ビルドは止めない）。
"""
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tmdb  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "tmdb.json"
CATS = ("flatrate", "free", "ads", "rent", "buy")


def main() -> None:
    if not tmdb.key():
        print("TMDB_API_KEY が無いので、TMDB の取得を飛ばします")
        return
    max_age = int(sys.argv[sys.argv.index("--max-age") + 1]) if "--max-age" in sys.argv else 7
    ids = json.loads((ROOT / "data" / "tmdb_ids.json").read_text("utf-8"))
    cache = json.loads(CACHE.read_text("utf-8")) if CACHE.exists() else {}
    now = dt.datetime.now(dt.timezone.utc)
    stale = []
    for item_id, ref in ids.items():
        c = cache.get(item_id)
        fresh = c and c["type"] == ref["type"] and c["id"] == ref["id"] and "runtime" in c and \
            now - dt.datetime.fromisoformat(c["fetchedAt"]) < dt.timedelta(days=max_age)
        if not fresh:
            stale.append(item_id)
    for k in set(cache) - set(ids):
        del cache[k]
    print(f"TMDB: {len(ids)} 件中 {len(stale)} 件を取得します", flush=True)
    CACHE.parent.mkdir(exist_ok=True)
    for n, item_id in enumerate(stale, 1):
        ref = ids[item_id]
        d = tmdb.get(f'/{ref["type"]}/{ref["id"]}', language="ja-JP", append_to_response="watch/providers")
        if d is None:
            print(f"  見つからない: {item_id} {ref}", flush=True)
            continue
        overview, lang = (d.get("overview") or "").strip(), "ja"
        if not overview:  # 日本語のあらすじが無いときだけ英語を取る
            en = tmdb.get(f'/{ref["type"]}/{ref["id"]}', language="en-US") or {}
            overview, lang = (en.get("overview") or "").strip(), "en"
        jp = (d.get("watch/providers") or {}).get("results", {}).get("JP", {})
        cache[item_id] = {
            "type": ref["type"], "id": ref["id"], "fetchedAt": now.isoformat(timespec="seconds"),
            "overview": overview, "overviewLang": lang if overview else None,
            "runtime": d.get("runtime") or None,  # 映画の上映時間（分）
            "episodes": d.get("number_of_episodes") or None,  # テレビの話数
            "watchLink": jp.get("link"),
            "providers": {cat: [p["provider_name"] for p in sorted(jp.get(cat, []), key=lambda p: p.get("display_priority", 99))]
                          for cat in CATS if jp.get(cat)},
        }
        if n % 25 == 0 or n == len(stale):
            CACHE.write_text(json.dumps(cache, ensure_ascii=False), "utf-8")
            print(f"  {n}/{len(stale)}", flush=True)
    CACHE.write_text(json.dumps(cache, ensure_ascii=False), "utf-8")


if __name__ == "__main__":
    main()
