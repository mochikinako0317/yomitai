"""data/tmdb_additions.json に従い、TMDB の作品 ID で項目を補う・追加する（items.json と tmdb_ids.json を書き換える）。

保存するのは題名・監督・公開年・ジャンルといった作品の基本情報と ID だけ。あらすじや配信情報は
fetch_tmdb.py がビルド時に取りに行く（TMDB の文章をリポジトリに置かないため）。
監督名は、作品の Wikidata 項目から日本語名を引く（無ければ TMDB の表記）。
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import import_films as wd  # noqa: E402
import tmdb  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
GENRES = {"履歴": "歴史", "サイエンスフィクション": "SF", "SF": "SF", "スリラー": "サスペンス", "ロマンス": "恋愛", "アドベンチャー": "冒険",
          "アクション＆アドベンチャー": "アクション", "Sci-Fi & Fantasy": "SF", "War & Politics": "戦争", "Action & Adventure": "アクション"}
DROP = {"アニメーション", "テレビ映画", "Kids", "News", "Reality", "Soap", "Talk", "ファミリー"}
PREFIX = {"film": "f", "drama": "d", "anime": "a"}


def fetch(typ: str, tid: int) -> dict:
    d = tmdb.get(f"/{typ}/{tid}", language="ja-JP", append_to_response="credits,external_ids") or {}
    date = d.get("release_date") or d.get("first_air_date") or ""
    animation = any(g["id"] == 16 for g in d.get("genres", []))
    genres = []
    for g in d.get("genres", []):
        n = GENRES.get(g["name"], g["name"])
        if n not in DROP and n not in genres and not re.search(r"[A-Za-z]{4,}", n):
            genres.append(n)
    if typ == "movie":
        people = [c["name"] for c in d.get("credits", {}).get("crew", []) if c.get("job") == "Director"]
    else:
        people = [c["name"] for c in d.get("created_by", [])]
    return {"title": d.get("title") or d.get("name") or "", "year": int(date[:4]) if date[:4].isdigit() else None,
            "date": date, "genres": genres[:3], "people": people[:2], "qid": (d.get("external_ids") or {}).get("wikidata_id"),
            "kind": "anime" if animation else ("film" if typ == "movie" else "drama")}


def main() -> None:
    spec = json.loads((DATA / "tmdb_additions.json").read_text("utf-8"))
    items = json.loads((DATA / "items.json").read_text("utf-8"))
    ids = json.loads((DATA / "tmdb_ids.json").read_text("utf-8"))
    by_id = {i["id"]: i for i in items}
    have = {(v["type"], v["id"]): k for k, v in ids.items()}

    for k in spec.get("unlink", []):
        ids.pop(k, None)

    def done(kind, k, v) -> bool:  # 前回までに済んだものは取り直さない
        if kind == "fill":
            same = ids.get(k, {}).get("type") == v["type"] and ids.get(k, {}).get("id") == v["id"]
            return same and "未確認" not in by_id[k].get("note", "")
        return (v["type"], v["id"]) in have

    jobs = [("fill", k, v) for k, v in spec.get("fill", {}).items()] + [("add", None, v) for v in spec.get("add", [])]
    jobs = [j for j in jobs if not done(*j)]
    got = {}
    for n, (_, _, v) in enumerate(jobs, 1):
        key = (v["type"], v["id"])
        if key not in got:
            got[key] = fetch(*key)
            print(f"[{n}/{len(jobs)}] {got[key]['title']} ({got[key]['year']})", flush=True)

    # 監督・制作者の日本語名を Wikidata から引く
    qids = sorted({g["qid"] for g in got.values() if g["qid"]})
    ents = wd.entities(qids) if qids else {}
    labels_path = DATA / "research" / "wikidata_labels.json"
    labels = json.loads(labels_path.read_text("utf-8")) if labels_path.exists() else {}
    need = sorted({p for q in qids for p in wd.claim_ids(ents.get(q, {}), "P57") + wd.claim_ids(ents.get(q, {}), "P170")} - set(labels))
    if need:
        pe = wd.entities(need)
        for p in need:
            labels[p] = wd.label(pe.get(p, {}))
        labels_path.write_text(json.dumps(labels, ensure_ascii=False, indent=1), "utf-8")
    for g in got.values():
        e = ents.get(g["qid"] or "", {})
        ja = [re.sub(r"\s*\(.+?\)$", "", labels.get(p, "")) for p in (wd.claim_ids(e, "P57") or wd.claim_ids(e, "P170"))[:2]]
        ja = [x for x in ja if x]
        if ja and len(ja) >= len(g["people"][:1]):
            g["people"] = ja
        jawiki = e.get("sitelinks", {}).get("jawiki", {}).get("title")
        g["source"] = ({"label": "Wikipedia", "url": "https://ja.wikipedia.org/wiki/" + jawiki.replace(" ", "_")} if jawiki
                       else None)

    def memo_of(note: str) -> str:
        m = re.search(r"リスト作成時の配信メモ.*$", note or "")
        return m.group(0) if m else ""

    report = {"filled": [], "added": [], "duplicate": []}
    for kind, k, v in jobs:
        key = (v["type"], v["id"])
        g = got[key]
        if kind == "fill":
            it = by_id[k]
            unknown = "未確認" in it.get("note", "") or v.get("replace")
            if unknown:
                it["title"] = g["title"] or it["title"]
                it["creator"] = "、".join(g["people"])
                it["genres"] = g["genres"] or it["genres"]
                it["kind"] = v.get("kind", it["kind"])
                if v.get("replace"):
                    it.pop("wikidata", None)
                if g["qid"]:
                    it["wikidata"] = g["qid"]
                it.pop("source", None)
                if g["source"]:
                    it["source"] = g["source"]
                it["note"] = "。".join(x for x in [g["year"] and f'{g["year"]}年', memo_of(it.get("note", ""))] if x)
            if "kind" in v:
                it["kind"] = v["kind"]
            ids[k] = {"type": v["type"], "id": v["id"], "via": "manual"}
            have[key] = k
            report["filled"].append(f'{k} {it["title"]}')
            continue
        if key in have:
            report["duplicate"].append(f'{g["title"]}（{v.get("group") or v.get("note", "")}）→ 登録済み {have[key]} {by_id[have[key]]["title"]}')
            continue
        upcoming = g["date"] and g["date"] > "2026-12-08"
        when = f'{g["date"][:4]}年{int(g["date"][5:7])}月公開予定' if upcoming else (g["year"] and f'{g["year"]}年')
        item = {"kind": g["kind"], "title": v.get("title") or g["title"], "creator": "、".join(g["people"]), "genres": g["genres"]}
        if g["qid"]:
            item["wikidata"] = g["qid"]
        if g["source"]:
            item["source"] = g["source"]
        item["note"] = "。".join(x for x in [when, v.get("group"), v.get("note")] if x)
        pre = PREFIX[item["kind"]]
        n = max(int(i["id"][1:]) for i in items if i["id"].startswith(pre)) + 1
        item = {"id": f"{pre}{n:03d}", **item}
        items.append(item)
        by_id[item["id"]] = item
        ids[item["id"]] = {"type": v["type"], "id": v["id"], "via": "manual"}
        have[key] = item["id"]
        report["added"].append(f'{item["id"]} {item["title"]}（{item["note"]}）')

    (DATA / "items.json").write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", "utf-8")
    (DATA / "tmdb_ids.json").write_text(json.dumps(ids, ensure_ascii=False, indent=1), "utf-8")
    (DATA / "research" / "tmdb_add_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), "utf-8")
    print(f"補完 {len(report['filled'])}・追加 {len(report['added'])}・登録済み {len(report['duplicate'])}")
    for d in report["duplicate"]:
        print("  登録済み:", d)


if __name__ == "__main__":
    main()
