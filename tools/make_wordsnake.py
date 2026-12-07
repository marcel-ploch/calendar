"""
Erzeugt das Gitter für die Wortschlange (Türchen 8): 6×6 Felder, jedes Wort läuft als Schlange durch
benachbarte Felder (auch diagonal). Übrige Felder werden Sterne.

Gesucht wird eine Aufteilung, bei der sich jedes Wort im fertigen Gitter auf möglichst genau EINEM Weg
buchstabieren lässt (sonst findet man ein Wort „falsch“ und blockiert andere).

Aufruf:  python3 tools/make_wordsnake.py
"""
import json
import random

N = 6
WORDS = ['BESINNLICHKEIT', 'LIEBE', 'NÄHE', 'RUHE', 'FEST']
DIRS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def neighbours(c):
    r, k = c
    for dr, dk in DIRS:
        nr, nk = r + dr, k + dk
        if 0 <= nr < N and 0 <= nk < N:
            yield (nr, nk)


def crosses(a, b, used_edges):
    """Diagonale Schritte dürfen sich nicht kreuzen (sonst sieht die Schlange verwirrend aus)."""
    if a[0] != b[0] and a[1] != b[1]:
        return ((a[0], b[1]), (b[0], a[1])) in used_edges or ((b[0], a[1]), (a[0], b[1])) in used_edges
    return False


def place(word, free, rng, used_edges):
    """zufälliger selbstvermeidender Pfad der Wortlänge in freien Feldern"""
    starts = list(free)
    rng.shuffle(starts)
    for s in starts[:12]:
        path = [s]
        def go():
            if len(path) == len(word):
                return True
            nb = [n for n in neighbours(path[-1]) if n in free and n not in path and not crosses(path[-1], n, used_edges)]
            rng.shuffle(nb)
            for n in nb:
                path.append(n)
                if go():
                    return True
                path.pop()
            return False
        if go():
            return path
    return None


def count_paths(grid, word, limit=5):
    total = 0
    def dfs(c, i, seen):
        nonlocal total
        if total >= limit:
            return
        if i == len(word) - 1:
            total += 1
            return
        for n in neighbours(c):
            if n not in seen and grid.get(n) == word[i + 1]:
                seen.add(n)
                dfs(n, i + 1, seen)
                seen.discard(n)
    for c, ch in grid.items():
        if ch == word[0]:
            dfs(c, 0, {c})
    return total


best = None
for seed in range(4000):
    rng = random.Random(seed)
    free = {(r, k) for r in range(N) for k in range(N)}
    used_edges = set()
    paths = {}
    ok = True
    for w in WORDS:
        p = place(w, free, rng, used_edges)
        if not p:
            ok = False
            break
        paths[w] = p
        for a, b in zip(p, p[1:]):
            used_edges.add((a, b))
        free -= set(p)
    if not ok:
        continue
    grid = {}
    for w, p in paths.items():
        for ch, c in zip(w, p):
            grid[c] = ch
    amb = sum(count_paths(grid, w) - 1 for w in WORDS)
    # Sterne möglichst verteilt (nicht alle in einer Ecke)
    stars = sorted(free)
    spread = len({s[0] for s in stars}) + len({s[1] for s in stars})
    score = amb * 10 - spread
    if best is None or score < best[0]:
        best = (score, seed, paths, stars, amb)
        if amb == 0 and spread >= 8:
            break

score, seed, paths, stars, amb = best
rows = [['★'] * N for _ in range(N)]
for w, p in paths.items():
    for ch, (r, k) in zip(w, p):
        rows[r][k] = ch
for row in rows:
    print(' '.join(row))
print('Seed', seed, '– zusätzliche Wege:', amb, '– Sterne:', stars)
out = {'size': N, 'grid': [''.join(r) for r in rows], 'words': {w: [[r, k] for r, k in p] for w, p in paths.items()}}
print(json.dumps(out, ensure_ascii=False))
