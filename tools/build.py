"""Builds index.html (the live page) from src/index.src.html, the shared
engine (src/engine.js), the online client (src/online.js) and the SVG assets.
Also copies the engine and server core beside the Supabase edge function,
ready to deploy.

Run from anywhere:  python3 tools/build.py
"""
import base64
import json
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


def lion():
    """Only the lion from the Red Lion tile, in the achievement card's two colours."""
    art = (SRC / "art" / "red-lion-tile.svg").read_text()
    art = art[art.index('<g transform="translate(36 65.75)'):]
    depth = 0
    for m in re.finditer(r"<g[ >]|</g>", art):
        depth += -1 if m.group() == "</g>" else 1
        if depth == 0:
            art = art[:m.end()]
            break
    return re.sub(r'stroke="(?!none)[^"]*"', 'stroke="var(--D)"', art.replace("#c4202b", "var(--H)"))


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
    # the achievement cards: the same values with no colour of their own, so each card can fill them with its metal
    for key, f in (("sylop", "sylop"), ("imposter", "imposter"), ("dice-6", "dice-6")):
        symbols.append(re.sub(r' ?fill="(?!none)[^"]*"', "", symbol(SRC / "values" / f"{f}.svg", f"ach-{key}")))
    symbols.append(f'<symbol id="ach-lion" viewBox="0 0 206 276" overflow="visible">{lion()}</symbol>')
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
                       ("/*ACHLIST*/", (SRC / "achievements.js").read_text()),
                       ("/*ACHART*/", (SRC / "achart.js").read_text()),
                       ("/*ACHUI*/", (SRC / "achieveui.js").read_text()),
                       ("/*SAMPLES*/", json.dumps({f.stem: base64.b64encode(f.read_bytes()).decode() for f in sorted((SRC / "sounds").glob("*.mp3"))})),
                       ("/*SOUNDS*/", (SRC / "sounds.js").read_text()),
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
    # and the achievements: the public list, the artwork and the admin's own screens (secrets only ever come from the server)
    ach = "\n".join((SRC / f).read_text() for f in ("achievements.js", "achart.js", "achadmin.js"))
    adm2, n = re.subn(r"/\*ACH\*/.*?/\*/ACH\*/", lambda m: "/*ACH*/\n" + ach + "/*/ACH*/", adm2, count=1, flags=re.S)
    assert n == 1, "admin achievements"
    ver = re.search(r"const VERSION='([0-9.]+)'", (SRC / "index.src.html").read_text()).group(1)   # the admin footer shows the app version
    adm2, n = re.subn(r"const VERSION='[0-9.]*';", f"const VERSION='{ver}';", adm2, count=1)
    assert n == 1, "admin VERSION"
    (ROOT / "admin.html").write_text(adm2)
    srv = ROOT / "server"
    # both functions use the same engine, server core and Nights History code (since v0.2.11 the
    # admin function can end a night, which needs the real rules and stats)
    for name, files in (("game", ("engine.js", "shift.js", "redlion.js", "spike.js", "achievements.js", "secrets.js", "nights.js", "awards.js", "core.js", "store.ts")), ("admin", ("engine.js", "shift.js", "redlion.js", "spike.js", "achievements.js", "secrets.js", "nights.js", "awards.js", "core.js", "admin.js", "store.ts"))):
        fn = srv / "supabase" / "functions" / name
        for f in files:
            src = SRC / f if f in ("engine.js", "shift.js", "redlion.js", "spike.js", "achievements.js") else srv / "supabase" / f if f == "store.ts" else srv / f
            (fn / f).write_text(src.read_text())
    print(f"{len(symbols)} icons; {len(page)} bytes -> index.html")


if __name__ == "__main__":
    main()
