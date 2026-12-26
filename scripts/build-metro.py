"""Make data/metro.json, the drawing copy of the metro network.

The coordinates in the metro project's network.json are approximate and some
lines double back on themselves. This copy is smoothed for the drawing only:
spikes are removed, lines are relaxed, and shared stations are kept together.
Usage: python3 scripts/build-metro.py path/to/network.json
"""
import json, sys, math, statistics as st

src = json.load(open(sys.argv[1]))
lines = []
for l in src["lines"]:
    lines.append({"code": l["code"], "name": l["name"], "corridor": l["corridor"],
                  "names": [s["name"] for s in l["stations"]],
                  "level": [1 if s["structure"] == "elevated" else -1 for s in l["stations"]],
                  "p": [[(s["longitude"] - 77.17) * math.cos(math.radians(28.6)), s["latitude"] - 28.6] for s in l["stations"]]})

def median(p):
    n = len(p)
    return [p[i] if i in (0, n - 1) else [st.median(q[k] for q in p[max(0, i - 2):i + 3]) for k in (0, 1)] for i in range(n)]

def relax(p, a=0.5):
    n = len(p)
    return [p[i] if i in (0, n - 1) else [p[i][k] * (1 - a) + a * (p[i - 1][k] + p[i + 1][k]) / 2 for k in (0, 1)] for i in range(n)]

for l in lines:
    l["p"] = median(l["p"])
for step in range(14):
    for l in lines:
        l["p"] = relax(l["p"])
    if step < 12:
        same = {}
        for l in lines:
            for i, name in enumerate(l["names"]):
                same.setdefault(name, []).append((l, i))
        for hits in same.values():
            if len(hits) > 1:
                m = [sum(l["p"][i][k] for l, i in hits) / len(hits) for k in (0, 1)]
                for l, i in hits:
                    l["p"][i] = m[:]
for l in lines:  # ramps between raised and underground track, not cliffs
    for _ in range(3):
        v = l["level"]
        l["level"] = [round(sum(v[max(0, i - 1):i + 2]) / len(v[max(0, i - 1):i + 2]), 2) for i in range(len(v))]
scale = 1 / max(abs(c) for l in lines for q in l["p"] for c in q)
out = [{"code": l["code"], "name": l["name"], "corridor": l["corridor"],
        "stations": [[n, round(q[0] * scale, 4), round(-q[1] * scale, 4), v] for n, q, v in zip(l["names"], l["p"], l["level"])]} for l in lines]
json.dump(out, open("data/metro.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(out), sum(len(l["stations"]) for l in out))
