"""Builds index.html (the live page) from src/index.src.html and the SVG assets.

Run from anywhere:  python3 tools/build.py
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"


def symbol(path, sym_id, wrap_fill=False):
    svg = path.read_text()
    view_box = re.search(r'viewBox="([^"]+)"', svg).group(1)
    inner = re.sub(r"^.*?<svg[^>]*>", "", svg, flags=re.S)
    inner = re.sub(r"</svg>\s*$", "", inner.strip())
    if wrap_fill:
        inner = f'<g fill="currentColor" fill-rule="evenodd">{inner}</g>'
    return f'<symbol id="{sym_id}" viewBox="{view_box}">{inner}</symbol>'


def main():
    symbols = []
    # Shift Token icons: i-<file name>
    for f in sorted((SRC / "icons").glob("*.svg")):
        symbols.append(symbol(f, f"i-{f.stem}"))
    # Card and dice values: i-v-1 ... i-v-6, i-v-imp, i-v-sylop
    names = {"imposter": "imp", "sylop": "sylop"}
    for f in sorted((SRC / "values").glob("*.svg")):
        key = names.get(f.stem) or f.stem.replace("dice-", "")
        symbols.append(symbol(f, f"i-v-{key}", wrap_fill=True))
    page = (SRC / "index.src.html").read_text().replace("/*ICONS*/", "\n".join(symbols))
    (ROOT / "index.html").write_text(page)
    print(f"{len(symbols)} icons; {len(page)} bytes -> index.html")


if __name__ == "__main__":
    main()
