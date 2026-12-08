"""青空文庫の公開作品リストと data/items.json を照合する。

題名の前方一致＋著者名で照合し、data/research/aozora.json に書き出す。
題名が異なる版（例：論語→下村湖人『現代訳論語』）は EXTRA で指定する。

usage: python3 -I scripts/check_aozora.py [--csv path/to/list_person_all_extended_utf8.csv]
"""
import argparse
import csv
import io
import json
import re
import unicodedata
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ITEMS = ROOT / "data" / "items.json"
OUT = ROOT / "data" / "research" / "aozora.json"
LIST_URL = "https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip"

# item id -> [(作品名の前方一致, 著者名の部分一致, 補足)]
EXTRA = {
    "論語": [("現代訳論語", "下村", "下村湖人による現代語訳")],
    "水滸伝": [("新・水滸伝", "吉川", "吉川英治による翻案（未完）")],
    "モルグ街の殺人": [("モルグ街の殺人事件", "ポー", None)],
}
# 著者名の表記ゆれ
ALIAS = {"芥川龍之介": "芥川竜之介", "ヴィクトル・ユゴー": "ユゴー"}


def load_rows(path: str | None) -> list[dict]:
    if path:
        text = Path(path).read_text("utf-8-sig")
    else:
        req = urllib.request.Request(LIST_URL, headers={"User-Agent": "yomitai/0.1"})
        with urllib.request.urlopen(req, timeout=120) as r:
            zf = zipfile.ZipFile(io.BytesIO(r.read()))
        text = zf.read(zf.namelist()[0]).decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(text)))


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    return re.sub(r"[\s・＝=「」『』]", "", s)


def title_matches(work_title: str, prefix: str) -> bool:
    """同じ題名か、題名＋巻番号・括弧書き（例「細雪 01 上巻」「人間本性論（人性論）」）なら一致。"""
    w = unicodedata.normalize("NFKC", work_title)
    p = unicodedata.normalize("NFKC", prefix)
    if norm(w) == norm(p):
        return True
    return w.startswith(p) and w[len(p):len(p) + 1] in (" ", "(", "（")


def author_key(creator: str) -> str:
    name = ALIAS.get(creator, creator)
    name = re.split(r"[／/ 　]", name.strip())[0]
    if re.search(r"[ァ-ヶー]", name):
        return re.split(r"[・＝]", name)[-1]
    return name[:2]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    args = ap.parse_args()
    rows = load_rows(args.csv)
    items = [i for i in json.loads(ITEMS.read_text("utf-8")) if i["kind"] == "book"]
    out = {}
    for item in items:
        rules = [(item["title"], author_key(item.get("creator", "")), None)]
        rules += EXTRA.get(item["title"], [])
        works = {}
        for prefix, akey, label in rules:
            if not akey:
                continue
            for r in rows:
                if not title_matches(r["作品名"], prefix):
                    continue
                if r["役割フラグ"] != "著者" or akey not in r["姓"] + r["名"]:
                    continue
                w = works.setdefault(r["作品ID"], {
                    "title": (r["作品名"] + " " + r["副題"]).strip(),
                    "url": r["図書カードURL"],
                    "orthography": r["文字遣い種別"],
                    "author": r["姓"] + r["名"],
                    "translators": [],
                    "note": label,
                })
            for r in rows:  # 翻訳者を付ける
                if r["作品ID"] in works and r["役割フラグ"] == "翻訳者":
                    t = r["姓"] + r["名"]
                    if t not in works[r["作品ID"]]["translators"]:
                        works[r["作品ID"]]["translators"].append(t)
        if works:
            ordered = sorted(works.values(), key=lambda w: (w["orthography"] != "新字新仮名", w["title"]))
            # 同じ作品の旧字版・別入力版は1つにまとめる（新字新仮名を優先）
            unique = {}
            for w in ordered:
                unique.setdefault((w["title"], tuple(w["translators"])), w)
            ordered = sorted(unique.values(), key=lambda w: w["title"])
            out[item["id"]] = {"checkedAt": date.today().isoformat(), "works": ordered}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
    for iid, v in out.items():
        print(iid, [w["title"] for w in v["works"]])


if __name__ == "__main__":
    main()
