"""films_wikidata.json（と手動の判定 data/films_manual.json）から映像作品を items.json に追加する。

使い方: python3 -I scripts/build_films.py [--dry-run]
- 候補の題名が行と一致した作品は自動で採用する。
- data/films_manual.json に {行: "Q123"}（この作品にする）/ {行: {"skip": "理由"}}（登録しない）/
  {行: {"title": ..., "kind": ..., "note": ...}}（Wikidata に無いので手で登録）を書くと、それに従う。
- どれにも当てはまらない行は data/research/films_unresolved.json に書き出す。
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import import_films as wd  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
LABELS = DATA / "research" / "wikidata_labels.json"

KIND = {"film": "film", "anime": "anime", "series": "drama", "game": "game"}
PREFIX = {"film": "f", "drama": "d", "anime": "a", "game": "g", "book": "b", "manga": "m"}
DROP_GENRES = {"アダルト", "SFアニメ及びSF漫画", "フラッシュバック", "テレビドラマシリーズ", "自主", "LGBT関連", "白黒", "子供向け"}
GENRE_MAP = {"ミステリ": "ミステリー", "アニメ": None, "サイエンス・フィクション": "SF", "サイエンスフィクション": "SF", "空想科学": "SF", "ドラマ": "ドラマ", "スリラー": "サスペンス",
             "サイコスリラー": "サスペンス", "犯罪": "犯罪", "クライム": "犯罪", "伝記": "伝記", "歴史": "歴史", "戦争": "戦争"}


def genre_name(label: str) -> str | None:
    g = re.sub(r"(TVシリーズ|テレビシリーズ|・?テレビジョン・シリーズ|テレビ番組シリーズ|・シリーズ|映画|テレビドラマ|テレビ番組|ドラマ作品|作品|アニメーション|アニメ)$", "", label).strip()
    if not g or g in DROP_GENRES or re.search(r"[a-zA-Z]{4,}", g):
        return None
    g = g.strip("・")
    return GENRE_MAP.get(g, g)


def main() -> None:
    dry = "--dry-run" in sys.argv
    rows = json.loads((DATA / "research" / "films_wikidata.json").read_text("utf-8"))
    manual = json.loads((DATA / "films_manual.json").read_text("utf-8")) if (DATA / "films_manual.json").exists() else {}
    items = json.loads((DATA / "items.json").read_text("utf-8"))
    labels = json.loads(LABELS.read_text("utf-8")) if LABELS.exists() else {}

    # 候補外の作品をまとめて引く（1件ずつ問い合わせない）
    extra_ids = sorted({m for line, m in manual.items() if isinstance(m, str) and line in rows
                        and m not in {c["qid"] for c in rows[line]["cands"]}})
    extra = wd.entities(extra_ids) if extra_ids else {}

    chosen, unresolved, skipped = [], {}, {}
    for line, row in rows.items():
        m = manual.get(line)
        cands = {c["qid"]: c for c in row["cands"]}
        if isinstance(m, dict) and "skip" in m:
            skipped[line] = m["skip"]
            continue
        if isinstance(m, dict) and "qid" in m:  # 作品は合っているが種類を直すとき
            c = {**cands[m["qid"]], "kind": m["kind"]}
            chosen.append((row, c, None))
            continue
        if isinstance(m, dict):
            chosen.append((row, None, m))
            continue
        if isinstance(m, str):
            c = cands.get(m)
            if not c:  # 候補外の作品を指定したとき
                e = extra[m]
                p31 = set(wd.claim_ids(e, "P31"))
                if not (p31 & (wd.FILM | wd.SERIES | wd.ANIME | wd.GAME)) and not wd.claim_ids(e, "P57"):
                    print("  映像作品か要確認:", line, m, wd.label(e), sorted(p31))
                c = {"qid": m, "label": wd.label(e), "en": wd.label(e, "en"), "year": wd.year(e), "directors": wd.claim_ids(e, "P57"),
                     "creators": wd.claim_ids(e, "P170") + wd.claim_ids(e, "P178"), "genres": wd.claim_ids(e, "P136")[:4],
                     "jawiki": e.get("sitelinks", {}).get("jawiki", {}).get("title"),
                     "kind": "game" if set(wd.claim_ids(e, "P31")) & wd.GAME else "anime" if set(wd.claim_ids(e, "P31")) & wd.ANIME
                     else "series" if set(wd.claim_ids(e, "P31")) & wd.SERIES else "film"}
            chosen.append((row, c, None))
            continue
        top = row["cands"][0] if row["cands"] else None
        exacts = [c for c in row["cands"] if c["exact"]]
        if top and top["exact"] and len(exacts) == 1:
            chosen.append((row, top, None))
        else:
            unresolved[line] = [f'{c["qid"]} {c["label"]} / {c["en"]} ({c["year"]}, {c["kind"]}, links={c["sitelinks"]}{", 一致" if c["exact"] else ""})' for c in row["cands"]]

    # 監督・ジャンルの名前を引く（キャッシュ）
    need = sorted({q for _, c, _ in chosen if c for q in c["directors"] + c["creators"][:2] + c["genres"]} - set(labels))
    if need and not dry:
        ents = wd.entities(need)
        for q in need:
            labels[q] = wd.label(ents.get(q, {}))
        LABELS.write_text(json.dumps(labels, ensure_ascii=False, indent=1), "utf-8")

    def norm(s: str) -> str:
        return wd.norm(unicodedata.normalize("NFKC", s))

    existing = {(norm(i["title"]), i["kind"]) for i in items}
    existing_q = {i.get("wikidata") for i in items if i.get("wikidata")}
    added, dup = [], []
    for row, c, m in chosen:
        if m:
            kind = m.get("kind", "film")
            item = {"kind": kind, "title": m["title"], "creator": m.get("creator", ""), "genres": m.get("genres", [])}
            note = m.get("note", "")
            if m.get("source"):
                item["source"] = m["source"]
        else:
            kind = KIND[c["kind"]]
            series = c["kind"] in ("series", "anime") and c["creators"]
            people = [re.sub(r"\s*\(.+?\)$", "", labels.get(q, "")) for q in (c["creators"][:2] if series else c["directors"] or c["creators"][:2])]
            genres = []
            for g in c["genres"]:
                n = genre_name(labels.get(g, ""))
                if n and n not in genres:
                    genres.append(n)
            item = {"kind": kind, "title": re.sub(r"\s*\((\d{4}年の)?(映画|テレビドラマ|アニメ)\)$", "", c["label"] or row["title"]), "creator": "、".join(p for p in people if p), "genres": genres[:3],
                    "wikidata": c["qid"]}
            if c.get("jawiki"):
                item["source"] = {"label": "Wikipedia", "url": "https://ja.wikipedia.org/wiki/" + c["jawiki"].replace(" ", "_")}
            note = f'{c["year"]}年' if c.get("year") else ""
        if item["kind"] == "game":  # 一覧の最後の見出しは映像の配信先なので、ゲームには付けない
            row = {**row, "memo": "", "rental": False}
        memo = "・".join(x for x in [row["memo"] and f'配信メモ：{row["memo"]}', row["rental"] and "レンタル"] if x)
        item["note"] = "。".join(x for x in [note, memo and f"リスト作成時の{memo}"] if x)
        if not item["note"]:
            del item["note"]
        key = (norm(item["title"]), item["kind"])
        if key in existing or (item.get("wikidata") and item["wikidata"] in existing_q):
            dup.append(f'{row["line"]} → {item["title"]}')
            continue
        existing.add(key)
        if item.get("wikidata"):
            existing_q.add(item["wikidata"])
        pre = PREFIX[item["kind"]]
        n = max([int(i["id"][1:]) for i in items if i["id"].startswith(pre)] or [0])
        items.append({"id": f"{pre}{n + 1:03d}", **item})
        added.append(item["title"])

    (DATA / "research" / "films_unresolved.json").write_text(json.dumps(unresolved, ensure_ascii=False, indent=1), "utf-8")
    print(f"採用 {len(added)}・重複 {len(dup)}・登録しない {len(skipped)}・未判定 {len(unresolved)}")
    for d in dup:
        print("  重複:", d)
    if not dry:
        (DATA / "items.json").write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
