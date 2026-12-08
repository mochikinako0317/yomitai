"""data/ 以下の作品情報と調査結果をまとめて public/catalog.json を作る。

usage: python3 -I scripts/build_catalog.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "public" / "catalog.json"

# NDL の permission.rule → 載せるかどうか
NDL_PUBLIC = {"internet"}
NDL_NOT_LISTED = {"ndl_only", "handicapped"}


def load(path: Path, default):
    return json.loads(path.read_text("utf-8")) if path.exists() else default


def aozora_access(res: dict) -> list[dict]:
    out = []
    for w in res["works"]:
        note = "、".join(t + "訳" for t in w["translators"]) or None
        if w.get("note"):
            note = w["note"] if not note else f"{note}／{w['note']}"
        out.append({"type": "aozora", "label": "青空文庫", "title": w["title"], "url": w["url"],
                    "free": True, "note": note, "checkedAt": res["checkedAt"]})
    return out


def ndl_access(res: dict, unknown: set) -> list[dict]:
    out = []
    for e in res["editions"]:
        rule = e.get("rule")
        if rule in NDL_NOT_LISTED or rule is None:
            continue
        edition = " ".join(x for x in (e.get("publisher"), e.get("issued"), e.get("volume")) if x)
        if rule in NDL_PUBLIC:
            out.append({"type": "ndl_internet", "label": "NDLデジタルコレクション", "url": e["url"],
                        "free": True, "note": edition, "checkedAt": res["checkedAt"]})
        else:
            unknown.add(rule)
            out.append({"type": "ndl_individual", "label": "NDL個人送信（要本登録）", "url": e["url"],
                        "free": True, "note": edition, "checkedAt": res["checkedAt"], "rule": rule})
    return out


TMDB_CACHE = ROOT / ".cache" / "tmdb.json"
TMDB_MAX_AGE_DAYS = 180  # TMDB の条件：6か月を超えて保持しない
WATCH = {"flatrate": ("見放題", False), "free": ("無料", True), "ads": ("広告つき無料", True), "rent": ("レンタル", False), "buy": ("購入", False)}
JUSTWATCH = {"label": "JustWatch", "url": "https://www.justwatch.com/jp"}


def tmdb_extra(c: dict) -> tuple[dict | None, list[dict]]:
    """TMDB のキャッシュ1件から、あらすじと「いま観られる場所」を作る。古すぎるものは使わない。"""
    import datetime as dt
    fetched = dt.datetime.fromisoformat(c["fetchedAt"])
    if dt.datetime.now(dt.timezone.utc) - fetched > dt.timedelta(days=TMDB_MAX_AGE_DAYS):
        return None, []
    page = f'https://www.themoviedb.org/{c["type"]}/{c["id"]}'
    synopsis = None
    if c.get("overview"):
        synopsis = {"text": c["overview"], "source": {"label": "TMDB" + ("（英語）" if c.get("overviewLang") == "en" else ""), "url": page}}
    access = []
    for cat, names in c.get("providers", {}).items():
        note, free = WATCH[cat]
        # 「Netflix Standard with Ads」のような広告つきプランは、元のサービスがあれば重ねて出さない
        names = [n for n in names if re.sub(r"\s+(Standard\s+)?with Ads$", "", n) == n or re.sub(r"\s+(Standard\s+)?with Ads$", "", n) not in names]
        for name in names:
            access.append({"type": "streaming", "label": name, "url": c.get("watchLink") or page, "free": free,
                           "note": note, "checkedAt": c["fetchedAt"][:10], "source": JUSTWATCH})
    return synopsis, access


def main() -> None:
    items = load(DATA / "items.json", [])
    aozora = load(DATA / "research" / "aozora.json", {})
    ndl = load(DATA / "research" / "ndl.json", {})
    enrich = load(DATA / "enrich.json", {})
    tmdb = load(TMDB_CACHE, {})
    unknown: set = set()
    catalog = []
    for item in items:
        it = dict(item)
        extra = enrich.get(it["id"], {})
        for key in ("synopsis", "difficulty", "pages", "volumes"):
            if key in extra:
                it[key] = extra[key]
        access = list(extra.get("access", []))
        if it["id"] in aozora:
            access += aozora_access(aozora[it["id"]])
        if it["id"] in ndl:
            access += ndl_access(ndl[it["id"]], unknown)
        if it["id"] in tmdb:
            synopsis, watch = tmdb_extra(tmdb[it["id"]])
            if synopsis and "synopsis" not in it:
                it["synopsis"] = synopsis
            if synopsis is not None or watch or tmdb[it["id"]].get("fetchedAt"):
                # TMDB（JustWatch）で確かめた日があれば、手で調べた古い配信情報より新しいものを使う
                access = [a for a in access if a.get("type") != "streaming"] + watch
            it["tmdbCheckedAt"] = tmdb[it["id"]]["fetchedAt"][:10]
            for key in ("runtime", "episodes"):
                if tmdb[it["id"]].get(key):
                    it[key] = tmdb[it["id"]][key]
        it["access"] = access
        catalog.append(it)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), "utf-8")
    free = sum(1 for c in catalog if any(a["free"] for a in c["access"]))
    print(f"{len(catalog)} 件（無料で読める {free} 件）→ {OUT.relative_to(ROOT)}")
    if unknown:
        print("未確認の NDL 公開範囲（個人送信として扱った）:", sorted(unknown))


if __name__ == "__main__":
    main()
