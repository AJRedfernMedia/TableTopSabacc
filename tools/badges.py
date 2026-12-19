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
def starbird():  # simple rising bird: a tall centre point with two swept wings
    return path("M256 88 L280 240 Q320 290 380 186 Q372 326 286 366 L256 430 L226 366 Q140 326 132 186 Q192 290 232 240 Z", F)
B = {}
B["republic"] = circ(200) + circ(54) + "".join(line(p(70, a), p(186, a)) for a in range(0, 360, 45))
B["new-republic"] = circ(200) + path("M256 108 L282 214 L384 190 L300 262 L340 372 L256 304 L172 372 L212 262 L128 190 L230 214 Z", F)
B["empire"] = circ(206) + circ(150) + circ(52, F) + "".join(line(p(52, a), p(150, a)) for a in range(0, 360, 60)) \
    + "".join(poly([p(150, a - 10), p(206, a - 6), p(206, a + 6), p(150, a + 10)], F) for a in range(30, 390, 60))
B["first-order"] = poly(ngon(6, 70, 30), F) + "".join(poly([p(96, a - 14), p(200, a - 7), p(200, a + 7), p(96, a + 14)], F) for a in range(0, 360, 60))
B["rebel-alliance"] = circ(206) + starbird()
B["resistance"] = path("M256 40 L288 236 Q336 300 430 150 Q420 340 300 396 L256 476 L212 396 Q92 340 82 150 Q176 300 224 236 Z", F)
B["separatists"] = poly(ngon(6, 206)) + circ(84) + "".join(line(p(84, a), p(206, a)) for a in range(0, 360, 60))
B["jedi-order"] = path("M240 70 h32 v300 h-32 Z", F) + line((176, 380), (336, 380)) + line((256, 380), (256, 450)) \
    + path("M220 300 Q120 280 100 160 Q150 230 220 230") + path("M292 300 Q392 280 412 160 Q362 230 292 230")
B["sith"] = path("M256 60 L420 170 L370 420 L256 470 L142 420 L92 170 Z") + path("M150 230 L236 262 L226 300 L160 286 Z", F) \
    + path("M362 230 L276 262 L286 300 L352 286 Z", F) + line((256, 330), (256, 420))
B["hutt-cartel"] = path("M120 300 Q110 130 230 110 Q340 100 350 230 Q356 320 420 360 Q460 390 420 420 L130 420 Q100 390 120 300 Z") \
    + path("M170 200 Q196 186 222 200 Q196 214 170 200 Z", F) + path("M262 200 Q288 186 314 200 Q288 214 262 200 Z", F) \
    + path("M160 280 Q236 320 320 280") + path("M420 420 Q470 430 470 470")
B["crimson-dawn"] = path("M120 330 A136 136 0 0 1 392 330 Z", F) + line((70, 380), (442, 380)) \
    + "".join(line(p(170, a, C, 330), p(220, a, C, 330)) for a in (-75, -45, -15, 15, 45, 75))
B["pyke-syndicate"] = path("M186 450 L176 200 Q176 60 256 60 Q336 60 336 200 L326 450 Z") + path("M196 210 h120 v40 h-120 Z", F) \
    + line((256, 290), (256, 400))
B["ashiga-clan"] = "".join(path(f"M{x} 90 Q{x+70} 250 {x-10} 430") for x in (140, 240, 340))
B["black-sun"] = circ(110, F) + "".join(poly([p(120, a - 9), p(220, a), p(120, a + 9)], F) for a in range(0, 360, 30))
B["bounty-hunters-guild"] = circ(170) + circ(30, F) + "".join(line(p(80, a), p(230, a)) for a in (0, 90, 180, 270))
B["mandalorian"] = path("M96 190 Q96 80 256 76 Q416 80 416 190 L380 250 Q350 300 316 300 L296 420 L256 446 L216 420 L196 300 Q162 300 132 250 Z") \
    + path("M196 300 Q120 360 120 450") + path("M316 300 Q392 360 392 450") \
    + circ(28, F, 196, 200) + circ(28, F, 316, 200) + line((256, 150), (256, 380))
B["trade-federation"] = circ(200) + circ(110) + circ(34, F) + "".join(line(p(140, a), p(176, a)) for a in range(0, 360, 45))
B["inquisitorius"] = circ(110) + circ(40, F) + line(p(110, 45), p(220, 45)) + line(p(110, 225), p(220, 225)) \
    + line(p(150, 45), p(150, 15)) + line(p(150, 225), p(150, 195))
B["nightsisters"] = path("M300 70 A190 190 0 1 0 440 340 A150 150 0 1 1 300 70 Z", F) + circ(18, F, 360, 150) + circ(12, F, 420, 230) + circ(10, F, 330, 230)
B["death-watch"] = path("M256 60 L420 120 L400 330 L256 460 L112 330 L92 120 Z") + path("M156 170 h200 v44 h-78 v150 h-44 v-150 h-78 Z", F)
B["clone-army"] = path("M110 430 L110 220 Q110 70 256 70 Q402 70 402 220 L402 430 Z") + path("M150 200 h212 v40 h-86 v150 h-40 v-150 h-86 Z", F) \
    + line((150, 330), (190, 400)) + line((362, 330), (322, 400))
B["wookiees"] = line((256, 470), (256, 80)) + path("M256 330 Q160 300 110 200") + path("M256 330 Q352 300 402 200") \
    + path("M256 220 Q190 190 170 120") + path("M256 220 Q322 190 342 120") + line((170, 470), (342, 470))
B["zann-consortium"] = poly(ngon(6, 206, 30)) + path("M170 170 h172 L170 342 h172")
B["smugglers"] = path("M70 180 H400 L440 210 V250 H300 L262 300 H220 L190 420 H110 L140 250 H70 Z", F) + path("M180 120 h150 v40 h-150 Z", F) + line((440, 230), (470, 230))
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
