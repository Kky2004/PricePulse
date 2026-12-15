"""
Turns downloaded photos into the site's images, and keeps the credits in step.

    python frontend/scripts/images.py --dry-run     # show which file goes to which row
    python frontend/scripts/images.py               # convert, then write manifest + credits
    python frontend/scripts/images.py --assign "IMG_0042.jpg=products/apple-iphone-15-128-gb-black.webp"

Needs Pillow (pip install Pillow). It is a one-off tool, not part of the app's
build, so Pillow is not a project dependency.

Reads   frontend/public/images/image-sources.csv  (or --sheet, .csv or .xlsx)
        frontend/public/images/_incoming/         (any names; jpg, png, webp)
Writes  frontend/public/images/<Save as>          (WebP; originals are left in _incoming)
        frontend/src/images/manifest.ts           (which photos exist, for the frontend)
        frontend/public/images/CREDITS.md         (from the Credit column; nothing invented)

Products are fitted inside 800 x 800 on white (never cropped). Categories are
cropped from the centre to 600 x 450. Each file aims for under 80 KB.
"""
from __future__ import annotations

import argparse
import csv
import io
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Pillow is not installed. Run: pip install Pillow")

ROOT = Path(__file__).resolve().parents[1]  # frontend/
IMAGES = ROOT / "public" / "images"
INCOMING = IMAGES / "_incoming"
MANIFEST = ROOT / "src" / "images" / "manifest.ts"
CREDITS = IMAGES / "CREDITS.md"
SOURCES = (".jpg", ".jpeg", ".png", ".webp")
SIZES = {"products": (800, 800), "categories": (600, 450)}
MAX_BYTES = 80 * 1024


def slugify(text: str) -> str:
    """Same rule as the frontend's imageSlug and the server's slugify."""
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


# ---------------------------------------------------------------- the sheet

def read_xlsx(path: Path) -> list[list[str]]:
    """First worksheet of an .xlsx, using only the standard library."""
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
                shared.append("".join(t.text or "" for t in si.iter(f"{{{ns['m']}}}t")))
        sheet = sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n))[0]
        rows = []
        for row in ET.fromstring(z.read(sheet)).iter(f"{{{ns['m']}}}row"):
            cells = {}
            for c in row.findall("m:c", ns):
                col = re.match(r"[A-Z]+", c.get("r")).group()
                v = c.find("m:v", ns)
                if c.get("t") == "s":
                    cells[col] = shared[int(v.text)]
                elif c.get("t") == "inlineStr":
                    cells[col] = "".join(t.text or "" for t in c.iter(f"{{{ns['m']}}}t"))
                else:
                    cells[col] = v.text if v is not None else ""
            width = max((ord(k[-1]) - 64 for k in cells), default=0)
            rows.append([cells.get(chr(65 + i), "") for i in range(width)])
        return rows


def read_sheet(path: Path) -> list[dict]:
    # Decide by content, not name: an .xlsx renamed to .csv is still a zip file.
    if path.read_bytes()[:4] == b"PK\x03\x04":
        raw = read_xlsx(path)
    else:
        data = path.read_bytes()
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            # Excel's plain "CSV" saves in the Windows code page, not UTF-8.
            text = data.decode("cp1252", errors="replace")
        raw = list(csv.reader(io.StringIO(text)))
    # The header is the first row that starts with "Type" (a note may sit above it).
    start = next(i for i, r in enumerate(raw) if r and r[0].strip() == "Type")
    header = [h.strip() for h in raw[start]]
    credit_col = next(h for h in header if h.lower().startswith("credit"))
    rows = []
    for r in raw[start + 1:]:
        if not any(c.strip() for c in r):
            continue
        d = dict(zip(header, [c.strip() for c in r] + [""] * (len(header) - len(r))))
        rows.append({
            "type": d["Type"], "category": d["Category"], "product": d["Product"],
            "save_as": d["Save as"].replace("\\", "/"), "credit": d[credit_col],
        })
    return rows


def check_sheet(rows: list[dict]) -> list[str]:
    problems, seen = [], {}
    for r in rows:
        m = re.fullmatch(r"(products|categories)/([a-z0-9-]+)\.webp", r["save_as"])
        if not m:
            problems.append(f"'{r['product']}': Save as '{r['save_as']}' is not products/<slug>.webp or categories/<slug>.webp")
        elif r["type"] == "Category" and m.group(2) != slugify(r["category"]):
            problems.append(f"category '{r['category']}': Save as should be categories/{slugify(r['category'])}.webp")
        if r["save_as"] in seen:
            problems.append(f"'{r['save_as']}' is used by two rows: '{seen[r['save_as']]}' and '{r['product']}'")
        seen[r["save_as"]] = r["product"]
    return problems


# ---------------------------------------------------------------- matching

def keys_for(row: dict) -> list[str]:
    keys = [Path(row["save_as"]).stem, slugify(row["product"])]
    if row["type"] == "Category":
        keys.append(slugify(row["category"]))
    return keys


def match(files: list[Path], rows: list[dict], assigned: dict[str, str]) -> tuple[dict, list[str]]:
    """file -> row, plus questions for files that couldn't be placed for certain."""
    by_save = {r["save_as"]: r for r in rows}
    out, questions = {}, []
    for f in files:
        if f.name in assigned:
            target = assigned[f.name]
            if target not in by_save:
                questions.append(f"{f.name}: --assign target '{target}' is not a 'Save as' in the sheet")
            else:
                out[f] = by_save[target]
            continue
        name = slugify(f.stem)
        tokens = set(name.split("-"))
        exact = [r for r in rows if name in keys_for(r)]
        if len(exact) == 1:
            out[f] = exact[0]
            continue
        # Every word of the file name appears in the row's name. One-word names
        # ("laptop") are too vague to trust, so they only ever match exactly.
        loose = [r for r in rows if len(tokens) > 1 and any(tokens <= set(k.split("-")) for k in keys_for(r))]
        if len(loose) == 1 and not exact:
            out[f] = loose[0]
        else:
            # For the question, also show rows a one-word name could mean.
            options = exact or loose or [r for r in rows if any(tokens <= set(k.split("-")) for k in keys_for(r))]
            hint = ", ".join(r["save_as"] for r in options[:5]) if options else "no row matches its name"
            questions.append(f"{f.name}: which row? ({hint})")
    # Two files for one row: keep neither, ask.
    targets: dict[str, list[Path]] = {}
    for f, r in out.items():
        targets.setdefault(r["save_as"], []).append(f)
    for target, fs in targets.items():
        if len(fs) > 1:
            questions.append(f"{', '.join(f.name for f in fs)}: all match {target}; which one?")
            for f in fs:
                del out[f]
    return out, questions


# ---------------------------------------------------------------- converting

def flatten(img: Image.Image) -> Image.Image:
    """Corrects phone-camera rotation and puts transparency on white."""
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, "white")
        bg.paste(img, mask=img.getchannel("A"))
        return bg
    return img.convert("RGB")


def convert(src: Path, dest: Path, kind: str) -> tuple[int, int, list[str]]:
    w, h = SIZES[kind]
    notes = []
    with Image.open(src) as opened:
        img = flatten(opened)
    if img.width < w and img.height < h:
        notes.append(f"source is only {img.width} x {img.height}, so it is enlarged and may look soft")
    if kind == "products":
        fitted = ImageOps.contain(img, (w, h), Image.LANCZOS)  # whole product, no crop
        out = Image.new("RGB", (w, h), "white")
        out.paste(fitted, ((w - fitted.width) // 2, (h - fitted.height) // 2))
    else:
        out = ImageOps.fit(img, (w, h), Image.LANCZOS, centering=(0.5, 0.5))
    dest.parent.mkdir(parents=True, exist_ok=True)
    quality = 82
    while True:
        buf = io.BytesIO()
        out.save(buf, "WEBP", quality=quality, method=6)
        if buf.tell() <= MAX_BYTES or quality <= 40:
            break
        quality -= 6
    if buf.tell() > MAX_BYTES:
        notes.append(f"still {buf.tell() // 1024} KB at quality {quality}")
    dest.write_bytes(buf.getvalue())
    return buf.tell(), quality, notes


# ---------------------------------------------------------------- outputs

def present(row: dict) -> bool:
    return (IMAGES / row["save_as"]).is_file()


def write_manifest() -> None:
    def stems(folder: str) -> list[str]:
        return sorted(p.stem for p in (IMAGES / folder).glob("*.webp") if re.fullmatch(r"[a-z0-9-]+", p.stem))
    lines = [
        "// Generated by frontend/scripts/images.py from the files in public/images/.",
        "// Do not edit by hand: run `python frontend/scripts/images.py` after adding photos.",
        f"export const PRODUCT_IMAGES: readonly string[] = {fmt(stems('products'))};",
        f"export const CATEGORY_IMAGES: readonly string[] = {fmt(stems('categories'))};",
        "",
    ]
    MANIFEST.write_text("\n".join(lines), encoding="utf-8")


def fmt(items: list[str]) -> str:
    if not items:
        return "[]"
    return "[\n" + "".join(f"  '{s}',\n" for s in items) + "]"


def cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ").strip()


def parse_credit(credit: str) -> tuple[str, str, str]:
    """'Author, Licence, https://link' -> parts. Anything unclear is kept as written."""
    m = re.search(r"https?://\S+", credit)
    link = m.group(0).rstrip(".,;)") if m else ""
    rest = [p.strip() for p in (credit.replace(m.group(0), "") if m else credit).split(",") if p.strip()]
    author = rest[0] if rest else ""
    licence = ", ".join(rest[1:])
    return author, licence, link


def write_credits(rows: list[dict]) -> None:
    out = [
        "# Image credits",
        "",
        "Generated from the Credit column of `image-sources.csv` by `frontend/scripts/images.py`.",
        "Every image is stored here (no hotlinking). Product photos and store logos are not",
        "copied from store websites.",
        "",
    ]
    credited = [r for r in rows if r["credit"]]
    groups: dict[str, list[dict]] = {}
    for r in credited:
        groups.setdefault("Category photos" if r["type"] == "Category" else (r["category"] if r["category"] not in ("", "(none)") else "No category"), []).append(r)
    order = sorted(groups, key=lambda g: (g == "No category", g != "Category photos", g))
    for g in order:
        out += [f"## {g}", "", "| Image | Author | Licence | Source |", "|---|---|---|---|"]
        for r in groups[g]:
            author, licence, link = parse_credit(r["credit"])
            out.append(f"| {cell(r['product'])} | {cell(author)} | {cell(licence)} | {f'<{link}>' if link else ''} |")
        out.append("")
    missing = [r for r in rows if not r["credit"]]
    if missing:
        out += ["## Missing credit", "", "These rows have no credit yet. Add one before the photo goes live.", ""]
        out += [f"- {cell(r['product'])} (`{r['save_as']}`){' — image present' if present(r) else ''}" for r in missing]
        out.append("")
    CREDITS.write_text("\n".join(out), encoding="utf-8")


def report(rows: list[dict]) -> str:
    lines = ["| Type | Category | Product | Save as | Image | Credit |", "|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['type']} | {cell(r['category'])} | {cell(r['product'])} | {r['save_as']} | "
                     f"{'yes' if present(r) else 'no'} | {'yes' if r['credit'] else 'no'} |")
    have = sum(present(r) for r in rows)
    cred = sum(bool(r["credit"]) for r in rows)
    lines.append(f"\n{have} of {len(rows)} images present, {cred} of {len(rows)} credited.")
    return "\n".join(lines)


# ---------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sheet", type=Path, default=IMAGES / "image-sources.csv")
    ap.add_argument("--dry-run", action="store_true", help="only show what would happen")
    ap.add_argument("--assign", action="append", default=[], metavar="FILE=SAVE_AS",
                    help="place a file whose name doesn't say which row it is")
    args = ap.parse_args()

    if not args.sheet.is_file():
        print(f"Sheet not found: {args.sheet}")
        return 1
    rows = read_sheet(args.sheet)
    problems = check_sheet(rows)
    if problems:
        print("Fix the sheet first:\n  " + "\n  ".join(problems))
        return 1

    assigned = dict(a.split("=", 1) for a in args.assign)
    files = sorted(p for p in INCOMING.glob("*") if p.suffix.lower() in SOURCES) if INCOMING.is_dir() else []
    skipped = sorted(p.name for p in INCOMING.glob("*") if p.is_file() and p.suffix.lower() not in SOURCES) if INCOMING.is_dir() else []
    matched, questions = match(files, rows, assigned)

    print(f"{len(files)} photo(s) in _incoming/, {len(matched)} matched.")
    for f, r in sorted(matched.items(), key=lambda x: x[1]["save_as"]):
        print(f"  {f.name}  ->  {r['save_as']}")
    if skipped:
        print("Not a jpg/png/webp, skipped: " + ", ".join(skipped))
    if questions:
        print("\nNeeds your answer (nothing was done with these):\n  " + "\n  ".join(questions))
        print('  Place one with --assign "FILE=products/<slug>.webp".')

    if args.dry_run:
        return 0

    for f, r in matched.items():
        kind = r["save_as"].split("/")[0]
        size, quality, notes = convert(f, IMAGES / r["save_as"], kind)
        print(f"  wrote {r['save_as']}: {size // 1024} KB (quality {quality})" + (f"  NOTE: {'; '.join(notes)}" if notes else ""))

    write_manifest()
    write_credits(rows)
    print("\n" + report(rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
