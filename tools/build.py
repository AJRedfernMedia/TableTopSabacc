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
    # Shift Token icons: i-<file name>
    for f in sorted((SRC / "icons").glob("*.svg")):
        symbols.append(symbol(f, f"i-{f.stem}"))
    # Card and dice values: i-v-1 ... i-v-6, i-v-imp, i-v-sylop
    names = {"imposter": "imp", "sylop": "sylop"}
    for f in sorted((SRC / "values").glob("*.svg")):
        key = names.get(f.stem) or f.stem.replace("dice-", "")
        symbols.append(symbol(f, f"i-v-{key}", wrap_fill=True))
    page = (SRC / "index.src.html").read_text()
    for mark, text in (("/*ICONS*/", "\n".join(symbols)),
                       ("/*ENGINE*/", (SRC / "engine.js").read_text()),
                       ("/*ONLINE*/", (SRC / "online.js").read_text())):
        assert page.count(mark) == 1, mark
        page = page.replace(mark, text)
    (ROOT / "index.html").write_text(page)
    srv = ROOT / "server"
    # the admin function keeps small hand-written copies of engine.js and core.js (only what it needs);
    # check they still agree with the real ones
    core_src = (srv / "core.js").read_text(); lite = (srv / "supabase" / "functions" / "admin" / "core.js").read_text()
    for line in core_src.splitlines():
        if line.startswith(("const LIMITS=", "const SITE_DEFAULTS=", "const MOVE_ALPHA=")):
            assert line in lite, "admin/core.js is out of date: " + line[:40]
    for name, files in (("game", ("engine.js", "core.js", "nights.js", "store.ts")), ("admin", ("admin.js", "nights.js", "store.ts"))):
        fn = srv / "supabase" / "functions" / name
        for f in files:
            src = SRC / f if f == "engine.js" else srv / "supabase" / f if f == "store.ts" else srv / f
            (fn / f).write_text(src.read_text())
    print(f"{len(symbols)} icons; {len(page)} bytes -> index.html")


if __name__ == "__main__":
    main()
