"""Faction profile badges: names and groups. Each src/badges/<id>.svg is traced from a reference image of the
faction's emblem (Wookieepedia, or one supplied by the owner) with tools/trace_badge.py, then shown in the
app's own colour. Add a badge: trace it, add it here, then paste the printed BADGES line into src/engine.js."""
NAMES = {"republic": "Galactic Republic", "new-republic": "New Republic", "empire": "Galactic Empire", "first-order": "First Order",
         "rebel-alliance": "Rebel Alliance", "resistance": "Resistance", "separatists": "Separatists", "trade-federation": "Trade Federation",
         "jedi-order": "Jedi Order", "sith": "Sith", "sith-eternal": "Sith Eternal", "inquisitorius": "Inquisitorius",
         "nightsisters": "Nightsisters", "mandalorian": "Mandalorian", "mandalorian-protectors": "Mandalorian Protectors", "death-watch": "Death Watch",
         "hutt-cartel": "Hutt Cartel", "crimson-dawn": "Crimson Dawn", "pyke-syndicate": "Pyke Syndicate", "black-sun": "Black Sun",
         "guavian-death-gang": "Guavian Death Gang", "kanjiklub": "Kanjiklub", "zann-consortium": "Zann Consortium", "bounty-hunters-guild": "Bounty Hunters' Guild"}
GROUPS = [("Governments and Armies", ["republic", "new-republic", "empire", "first-order", "rebel-alliance", "resistance", "separatists", "trade-federation"]),
          ("Force and Warriors", ["jedi-order", "sith", "sith-eternal", "inquisitorius", "nightsisters", "mandalorian", "mandalorian-protectors", "death-watch"]),
          ("Underworld", ["hutt-cartel", "crimson-dawn", "pyke-syndicate", "black-sun", "guavian-death-gang", "kanjiklub", "zann-consortium", "bounty-hunters-guild"])]
if __name__ == "__main__":
    q = lambda t: "'" + t.replace("'", "\\'") + "'"
    print("const BADGES=[" + ",".join(f"[{q('b-' + k)},{q(NAMES[k])},{q(g)}]" for g, ks in GROUPS for k in ks) + "].map(([id,name,group])=>({id,name,group}));")
