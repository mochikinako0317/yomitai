"""映像作品を TMDB の作品 ID に結び付ける → data/tmdb_ids.json（ID だけを保存し、TMDB の文章は置かない）。

使い方: python3 -I scripts/tmdb_ids.py
1. Wikidata の項目があれば、その TMDB ID（P4947 映画 / P4983 テレビ）を使う（50件ずつ、ゆっくり）。
2. 無ければ TMDB を題名で検索し、題名が一致して年も合う（または一致が1件だけの）ものを採る。
3. 決められなかったものは data/research/tmdb_unresolved.json に候補を書き出す。
data/tmdb_ids.json に手で書いた {"type", "id", "via": "manual"} は上書きしない。
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import import_films as wd  # noqa: E402
import tmdb  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
IDS = ROOT / "data" / "tmdb_ids.json"
UNRESOLVED = ROOT / "data" / "research" / "tmdb_unresolved.json"
VIDEO = {"film", "drama", "anime"}


def year_of(item: dict) -> int | None:
    m = re.match(r"(\d{4})年", item.get("note", ""))
    return int(m.group(1)) if m else None


def main() -> None:
    items = [i for i in json.loads((ROOT / "data" / "items.json").read_text("utf-8")) if i["kind"] in VIDEO]
    ids = json.loads(IDS.read_text("utf-8")) if IDS.exists() else {}
    todo = [i for i in items if i["id"] not in ids]
    print(f"映像 {len(items)} 件、未対応 {len(todo)} 件", flush=True)

    # 1. Wikidata
    qids = [i["wikidata"] for i in todo if i.get("wikidata")]
    ents = wd.entities(qids) if qids else {}
    for i in todo:
        e = ents.get(i.get("wikidata", ""), {})
        for prop, typ in (("P4947", "movie"), ("P4983", "tv")):
            v = [c["mainsnak"].get("datavalue", {}).get("value") for c in e.get("claims", {}).get(prop, [])]
            v = [x for x in v if x]
            if v:
                ids[i["id"]] = {"type": typ, "id": int(v[0]), "via": "wikidata"}
                break
    IDS.write_text(json.dumps(ids, ensure_ascii=False, indent=1), "utf-8")

    # 2. TMDB の検索
    unresolved = {}
    rest = [i for i in todo if i["id"] not in ids]
    for n, i in enumerate(rest, 1):
        title = re.sub(r"[（(].*?[)）]", "", i["title"]).strip() or i["title"]
        y = year_of(i)
        r = tmdb.get("/search/multi", query=title, language="ja-JP", include_adult="false") or {}
        hits = [h for h in r.get("results", []) if h.get("media_type") in ("movie", "tv")]
        q = wd.norm(title)

        def name(h):
            return h.get("title") or h.get("name") or ""

        def hy(h):
            d = h.get("release_date") or h.get("first_air_date") or ""
            return int(d[:4]) if d[:4].isdigit() else None

        exact = [h for h in hits if q in (wd.norm(name(h)), wd.norm(h.get("original_title") or h.get("original_name") or ""))]
        pick = None
        if y:
            near = [h for h in exact if hy(h) and abs(hy(h) - y) <= 1]
            pick = near[0] if len(near) == 1 else None
        elif len(exact) == 1:
            pick = exact[0]
        if pick:
            ids[i["id"]] = {"type": pick["media_type"], "id": pick["id"], "via": "search"}
            print(f"[{n}/{len(rest)}] {i['title']} → {name(pick)} ({hy(pick)})", flush=True)
        else:
            unresolved[i["id"]] = {"title": i["title"], "year": y, "creator": i.get("creator", ""),
                                   "cands": [f'{h["media_type"]}:{h["id"]} {name(h)} ({hy(h)}) pop={h.get("popularity", 0):.0f}' for h in hits[:6]]}
            print(f"[{n}/{len(rest)}] {i['title']} → 未決定（候補 {len(hits)}）", flush=True)
        if n % 20 == 0:
            IDS.write_text(json.dumps(ids, ensure_ascii=False, indent=1), "utf-8")
    IDS.write_text(json.dumps(ids, ensure_ascii=False, indent=1), "utf-8")
    UNRESOLVED.write_text(json.dumps(unresolved, ensure_ascii=False, indent=1), "utf-8")
    print(f"完了: ID {len(ids)} 件、未決定 {len(unresolved)} 件", flush=True)


if __name__ == "__main__":
    main()
