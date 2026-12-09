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


def runs(mask, min_len):
    """Zusammenhängende True-Abschnitte (Start, Ende) mit Mindestlänge."""
    out, st = [], None
    for i, v in enumerate(mask):
        if v and st is None:
            st = i
        if not v and st is not None:
            if i - st >= min_len:
                out.append((st, i))
            st = None
    if st is not None and len(mask) - st >= min_len:
        out.append((st, len(mask)))
    return out


def cells_of(sheet):
    """Figuren nach Inhalt finden: Zeilen und Spalten an den leeren Zwischenräumen trennen.
    Ergebnis: pro Zeile (y0, y1, [Spalten-Mitten], halbe Breite). Fallback: festes 4 × 4-Raster."""
    al = np.array(sheet)[:, :, 3] > 40
    h, w = al.shape
    bands = runs(al.any(axis=1), 20)
    if len(bands) != 4:
        bands = [(r * h // 4, (r + 1) * h // 4) for r in range(4)]
    rows = []
    for y0, y1 in bands:
        segs = runs(al[y0:y1].any(axis=0), 10)
        if len(segs) != 4:
            segs = [(c * w // 4 + 2, (c + 1) * w // 4 - 2) for c in range(4)]
        centers = [(c + 0.5) * w / 4 for c in range(4)]          # Spalten-Mitte des Rasters als Anker
        half = max(max(cx - a, b - cx) for (a, b), cx in zip(segs, centers)) + 4
        rows.append((y0, y1, centers, half))
    return rows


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
    for r, (name, cols) in enumerate(rows):
        y0, y1, centers, half = found[r]
        # Zelle im Format 2:3, Füße unten mit 4 % Rand, Figur behält ihren Platz innerhalb der Zeile
        ch = y1 - y0
        cw = 2 * half
        H = max(ch / 0.96, cw * 1.5)
        W = H / 1.5
        th = BIG.get(name, CELL_H)
        tw = round(th / 1.5)
        k = th / H
        strip = Image.new('RGBA', (tw * len(cols), th), (0, 0, 0, 0))
        for i, c in enumerate(cols):
            crop = sheet.crop((int(centers[c] - half), y0, int(centers[c] + half), y1))
            crop = crop.resize((max(1, round(crop.width * k)), max(1, round(crop.height * k))), Image.LANCZOS)
            x = i * tw + (tw - crop.width) // 2
            y = th - round(th * 0.04) - crop.height
            strip.alpha_composite(crop, (x, max(0, y)))
        strip.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=88, method=6)
        meta[name] = {'frames': len(cols), 'w': tw, 'h': th}
        print('ok', name, strip.size)

with open(os.path.join(OUT, 'runner-sprites.json'), 'w') as f:
    json.dump(meta, f, indent=1)
