"""
Schneidet Licht-Elemente aus tools/sprite-sheet-lights.png aus (Lichterketten, Laternen, Lichtfunken,
beleuchtete Tannen, Kränze …). Anders als bei den anderen Bögen bleibt der weiche Leuchtrand erhalten:
die halbtransparenten Pixel SIND hier das Leuchten.

Aufruf:  python3 tools/cut_lights.py
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'sprite-sheet-lights.png')
OUT = os.path.join(ROOT, 'assets', 'sprites')
os.makedirs(OUT, exist_ok=True)
sheet = Image.open(SRC).convert('RGBA')


def cut(box, pad=10, thr=10, erase=()):
    x0, y0, x1, y1 = box
    b = (max(0, x0 - pad), max(0, y0 - pad), min(sheet.size[0], x1 + pad), min(sheet.size[1], y1 + pad))
    img = sheet.crop(b).copy()
    for ex in erase:
        img.paste((0, 0, 0, 0), (max(0, ex[0] - b[0]), max(0, ex[1] - b[1]), max(0, ex[2] - b[0]), max(0, ex[3] - b[1])))
    px = img.load()
    for y in range(img.size[1]):
        for x in range(img.size[0]):
            if px[x, y][3] < thr:
                px[x, y] = (0, 0, 0, 0)
    bb = img.getbbox()
    return img.crop(bb) if bb else img


def save(img, name, max_side):
    if max(img.size) > max_side:
        s = max_side / max(img.size)
        img = img.resize((max(1, round(img.size[0] * s)), max(1, round(img.size[1] * s))), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6)


# name: (Box im Bogen, maximale Kantenlänge, Rand fürs Leuchten, Alpha-Schwelle)
ITEMS = {
    # Lichterketten
    'l-garland-a': ((14, 12, 252, 98), 300, 8, 12),
    'l-garland-b': ((294, 14, 548, 104), 300, 8, 12),
    'l-garland-c': ((12, 102, 254, 190), 300, 8, 12),
    'l-garland-d': ((288, 104, 548, 186), 300, 8, 12, [(270, 90, 560, 110)]),
    'l-garland-e': ((14, 194, 264, 280), 300, 8, 12, [(0, 180, 280, 197)]),
    'l-garland-f': ((550, 198, 822, 262), 300, 8, 12),
    # Laternen
    'l-lantern-a': ((510, 292, 584, 396), 110, 8, 12),
    'l-lantern-b': ((616, 276, 690, 408), 110, 8, 12),
    'l-lantern-hang': ((608, 422, 680, 578), 120, 8, 12),
    'l-lantern-big': ((926, 206, 1040, 388), 150, 6, 12),
    'l-post-a': ((908, 376, 1014, 634), 160, 4, 30),
    'l-post-wreath': ((1012, 360, 1096, 636), 160, 4, 30, [(1000, 350, 1024, 400)]),
    'l-post-tall': ((1140, 206, 1246, 636), 180, 4, 30, [(1130, 405, 1170, 640)]),
    # Lichtfunken / Sterne (für Glitzern und Leuchten)
    'flare-warm': ((1104, 660, 1146, 704), 64, 12, 6),
    'flare-warm-big': ((1090, 888, 1148, 944), 80, 8, 6),
    'flare-star': ((420, 508, 470, 556), 64, 12, 6),
    'flare-star-warm': ((1170, 820, 1226, 874), 72, 12, 6),
    'flare-blue': ((1178, 888, 1226, 938), 64, 12, 6),
    'flare-snow': ((1172, 652, 1226, 704), 64, 12, 6),
    'flare-soft': ((1016, 818, 1066, 872), 64, 12, 6, [(1000, 800, 1018, 838)]),
    # beleuchtete Tannen
    'ltree-a': ((10, 592, 248, 876), 220, 6, 40, [(0, 575, 95, 645), (195, 575, 262, 645)]),
    'ltree-b': ((284, 634, 482, 870), 190, 6, 40, [(270, 620, 302, 700)]),
    'ltree-c': ((482, 642, 658, 870), 180, 6, 40),
    'ltree-d': ((660, 628, 846, 870), 180, 6, 40, [(846, 600, 870, 880)]),
    'ltree-e': ((846, 628, 1012, 872), 170, 6, 40, [(830, 600, 846, 880), (846, 600, 1020, 636), (1004, 600, 1020, 880)]),
    # Kränze, Schleifen, Glocken, Stern
    'l-wreath': ((8, 878, 130, 1008), 120, 4, 130),
    'l-wreath-bell': ((144, 878, 270, 998), 120, 6, 60),
    'l-swag': ((290, 876, 464, 964), 200, 6, 60),
    'l-bow': ((488, 888, 590, 990), 100, 6, 60),
    'l-bells': ((172, 998, 280, 1104), 110, 6, 60),
    'l-star': ((942, 1002, 1032, 1090), 90, 6, 60),
    # Schnee
    'snowcap-a': ((6, 1164, 190, 1246), 200, 4, 60),
    'snowcap-b': ((318, 1178, 454, 1248), 150, 4, 60),
    'icicles-b': ((548, 1102, 738, 1200), 200, 4, 60),
    # warmes Licht (Kachel) – für Fensterschein
    'glow-tile': ((1112, 1114, 1180, 1180), 80, 0, 0),
}

for name, spec in ITEMS.items():
    box, size, pad, thr = spec[:4]
    erase = spec[4] if len(spec) > 4 else ()
    save(cut(box, pad, thr, erase), name, size)

print('Licht-Sprites:', len(ITEMS))
