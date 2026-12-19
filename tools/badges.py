"""Draws the faction profile badges in src/badges/ (simple line emblems, not official logos)."""
from math import cos, sin, radians as rad
from pathlib import Path
OUT = Path(__file__).resolve().parents[1] / "src" / "badges"
C = 256
S = 'fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"'
F = 'fill="currentColor"'
def p(r, a, cx=C, cy=C): return (cx + r * sin(rad(a)), cy - r * cos(rad(a)))
def pts(ps): return " ".join(f"{x:.1f},{y:.1f}" for x, y in ps)
def poly(ps, a=S): return f'<polygon points="{pts(ps)}" {a}/>'
def circ(r, a=S, cx=C, cy=C): return f'<circle cx="{cx}" cy="{cy}" r="{r}" {a}/>'
def line(a, b, at=S): return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" {at}/>'
def path(d, a=S): return f'<path d="{d}" {a}/>'
def ngon(n, r, off=0, cx=C, cy=C): return [p(r, off + i * 360 / n, cx, cy) for i in range(n)]
def wedge(r1, r2, a, w1, w2, cx=C, cy=C):  # a spoke that runs from radius r1 to r2, w1/w2 degrees wide at each end
    return poly([p(r1, a - w1, cx, cy), p(r2, a - w2, cx, cy), p(r2, a + w2, cx, cy), p(r1, a + w1, cx, cy)], F)
def ring(r1, r2, cx=C, cy=C):
    return path(f"M{cx-r2} {cy}a{r2} {r2} 0 1 0 {2*r2} 0a{r2} {r2} 0 1 0 {-2*r2} 0ZM{cx-r1} {cy}a{r1} {r1} 0 1 1 {2*r1} 0a{r1} {r1} 0 1 1 {-2*r1} 0Z", F)
def starbird(k=1.0, a=F):  # Rebel crest: two crescent wings sweeping up round a centre spike
    def q(x, y): return f"{C + (x - C) * k:.1f} {C + (y - C) * k:.1f}"
    wings = (f"M{q(256,474)} A218 218 0 0 1 {q(78,118)} A250 250 0 0 0 {q(238,416)} Z"
             f"M{q(256,474)} A218 218 0 0 0 {q(434,118)} A250 250 0 0 1 {q(274,416)} Z")
    spike = f"M{q(256,40)} L{q(284,300)} L{q(256,474)} L{q(228,300)} Z"
    arms = f"M{q(232,262)} L{q(150,300)} L{q(234,318)} Z M{q(280,262)} L{q(362,300)} L{q(278,318)} Z"
    return path(wings + spike + arms, a)
B = {}
B["republic"] = ring(178, 206) + ring(44, 72) + "".join(wedge(72, 178, a, 7, 4) for a in range(0, 360, 45)) \
    + "".join(wedge(206, 236, a, 3, 3) for a in range(0, 360, 45))
B["new-republic"] = ring(118, 144) + starbird(0.48) + path("M112 230 L20 214 Q60 256 112 282 Z M400 230 L492 214 Q452 256 400 282 Z", F) \
    + path("M108 300 L44 300 Q74 330 116 336 Z M404 300 L468 300 Q438 330 396 336 Z", F)
B["empire"] = ring(196, 230) + ring(70, 100) + "".join(wedge(100, 196, a, 12, 9) for a in range(0, 360, 60)) \
    + "".join(wedge(150, 196, a, 4, 9) for a in range(30, 390, 60))
B["first-order"] = poly(ngon(6, 74), F) + "".join(poly([p(102, a - 26), p(232, a - 13), p(232, a + 13), p(102, a + 26)], F) for a in range(30, 390, 60))
B["rebel-alliance"] = starbird()
B["resistance"] = ring(214, 236) + starbird(0.84)
B["separatists"] = poly(ngon(6, 210), 'fill="none" stroke="currentColor" stroke-width="30" stroke-linejoin="round"') + ring(70, 100) \
    + "".join(wedge(100, 200, a, 6, 3) for a in range(0, 360, 60))
B["trade-federation"] = path("M" + " ".join(f"{x:.1f} {y:.1f}" for x, y in [p(210, 28), p(210, 28)]) + f" A210 210 0 1 1 {p(210,-28)[0]:.1f} {p(210,-28)[1]:.1f} L{p(140,-28)[0]:.1f} {p(140,-28)[1]:.1f} A140 140 0 1 0 {p(140,28)[0]:.1f} {p(140,28)[1]:.1f} Z", F) \
    + circ(62, F) + wedge(62, 140, 180, 8, 5)
B["jedi-order"] = path("M256 40 L284 110 L284 360 L228 360 L228 110 Z", F) \
    + path("M224 368 Q86 372 60 150 Q126 300 224 318 Z M288 368 Q426 372 452 150 Q386 300 288 318 Z", F) \
    + path("M168 400 h176 l-28 30 h-120 Z M206 448 h100 l-18 24 h-64 Z", F)
B["sith"] = path("M256 52 L410 120 L392 300 L320 400 L256 470 L192 400 L120 300 L102 120 Z") \
    + path("M146 196 L240 236 L230 286 L170 270 Z M366 196 L272 236 L282 286 L342 270 Z", F) \
    + path("M256 300 L296 360 L256 420 L216 360 Z", F)
B["inquisitorius"] = ring(70, 116) + circ(30, F) + "".join(wedge(30, 70, a, 9, 6) for a in range(45, 405, 90)) \
    + line(p(128, 60), p(236, 60), 'stroke="currentColor" stroke-width="40" stroke-linecap="round"') + line(p(128, 240), p(236, 240), 'stroke="currentColor" stroke-width="40" stroke-linecap="round"')
B["nightsisters"] = path("M318 64 A196 196 0 1 0 448 330 A160 160 0 1 1 318 64 Z", F) \
    + path("M372 120 l12 30 30 12 -30 12 -12 30 -12 -30 -30 -12 30 -12 Z", F) + circ(14, F, 420, 250)
B["mandalorian"] = path("M134 110 Q256 50 378 110 L370 228 Q344 262 304 262 L294 418 L256 454 L218 418 L208 262 Q168 262 142 228 Z") \
    + path("M146 226 Q66 250 74 350 Q80 410 128 430") + path("M366 226 Q446 250 438 350 Q432 410 384 430") \
    + path("M168 168 L232 186 L222 216 L172 204 Z M344 168 L280 186 L290 216 L340 204 Z", F) + line((256, 120), (256, 380))
B["death-watch"] = path("M140 440 L140 190 Q140 70 256 70 Q372 70 372 190 L372 440 Z") \
    + path("M168 190 h176 v42 h-66 v150 h-44 v-150 h-66 Z", F) + line((372, 200), (412, 200)) + line((412, 200), (412, 96)) \
    + path("M180 120 L232 150 M332 120 L280 150")
B["clone-army"] = path("M136 210 Q136 66 256 66 Q376 66 376 210 L376 322 L424 376 L340 448 L172 448 L88 376 L136 322 Z") \
    + path("M162 196 h188 v40 h-74 v122 h-40 v-122 h-74 Z", F) + path("M150 330 L196 398 M362 330 L316 398 M226 414 h60")
B["wookiees"] = path("M50 262 H390 V310 H50 Z M92 310 H154 L132 420 H70 Z M150 214 H300 V250 H150 Z", F) \
    + path("M380 286 Q440 210 430 96 M380 286 Q440 362 430 476") + path("M430 96 L330 286 L430 476", 'fill="none" stroke="currentColor" stroke-width="12"')
B["hutt-cartel"] = path("M120 300 Q110 130 230 110 Q340 100 350 230 Q356 320 420 360 Q460 390 420 420 L130 420 Q100 390 120 300 Z") \
    + path("M160 196 Q196 172 232 196 Q196 220 160 196 Z M256 196 Q292 172 328 196 Q292 220 256 196 Z", F) \
    + path("M146 286 Q236 336 334 286 Q236 312 146 286 Z", F) + path("M420 420 Q470 430 470 470")
B["crimson-dawn"] = path("M256 60 L452 420 L60 420 Z") + path("M256 190 L336 340 L176 340 Z", F) + line((256, 60), (256, 150))
B["pyke-syndicate"] = path("M186 456 L172 200 Q172 56 256 56 Q340 56 340 200 L326 456 Z") + path("M184 190 h144 v46 h-144 Z", F) \
    + path("M206 290 h100 l-20 120 h-60 Z", F)
B["ashiga-clan"] = "".join(path(f"M{x} 60 Q{x + 120} 250 {x - 30} 456 Q{x + 50} 250 {x} 60 Z", F) for x in (126, 232, 338))
B["black-sun"] = circ(104, F) + "".join(poly([p(112, a - 10), p(236 if a % 90 == 0 else 176, a), p(112, a + 10)], F) for a in range(0, 360, 30))
B["bounty-hunters-guild"] = circ(170) + circ(30, F) + "".join(line(p(80, a), p(232, a)) for a in (0, 90, 180, 270))
B["zann-consortium"] = poly(ngon(6, 206, 30)) + path("M170 170 h172 L170 342 h172")
B["smugglers"] = circ(150, S, 236, 300) + circ(44, S, 236, 300) + path("M168 186 L168 52 L224 52 L224 152 Z M248 152 L248 52 L304 52 L304 186 Z", F) \
    + line((356, 212), (414, 160)) + circ(34, F, 430, 146)
NAMES = {"republic": "Galactic Republic", "new-republic": "New Republic", "empire": "Galactic Empire", "first-order": "First Order",
         "rebel-alliance": "Rebel Alliance", "resistance": "Resistance", "separatists": "Separatists", "jedi-order": "Jedi Order",
         "sith": "Sith", "hutt-cartel": "Hutt Cartel", "crimson-dawn": "Crimson Dawn", "pyke-syndicate": "Pyke Syndicate",
         "ashiga-clan": "Ashiga Clan", "black-sun": "Black Sun", "bounty-hunters-guild": "Bounty Hunters' Guild", "mandalorian": "Mandalorian",
         "trade-federation": "Trade Federation", "inquisitorius": "Inquisitorius", "nightsisters": "Nightsisters", "death-watch": "Death Watch",
         "clone-army": "Clone Army", "wookiees": "Wookiees", "zann-consortium": "Zann Consortium", "smugglers": "Smugglers"}
GROUPS = [("Governments and Armies", ["republic", "new-republic", "empire", "first-order", "rebel-alliance", "resistance", "separatists", "trade-federation"]),
          ("Force and Warriors", ["jedi-order", "sith", "inquisitorius", "nightsisters", "mandalorian", "death-watch", "clone-army", "wookiees"]),
          ("Underworld", ["hutt-cartel", "crimson-dawn", "pyke-syndicate", "ashiga-clan", "black-sun", "bounty-hunters-guild", "zann-consortium", "smugglers"])]
if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for k, v in B.items():
        (OUT / f"{k}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">{v}</svg>\n')
    print(len(B), "badges")
