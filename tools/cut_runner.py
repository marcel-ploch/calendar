"""
Schneidet die Figuren für Türchen 11 („Elfen-Lieferdienst“) aus den Sprite-Sheets und legt pro Figur einen
Streifen (Bilder nebeneinander) als WebP unter assets/sprites/runner/ ab.

Jedes Sheet hat 4 Zeilen mit je 4 Bildern. Die Figuren werden an den leeren Zwischenräumen gefunden
(Bild-Agenten treffen das Raster nicht immer genau). Innerhalb einer Zeile behält jede Figur ihren Platz
relativ zur Spalten-Mitte, damit sie zwischen den Laufbildern nicht zappelt. Ausgabe: Zellen im Format 2:3,
Füße unten mit 4 % Rand.

Fehlt ein Sheet, wird es übersprungen.

Aufruf:  python3 tools/cut_runner.py
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
OUT = os.path.join(ROOT, 'assets', 'sprites', 'runner')
os.makedirs(OUT, exist_ok=True)

CELL_H = 192          # Zielhöhe je Zelle (Figuren sind im Spiel klein)
BIG = {'grinch-walk': 384, 'grinch-poses': 384, 'gifts-a': 256, 'gifts-b': 256, 'paper': 256}   # groß zu sehen

# Sheet → Zeilen → (Name, Spalten)
SHEETS = {
    'sprite-sheet-runner-elfen.png': [
        ('elf-boy', [0, 1, 2, 3]),
        ('elf-girl', [0, 1, 2, 3]),
        ('grinch-walk', [0, 1, 2, 3]),
        ('grinch-poses', [0, 1, 2, 3]),
    ],
    'sprite-sheet-runner-familie.png': [
        ('girl', [0, 1, 2, 3]),
        ('boy', [0, 1, 2, 3]),
        ('mother', [0, 1, 2, 3]),
        ('father', [0, 1, 2, 3]),
    ],
    'sprite-sheet-runner-grosseltern.png': [
        ('grandma', [0, 1, 2, 3]),
        ('grandpa', [0, 1, 2, 3]),
        ('happy-a', [0, 1, 2, 3]),
        ('happy-b', [0, 1, 2, 3]),
    ],
    'sprite-sheet-runner-geschenke.png': [
        ('gifts-a', [0, 1, 2, 3]),
        ('gifts-b', [0, 1, 2, 3]),
        ('paper', [0, 1, 2, 3]),
    ],
}

meta = {}


def components(mask):
    """Zusammenhängende Flächen (4er-Nachbarschaft) in einer kleinen Bool-Maske → Label-Bild."""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not lab[y, x]:
                n += 1
                stack = [(y, x)]
                lab[y, x] = n
                while stack:
                    cy, cx = stack.pop()
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n
                            stack.append((ny, nx))
    return lab, n


def cells_of(sheet, k=4):
    """Jede zusammenhängende Figur (oder jedes Teil davon) gehört zu der Rasterzelle, in der ihr Mittelpunkt liegt.
    So stören Mützen, Füße oder Stöcke, die in die Nachbarzelle ragen, nicht.
    Ergebnis: pro Zelle eine Maske (volle Auflösung) und ihr Rahmen."""
    a = np.array(sheet)[:, :, 3] > 40
    H, W = a.shape
    h, w = H // k, W // k
    small = a[:h * k, :w * k].reshape(h, k, w, k).any(axis=(1, 3))
    # Berührungen zwischen Zeilen (z. B. hochgehaltenes Geschenk an den Füßen darüber) trennen:
    # pro Spalte an jeder Rasterlinie die dünnste Pixelzeile in der Nähe freiräumen
    for r in range(1, 4):
        line = int(r * h / 4)
        for c in range(4):
            x0, x1 = int(c * w / 4), int((c + 1) * w / 4)
            lo, hi = max(0, line - 15), min(h, line + 16)
            counts = small[lo:hi, x0:x1].sum(axis=1)
            cut = lo + int(np.argmin(counts))
            small[cut, x0:x1] = False
    lab, n = components(small)
    cell_of = {}
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(ys) < 3:
            continue
        cy, cx = ys.mean() * k, xs.mean() * k
        cell_of[i] = (min(3, int(cy / (H / 4))), min(3, int(cx / (W / 4))))
    big = np.kron(lab, np.ones((k, k), dtype=np.int32))
    big = np.pad(big, ((0, H - big.shape[0]), (0, W - big.shape[1])))
    cells = {}
    for i, rc in cell_of.items():
        m = big == i
        cells[rc] = m if rc not in cells else (cells[rc] | m)
    out = {}
    for rc, m in cells.items():
        ys, xs = np.where(m)
        out[rc] = (m, xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    return out


for sheet_name, rows in SHEETS.items():
    path = os.path.join(TOOLS, sheet_name)
    if not os.path.exists(path):
        print('fehlt (übersprungen):', sheet_name)
        continue
    sheet = Image.open(path).convert('RGBA')
    # fast unsichtbare Pixel ganz transparent (Reste von Hintergrund-Leuchten)
    a = np.array(sheet)
    a[a[:, :, 3] < 12] = 0
    sheet = Image.fromarray(a)
    found = cells_of(sheet)
    arr = np.array(sheet)
    w, h = sheet.size
    for r, (name, cols) in enumerate(rows):
        boxes = [found.get((r, c)) for c in cols]
        if any(b is None for b in boxes):
            print('Zeile unvollständig, übersprungen:', name)
            continue
        # gemeinsamer Rahmen der Zeile, Figur bleibt relativ zur Spalten-Mitte an ihrem Platz
        y0 = min(b[2] for b in boxes)
        y1 = max(b[4] for b in boxes)
        centers = [(c + 0.5) * w / 4 for c in cols]
        half = max(max(cx - b[1], b[3] - cx) for b, cx in zip(boxes, centers)) + 4
        ch = y1 - y0
        cw = 2 * half
        H = max(ch / 0.96, cw * 1.5)
        th = BIG.get(name, CELL_H)
        tw = round(th / 1.5)
        k = th / H
        strip = Image.new('RGBA', (tw * len(cols), th), (0, 0, 0, 0))
        for i, (b, cx) in enumerate(zip(boxes, centers)):
            own = arr.copy()
            own[~b[0]] = 0                                  # nur die eigene Figur, nichts aus Nachbarzellen
            crop = Image.fromarray(own).crop((int(cx - half), y0, int(cx + half), y1))
            crop = crop.resize((max(1, round(crop.width * k)), max(1, round(crop.height * k))), Image.LANCZOS)
            x = i * tw + (tw - crop.width) // 2
            y = th - round(th * 0.04) - crop.height
            strip.alpha_composite(crop, (x, max(0, y)))
        strip.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=88, method=6)
        meta[name] = {'frames': len(cols), 'w': tw, 'h': th}
        print('ok', name, strip.size)

with open(os.path.join(OUT, 'runner-sprites.json'), 'w') as f:
    json.dump(meta, f, indent=1)
