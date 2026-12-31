"""Builds index.html (the live page) from src/index.src.html, the shared
engine (src/engine.js), the online client (src/online.js) and the SVG assets.
Also copies the engine and server core beside the Supabase edge function,
ready to deploy.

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
    # Shift Card icons: i-<file name>
    for f in sorted((SRC / "icons").glob("*.svg")):
        symbols.append(symbol(f, f"i-{f.stem}"))
    # Profile badges (faction emblems): i-b-<file name>
    for f in sorted((SRC / "badges").glob("*.svg")):
        symbols.append(symbol(f, f"i-b-{f.stem}"))
    # Card and dice values: i-v-1 ... i-v-6, i-v-imp, i-v-sylop
    names = {"imposter": "imp", "sylop": "sylop"}
    for f in sorted((SRC / "values").glob("*.svg")):
        key = names.get(f.stem) or f.stem.replace("dice-", "")
        symbols.append(symbol(f, f"i-v-{key}", wrap_fill=True))
    page = (SRC / "index.src.html").read_text()
    for mark, text in (("/*ICONS*/", "\n".join(symbols)),
                       ("/*ENGINE*/", (SRC / "engine.js").read_text()),
                       ("/*SHIFT*/", (SRC / "shift.js").read_text()),
                       ("/*REDLION*/", (SRC / "redlion.js").read_text()),
                       ("/*SPIKE*/", (SRC / "spike.js").read_text()),
                       ("/*SPIKEUI*/", (SRC / "spikeui.js").read_text()),
                       ("/*ONLINE*/", (SRC / "online.js").read_text()),
                       ("/*SHIFTUI*/", (SRC / "shiftui.js").read_text()),
                       ("/*SHIFTNET*/", (SRC / "shiftnet.js").read_text()),
                       ("/*REDLIONUI*/", (SRC / "redlionui.js").read_text()),
                       ("/*MOTION*/", (SRC / "motion.js").read_text()),
                       ("/*LIONART*/", (SRC / "art" / "red-lion-tile.svg").read_text())):
        assert page.count(mark) == 1, mark
        page = page.replace(mark, text)
    (ROOT / "index.html").write_text(page)
    # the admin portal shows the Shift Card icons too: refresh its hidden sprite between the markers
    adm = (ROOT / "admin.html").read_text()
    sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + "".join(x for x in symbols if 'id="i-v-' not in x) + "</svg>"
    adm2 = re.sub(r"<!--ICONS-->.*?<!--/ICONS-->", lambda m: "<!--ICONS-->" + sprite + "<!--/ICONS-->", adm, count=1, flags=re.S)
    assert "<!--ICONS-->" in adm2
    ver = re.search(r"const VERSION='([0-9.]+)'", (SRC / "index.src.html").read_text()).group(1)   # the admin footer shows the app version
    adm2, n = re.subn(r"const VERSION='[0-9.]*';", f"const VERSION='{ver}';", adm2, count=1)
    assert n == 1, "admin VERSION"
    (ROOT / "admin.html").write_text(adm2)
    srv = ROOT / "server"
    # both functions use the same engine, server core and Nights History code (since v0.2.11 the
    # admin function can end a night, which needs the real rules and stats)
    for name, files in (("game", ("engine.js", "shift.js", "redlion.js", "spike.js", "core.js", "nights.js", "store.ts")), ("admin", ("engine.js", "shift.js", "redlion.js", "spike.js", "core.js", "admin.js", "nights.js", "store.ts"))):
        fn = srv / "supabase" / "functions" / name
        for f in files:
            src = SRC / f if f in ("engine.js", "shift.js", "redlion.js", "spike.js") else srv / "supabase" / f if f == "store.ts" else srv / f
            (fn / f).write_text(src.read_text())
    print(f"{len(symbols)} icons; {len(page)} bytes -> index.html")


if __name__ == "__main__":
    main()
