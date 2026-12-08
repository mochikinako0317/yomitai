"""国立国会図書館デジタルコレクションでの公開範囲を書籍ごとに調べる。

API への負荷を抑えるため、リクエスト間隔を長めに取り、429 のときは数分待つ。
途中で止めても data/research/ndl.json から再開できる。

usage: python3 -I scripts/check_ndl.py [--interval 8] [--max-pids 12]
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ITEMS = ROOT / "data" / "items.json"
OUT = ROOT / "data" / "research" / "ndl.json"
UA = {"User-Agent": "yomitai-reading-list/0.1 (personal use; slow crawl)"}
SEARCH = "https://ndlsearch.ndl.go.jp/api/opensearch?"
ITEM = "https://dl.ndl.go.jp/api/item/search/info:ndljp/pid/"


def creator_query(creator: str) -> str:
    """作者欄から検索用の名前を1つ取り出す（翻訳者や「監督：」は除く）。"""
    name = re.split(r"[／/ 　]", creator.strip())[0]
    if re.search(r"[ァ-ヶー・＝]", name):
        return re.split(r"[・＝]", name)[-1]
    return name


def title_query(title: str) -> str:
    return re.split(r"[ 　]", title)[0].strip("「」")


class Client:
    def __init__(self, interval: float):
        self.interval = interval
        self.last = 0.0

    def get(self, url: str) -> str | None:
        for attempt in range(6):
            wait = self.interval - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            try:
                req = urllib.request.Request(url, headers=UA)
                with urllib.request.urlopen(req, timeout=60) as r:
                    return r.read().decode("utf-8")
            except urllib.error.HTTPError as e:
                if e.code == 429 or e.code >= 500:
                    backoff = 300 * (attempt + 1)
                    print(f"  HTTP {e.code}: {backoff}s 待機", flush=True)
                    time.sleep(backoff)
                    continue
                print(f"  HTTP {e.code}: {url}", flush=True)
                return None
            except Exception as e:  # network hiccup
                print(f"  error {e!r}: 60s 待機", flush=True)
                time.sleep(60)
        return None


def check(client: Client, item: dict, max_pids: int) -> dict | None:
    params = {"title": title_query(item["title"]), "cnt": "500"}
    cq = creator_query(item.get("creator", ""))
    if cq:
        params["creator"] = cq
    xml = client.get(SEARCH + urllib.parse.urlencode(params))
    if xml is None:
        return None
    found = []
    for it in re.findall(r"<item>.*?</item>", xml, re.S):
        m = re.search(r'dcndl:NDLJP">info:ndljp/pid/(\d+)<', it)
        if not m:
            continue

        def tag(name: str) -> str | None:
            t = re.search(rf"<{name}>([^<]*)", it)
            return t.group(1) if t else None

        found.append({
            "pid": m.group(1),
            "title": tag("dc:title"),
            "volume": tag("dcndl:volume"),
            "issued": tag("dcterms:issued"),
            "publisher": tag("dc:publisher"),
            "creators": re.findall(r"<dc:creator>([^<]*)</dc:creator>", it),
        })
    seen, editions = set(), []
    for f in found:
        if f["pid"] in seen or len(editions) >= max_pids:
            continue
        seen.add(f["pid"])
        js = client.get(ITEM + f["pid"])
        try:
            f["rule"] = json.loads(js)["item"]["permission"]["rule"] if js else None
        except (ValueError, KeyError, TypeError):
            f["rule"] = None
        f["url"] = f"https://dl.ndl.go.jp/pid/{f['pid']}"
        editions.append(f)
    return {"checkedAt": date.today().isoformat(), "query": params,
            "digitalCount": len(found), "editions": editions}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--interval", type=float, default=8.0)
    ap.add_argument("--max-pids", type=int, default=12)
    args = ap.parse_args()
    items = [i for i in json.loads(ITEMS.read_text("utf-8")) if i["kind"] == "book"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}
    client = Client(args.interval)
    todo = [i for i in items if i["id"] not in out]
    print(f"{len(todo)} 件を確認します（済 {len(out)} 件）", flush=True)
    for n, item in enumerate(todo, 1):
        res = check(client, item, args.max_pids)
        if res is None:
            print(f"[{n}/{len(todo)}] {item['id']} {item['title']}: 失敗（次回再試行）", flush=True)
            continue
        out[item["id"]] = res
        OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
        rules = sorted({e["rule"] or "?" for e in res["editions"]})
        print(f"[{n}/{len(todo)}] {item['id']} {item['title']}: {res['digitalCount']}件 {rules}", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    sys.exit(main())
