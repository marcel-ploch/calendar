"""
Schneidet die Grafiken für Türchen 10 („Ab in den Sack!“) aus den drei Sprite-Sheets und dem
Hintergrundbild und legt sie als WebP unter assets/sprites/pins/ ab.

- tools/sprite-sheet-pins-objekte.png  → Geschenke, Schnee, Kohle, Zuckerstange, Holzbalken
- tools/sprite-sheet-pins-zonen.png    → Kamin, Holzscheite, Flammen (4 gleich große Bilder), Schredder, Sack, Schlitten
- tools/sprite-sheet-pins-kulisse.png  → Stechpalme, Lichterkette, Sterne, Rauch, Dampf, Funke, Elf
- tools/background.png                 → Spielfeld-Hintergrund, auf 5:8 zugeschnitten

Besonderheiten:
- Der Zuckerstangen-Schaft ist im Sheet nicht nahtlos – es wird genau eine Streifen-Periode aus der Mitte
  geschnitten, die sich lückenlos kacheln lässt.
- Lila und orange Geschenke entstehen durch selektives Umfärben (nur der Karton, nicht das Band).
- Die Flammen werden auf eine gemeinsame Zellgröße mit gleicher Grundlinie gebracht.

Aufruf:  python3 tools/cut_pins.py
"""
import colorsys
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
OUT = os.path.join(ROOT, 'assets', 'sprites', 'pins')
os.makedirs(OUT, exist_ok=True)

meta = {}


def sheet(name):
    return Image.open(os.path.join(TOOLS, name)).convert('RGBA')


def clean(img, thr=24):
    """Fast transparente Säume ganz transparent machen."""
    a = np.array(img)
    a[a[:, :, 3] < thr] = 0
    return Image.fromarray(a)


def trim(img, thr=24):
    a = np.array(img)[:, :, 3]
    ys, xs = np.where(a >= thr)
    return img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def cut(src, box, thr=24):
    """box in Sheet-Pixeln (x0, y0, x1, y1) – großzügig, wird auf den Inhalt beschnitten."""
    return trim(clean(src.crop(box), thr), thr)


def save(img, name, max_w=None, max_h=None, q=88):
    w, h = img.size
    f = 1.0
    if max_w and w > max_w:
        f = min(f, max_w / w)
    if max_h and h > max_h:
        f = min(f, max_h / h)
    if f < 1:
        img = img.resize((max(1, round(w * f)), max(1, round(h * f))), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6)
    meta[name] = list(img.size)
    return img


def recolor(img, src_hues, dst_hue, sat_mul=1.0, val_mul=1.0):
    """Nur Pixel mit Farbton in src_hues (Grad, (von, bis)) auf dst_hue drehen."""
    a = np.array(img).astype(np.float32) / 255
    out = a.copy()
    h0, h1 = src_hues
    for y in range(a.shape[0]):
        for x in range(a.shape[1]):
            r, g, b, al = a[y, x]
            if al == 0:
                continue
            hh, s, v = colorsys.rgb_to_hsv(r, g, b)
            deg = hh * 360
            if s > 0.25 and h0 <= deg <= h1:
                nr, ng, nb = colorsys.hsv_to_rgb(dst_hue / 360, min(1, s * sat_mul), min(1, v * val_mul))
                out[y, x, :3] = (nr, ng, nb)
    return Image.fromarray((out * 255).round().astype(np.uint8))


# ------------------------------------------------------------------ Objekte (4 × 4 Zellen à 512 px)
obj = sheet('sprite-sheet-pins-objekte.png')


def cell(r, c, pad=0):
    return (c * 512 + pad, r * 512 + pad, (c + 1) * 512 - pad, (r + 1) * 512 - pad)


gift_red = save(cut(obj, cell(0, 0)), 'gift-red', 128)
gift_green = save(cut(obj, cell(0, 1)), 'gift-green', 128)
gift_blue = save(cut(obj, cell(0, 2)), 'gift-blue', 128)
save(recolor(gift_blue, (195, 250), 278, 1.0, 1.0), 'gift-purple', 128)
save(recolor(gift_green, (90, 175), 32, 1.3, 1.6), 'gift-orange', 128)

save(cut(obj, cell(1, 0)), 'snow-1', 112)
save(cut(obj, cell(1, 1)), 'snow-2', 112)
save(cut(obj, cell(1, 2)), 'coal-1', 112)
save(cut(obj, cell(1, 3)), 'coal-2', 112)

# Zuckerstangen-Schaft: eine Streifen-Periode suchen und ausschneiden
shaft = cut(obj, cell(2, 0), 128)
sa = np.array(shaft).astype(np.float32)
mid = sa[sa.shape[0] // 2, :, :3]
best, period = 1e9, 0
for p in range(40, sa.shape[1] // 2):
    d = np.abs(mid[:-p] - mid[p:]).mean()
    if d < best:
        best, period = d, p
x0 = (sa.shape[1] - period) // 2
tile = shaft.crop((x0, 0, x0 + period, shaft.size[1]))
save(tile, 'cane-tile', None, 72)
save(cut(obj, cell(2, 1), 128), 'cane-tip', None, 72)
save(cut(obj, cell(2, 2), 60), 'ring', 160)
save(cut(obj, cell(2, 3), 8), 'ring-glow', 200)

save(cut(obj, cell(3, 0), 60), 'plank', 360)
save(cut(obj, cell(3, 1), 60), 'snowcap', 360)
save(cut(obj, cell(3, 3), 60), 'icicles', 320)

# ------------------------------------------------------------------ Zonen
zon = sheet('sprite-sheet-pins-zonen.png')
S = 2048 / 1932  # Vorschau-Koordinaten → Sheet


def zbox(x0, y0, x1, y1, m=14):
    return (round(x0 * S) - m, round(y0 * S) - m, round(x1 * S) + m, round(y1 * S) + m)


save(cut(zon, zbox(180, 90, 680, 490)), 'fireplace', 480)
save(cut(zon, zbox(760, 235, 1170, 490)), 'logs', 300)
save(cut(zon, zbox(1295, 85, 1715, 490)), 'logs-out', 300)

flames = [cut(zon, zbox(x0, 575, x1, 930)) for x0, x1 in ((130, 430), (580, 885), (1045, 1345), (1500, 1800))]
fw = max(f.size[0] for f in flames)
fh = max(f.size[1] for f in flames)
strip = Image.new('RGBA', (fw * 4, fh), (0, 0, 0, 0))
for i, f in enumerate(flames):
    strip.alpha_composite(f, (i * fw + (fw - f.size[0]) // 2, fh - f.size[1]))
save(strip, 'flames', 4 * 160)

save(cut(zon, zbox(185, 1015, 650, 1400)), 'shredder', 420)
save(cut(zon, zbox(790, 1045, 1140, 1395)), 'gear', 200)
save(cut(zon, zbox(1280, 1175, 1710, 1395)), 'shreds', 240)

save(cut(zon, zbox(40, 1590, 500, 1890)), 'sleigh', 420)
save(cut(zon, zbox(550, 1540, 920, 1885)), 'sack', 420)

# ------------------------------------------------------------------ Kulisse
kul = sheet('sprite-sheet-pins-kulisse.png')
save(cut(kul, zbox(700, 70, 1230, 575)), 'holly', 260)
save(cut(kul, zbox(1325, 215, 1895, 435), 4), 'garland', 600)
save(cut(kul, zbox(95, 745, 545, 1185)), 'star-on', 160)
save(cut(kul, zbox(740, 745, 1190, 1185)), 'star-off', 160)
save(cut(kul, zbox(1375, 745, 1845, 1185)), 'smoke', 128)
save(cut(kul, zbox(90, 1390, 555, 1825)), 'steam', 128)
save(cut(kul, zbox(810, 1440, 1120, 1780)), 'spark', 64)
save(cut(kul, zbox(1375, 1390, 1840, 1840)), 'elf', 260)

# ------------------------------------------------------------------ Hintergrund (5:8)
bg = Image.open(os.path.join(TOOLS, 'background.png')).convert('RGB')
w, h = bg.size
tw = round(h * 5 / 8)
bg = bg.crop(((w - tw) // 2, 0, (w - tw) // 2 + tw, h)).resize((750, 1200), Image.LANCZOS)
bg.save(os.path.join(OUT, 'background.webp'), 'WEBP', quality=80, method=6)
meta['background'] = [750, 1200]

with open(os.path.join(OUT, 'pins-sprites.json'), 'w') as f:
    json.dump({'period': period, 'sizes': meta}, f, indent=1)
print('Streifen-Periode', period, 'px – Abweichung', round(float(best), 2))
print(len(meta), 'Grafiken nach', os.path.relpath(OUT, ROOT))
