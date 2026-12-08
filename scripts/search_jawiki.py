"""Wikidata で見つからなかった行を、日本語版ウィキペディアの全文検索で探し直す（ゆっくり）。

使い方: python3 -I scripts/search_jawiki.py <行リスト.json>  → data/research/films_jawiki.json
行リストは [行, ...]。各行について「題名 映画」で検索し、上位3件の記事と Wikidata 項目を記録する。
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import import_films as wd  # noqa: E402

OUT = wd.ROOT / "data" / "research" / "films_jawiki.json"
JA = "https://ja.wikipedia.org/w/api.php"
last = 0.0


def ja(params: dict) -> dict:
    global last
    wait = wd.INTERVAL - (time.time() - last)
    if wait > 0:
        time.sleep(wait)
    url = JA + "?" + urllib.parse.urlencode({**params, "format": "json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": wd.UA}), timeout=40) as r:
                last = time.time()
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print("  retry", attempt, e, flush=True)
            time.sleep(60 * (attempt + 1))
    raise RuntimeError("Wikipedia に繋がりません")


def main() -> None:
    lines = json.loads(Path(sys.argv[1]).read_text("utf-8"))
    rows = json.loads((wd.ROOT / "data" / "research" / "films_wikidata.json").read_text("utf-8"))
    done = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}
    for n, line in enumerate(lines, 1):
        if line in done:
            continue
        title = rows[line]["title"]
        r = ja({"action": "query", "generator": "search", "gsrsearch": f"{title} 映画", "gsrlimit": 3,
                "prop": "pageprops", "ppprop": "wikibase_item"})
        pages = sorted(r.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 9))
        hits = [{"title": p["title"], "qid": p.get("pageprops", {}).get("wikibase_item")} for p in pages]
        done[line] = hits
        print(f"[{n}/{len(lines)}] {title} → {' / '.join(h['title'] for h in hits)}", flush=True)
        OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1), "utf-8")
    print("完了", flush=True)


if __name__ == "__main__":
    main()
