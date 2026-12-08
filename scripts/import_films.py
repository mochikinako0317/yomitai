"""IWantToWatchFilms.txt を読み、各行を Wikidata で特定する（ゆっくり・途中再開可）。

使い方: python3 -I scripts/import_films.py <IWantToWatchFilms.txt>
結果:   data/research/films_wikidata.json（行ごとの候補と選んだ作品）

Wikidata のデータは CC0。API には1秒以上の間隔を空けて問い合わせる。
"""
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "research" / "films_wikidata.json"
API = "https://www.wikidata.org/w/api.php"
UA = "yomitai-catalog/0.1 (personal, non-commercial; slow)"
INTERVAL = 2.5

# 作品の種類（P31）。映像作品として扱うもの。
FILM = {"Q11424", "Q29168811", "Q1261214", "Q24856", "Q4765080", "Q202866", "Q24862", "Q229390", "Q17517379", "Q506240", "Q20650540", "Q226730", "Q24869", "Q93204", "Q1257444", "Q117467246", "Q100269041", "Q130232"}
SERIES = {"Q5398426", "Q63952888", "Q581714", "Q1259759", "Q526877", "Q21191270", "Q15416", "Q117467240", "Q1366112", "Q7725310", "Q196600", "Q1569167", "Q21664088", "Q17489659", "Q113671041", "Q98809813"}
ANIME = {"Q63952888", "Q20650540", "Q202866", "Q581714", "Q1107", "Q29168811"}
GAME = {"Q7889"}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s).lower()
    return re.sub(r"[\s・･\-‐–—:：/／!！?？、。,.・'\"“”「」『』（）()〜~…]", "", s)


def parse(path: Path) -> list[dict]:
    """見出し【…】や [..] を配信メモとして各行に付ける。"""
    rows, memo, seen = [], "", set()
    for raw in path.read_text("utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.fullmatch(r"[【\[](.+?)[】\]]", line)
        if m:
            memo = m.group(1)
            continue
        rental = bool(re.search(r"[(（](rental|レンタル)[)）]", line, re.I))
        title = re.sub(r"[(（](rental|レンタル)[)）]", "", line, flags=re.I).strip(" 、,")
        key = norm(title)
        if key in seen:
            continue
        seen.add(key)
        rows.append({"line": line, "title": title, "memo": memo, "rental": rental})
    return rows


last = 0.0


def call(params: dict) -> dict:
    global last
    wait = INTERVAL - (time.time() - last)
    if wait > 0:
        time.sleep(wait)
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json"})
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                last = time.time()
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print("  retry", attempt, e, flush=True)
            time.sleep(60 * (attempt + 1))
    raise RuntimeError("Wikidata に繋がりません")


def entities(ids: list[str]) -> dict:
    out = {}
    for i in range(0, len(ids), 50):
        r = call({"action": "wbgetentities", "ids": "|".join(ids[i:i + 50]), "props": "labels|aliases|claims|sitelinks", "languages": "ja|en"})
        out.update(r.get("entities", {}))
    return out


def claim_ids(ent: dict, prop: str) -> list[str]:
    out = []
    for c in ent.get("claims", {}).get(prop, []):
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(v, dict) and "id" in v:
            out.append(v["id"])
    return out


def year(ent: dict) -> int | None:
    years = []
    for c in ent.get("claims", {}).get("P577", []):
        t = c.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("time", "")
        m = re.match(r"\+(\d{4})", t)
        if m:
            years.append(int(m.group(1)))
    return min(years) if years else None


def label(ent: dict, lang="ja") -> str:
    l = ent.get("labels", {})
    return (l.get(lang) or l.get("en") or {}).get("value", "")


def main() -> None:
    rows = parse(Path(sys.argv[1]))
    done = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}
    print(f"{len(rows)} 行（済 {len(done)}）", flush=True)
    for n, row in enumerate(rows, 1):
        if row["line"] in done:
            continue
        hits = call({"action": "wbsearchentities", "search": row["title"], "language": "ja", "uselang": "ja", "type": "item", "limit": 10}).get("search", [])
        ids = [h["id"] for h in hits]
        ents = entities(ids) if ids else {}
        q = norm(row["title"])
        cands = []
        for qid in ids:
            e = ents.get(qid, {})
            p31 = set(claim_ids(e, "P31"))
            kind = "game" if p31 & GAME else "anime" if p31 & ANIME else "series" if p31 & SERIES else "film" if p31 & FILM else None
            if not kind and claim_ids(e, "P57"):  # 種類が細かく分かれていても、監督がいれば映像作品とみなす
                kind = "film"
            if not kind:
                continue
            names = [label(e), label(e, "en")] + [a["value"] for lang in ("ja", "en") for a in e.get("aliases", {}).get(lang, [])]
            exact = any(norm(x) == q for x in names if x)
            part = any(q and (q in norm(x) or norm(x) in q) for x in names if x and len(norm(x)) >= 2)
            cands.append({
                "qid": qid, "label": label(e), "en": label(e, "en"), "kind": kind, "p31": sorted(p31),
                "year": year(e), "directors": claim_ids(e, "P57"), "creators": claim_ids(e, "P170") + claim_ids(e, "P178"),
                "genres": claim_ids(e, "P136")[:4], "jawiki": e.get("sitelinks", {}).get("jawiki", {}).get("title"),
                "sitelinks": len(e.get("sitelinks", {})), "exact": exact, "part": part,
            })
        cands.sort(key=lambda c: (c["exact"], c["part"], c["sitelinks"]), reverse=True)
        done[row["line"]] = {**row, "cands": cands[:5]}
        top = cands[0] if cands else None
        print(f"[{n}/{len(rows)}] {row['title']} → {top['label'] + ' ' + str(top['year']) if top else '（候補なし）'}", flush=True)
        if n % 10 == 0:
            OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1), "utf-8")
    OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1), "utf-8")
    print("完了", flush=True)


if __name__ == "__main__":
    main()
