"""
Schneidet die Grafiken aus tools/sprite-sheet-haus.png aus (Elfenhaus-Bogen) und baut daraus
ein Haus mit 24 Fenstern.

- Haus: Dach + 1. Etage, die mittlere Etage 3x wiederholt, 3. Etage + Erdgeschoss → 5 Etagen à 4 Fenster,
  dazu Rundfenster im Giebel, 2 Fenster im Erdgeschoss und die Tür = 24
- die Scheiben im Sprite sind durchsichtig: sie werden automatisch vermessen (assets/sprites/house.json),
  damit dahinter der warme Schein und die Elfen-Schatten sitzen können
- Schlitten-Silhouetten, Tannen, Laternen, Nordpol-Wegweiser, Iglu, Deko

Aufruf:  python3 tools/cut_house.py
"""
import json
import os
from collections import deque

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'sprite-sheet-haus.png')
OUT = os.path.join(ROOT, 'assets', 'sprites')
os.makedirs(OUT, exist_ok=True)
sheet = Image.open(SRC).convert('RGBA')


def clean(img, thr=140):
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < thr:
                px[x, y] = (0, 0, 0, 0)
            elif a < 235:
                px[x, y] = (r, g, b, min(255, int((a - thr) / (235 - thr) * 255)))
    return img


def trim(img, pad=2):
    box = img.getbbox()
    if not box:
        return img
    x0, y0, x1, y1 = box
    return img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.size[0], x1 + pad), min(img.size[1], y1 + pad)))


def cut(box, erase=(), thr=140):
    img = sheet.crop(box).copy()
    for ex in erase:
        x0, y0, x1, y1 = ex
        img.paste((0, 0, 0, 0), (max(0, x0 - box[0]), max(0, y0 - box[1]), max(0, x1 - box[0]), max(0, y1 - box[1])))
    return trim(clean(img, thr))


def save(img, name, max_side=None, quality=88):
    if max_side and max(img.size) > max_side:
        s = max_side / max(img.size)
        img = img.resize((max(1, round(img.size[0] * s)), max(1, round(img.size[1] * s))), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=quality, method=6)
    return img


# ---------------------------------------------------------------- Haus
HOUSE_BOX = (8, 18, 482, 704)
house = sheet.crop(HOUSE_BOX).copy()
# Nachbar-Fenster rechts neben dem Dach entfernen
for ex in [(462, 60, 482, 232), (479, 232, 482, 352)]:
    house.paste((0, 0, 0, 0), (ex[0] - HOUSE_BOX[0], ex[1] - HOUSE_BOX[1], ex[2] - HOUSE_BOX[0], ex[3] - HOUSE_BOX[1]))
house = clean(house)

# Etagen-Schnitte (Sheet-Koordinaten der Balken)
TOP_END = 381      # bis einschließlich 1. Etage
SLICE = (381, 476)  # 2. Etage – wird wiederholt
REPEAT = 3
oy = HOUSE_BOX[1]
top = house.crop((0, 0, house.size[0], TOP_END - oy))
mid = house.crop((0, SLICE[0] - oy, house.size[0], SLICE[1] - oy))
bottom = house.crop((0, SLICE[1] - oy, house.size[0], house.size[1]))
H = top.size[1] + mid.size[1] * REPEAT + bottom.size[1]
W = house.size[0]
composed = Image.new('RGBA', (W, H), (0, 0, 0, 0))
y = 0
composed.alpha_composite(top, (0, y)); y += top.size[1]
for _ in range(REPEAT):
    composed.alpha_composite(mid, (0, y)); y += mid.size[1]
composed.alpha_composite(bottom, (0, y))

# ---------------------------------------------------------------- Scheiben vermessen
# durchsichtige Pixel, die NICHT mit dem Außenrand verbunden sind = Fensterglas
A = composed.getchannel('A').load()
outside = [[False] * W for _ in range(H)]
q = deque()
for x in range(W):
    for yy in (0, H - 1):
        if A[x, yy] < 60 and not outside[yy][x]:
            outside[yy][x] = True; q.append((x, yy))
for yy in range(H):
    for x in (0, W - 1):
        if A[x, yy] < 60 and not outside[yy][x]:
            outside[yy][x] = True; q.append((x, yy))
while q:
    x, yy = q.popleft()
    for nx, ny in ((x + 1, yy), (x - 1, yy), (x, yy + 1), (x, yy - 1)):
        if 0 <= nx < W and 0 <= ny < H and not outside[ny][nx] and A[nx, ny] < 60:
            outside[ny][nx] = True; q.append((nx, ny))
seen = [[False] * W for _ in range(H)]
panes = []
for yy in range(H):
    for x in range(W):
        if A[x, yy] < 60 and not outside[yy][x] and not seen[yy][x]:
            q = deque([(x, yy)]); seen[yy][x] = True
            x0 = x1 = x; y0 = y1 = yy; n = 0
            while q:
                cx, cy = q.popleft(); n += 1
                x0 = min(x0, cx); x1 = max(x1, cx); y0 = min(y0, cy); y1 = max(y1, cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < W and 0 <= ny < H and not seen[ny][nx] and not outside[ny][nx] and A[nx, ny] < 60:
                        seen[ny][nx] = True; q.append((nx, ny))
            if n >= 25:
                panes.append([x0, y0, x1 + 1, y1 + 1])

# Scheiben (durch Sprossen geteilt) zu Fenstern zusammenfassen
windows = []
for p in sorted(panes, key=lambda b: (b[1], b[0])):
    for w in windows:
        if p[0] <= w[2] + 8 and p[2] >= w[0] - 8 and p[1] <= w[3] + 8 and p[3] >= w[1] - 8:
            w[0] = min(w[0], p[0]); w[1] = min(w[1], p[1]); w[2] = max(w[2], p[2]); w[3] = max(w[3], p[3])
            break
    else:
        windows.append(list(p))
windows = [w for w in windows if (w[2] - w[0]) * (w[3] - w[1]) > 500]
windows.sort(key=lambda b: (round(b[1] / 40), b[0]))

save(composed, 'house', quality=90)
meta = {'w': W, 'h': H, 'glass': windows}
# Tür (rot, nicht durchsichtig) und Laternen + Lichterkette (Sheet-Koordinaten → Haus-Koordinaten)
shift = (REPEAT - 1) * (SLICE[1] - SLICE[0])  # alles unterhalb der Wiederholung rutscht nach unten
def to_house(x, y, below=False):
    return [x - HOUSE_BOX[0], y - HOUSE_BOX[1] + (shift if below else 0)]
meta['door'] = to_house(210, 596, True) + to_house(286, 668, True)
meta['lamps'] = [to_house(171, 625, True), to_house(325, 625, True)]
meta['bulbs'] = [to_house(x, y) for x, y in [
    (44, 302), (64, 280), (80, 260), (112, 226), (141, 196), (173, 160), (203, 126), (229, 97),
    (266, 96), (297, 132), (323, 161), (351, 194), (377, 222), (404, 255), (425, 278), (450, 300)]]
meta['chimney'] = to_house(386, 62)
with open(os.path.join(OUT, 'house.json'), 'w') as f:
    json.dump(meta, f)
print('Haus', W, 'x', H, '– Fenster gefunden:', len(windows))
for w in windows:
    print('  ', w, 'Größe', w[2] - w[0], 'x', w[3] - w[1])

# ---------------------------------------------------------------- Deko
DECO = {
    'sleigh-1': ((908, 28, 1242, 172), 360),
    'sleigh-2': ((908, 170, 1242, 288), 360),
    'sleigh-3': ((908, 288, 1242, 398), 360),
    'sleigh-4': ((916, 404, 1246, 516), 360),
    'sleigh-5': ((898, 526, 1242, 632), 360),
    'xtree-a': ((18, 704, 172, 930), 150),
    'xtree-b': ((170, 718, 316, 930), 140, [(170, 700, 184, 930)]),
    'xtree-small': ((320, 752, 444, 906), 120),
    'xtree-big': ((444, 626, 616, 890), 170, [(444, 626, 474, 664)]),
    'signpost': ((618, 634, 754, 896), 140, [(618, 634, 630, 896)]),
    'lamp-bow': ((782, 624, 878, 894), 110),
    'rocks-a': ((892, 662, 1072, 776), 150),
    'rocks-b': ((1074, 678, 1220, 778), 130),
    'fence-b': ((882, 784, 1248, 892), 300),
    'xgift-green': ((24, 932, 146, 1042), 80),
    'xgift-red': ((158, 928, 264, 1044), 80),
    'xgift-blue': ((274, 924, 374, 1030), 80),
    'xgift-purple': ((372, 966, 456, 1054), 70),
    'xcane-a': ((428, 906, 522, 1070), 90, [(428, 960, 458, 1070)]),
    'xcane-b': ((524, 900, 592, 1070), 80),
    'xcane-green': ((586, 896, 642, 1068), 70),
    'wreath': ((648, 904, 820, 1072), 140),
    'xelf': ((824, 896, 980, 1092), 140),
    'bells': ((980, 906, 1108, 1020), 100),
    'bells-b': ((974, 1018, 1098, 1130), 100),
    'santa-hat': ((1104, 954, 1250, 1094), 110),
    'sock': ((996, 1108, 1124, 1234), 100),
    'xgingerbread': ((1140, 1096, 1248, 1228), 90),
    'cabin-small': ((18, 1054, 228, 1244), 160),
    'xgarland': ((228, 1040, 560, 1134), 300, [(520, 1040, 560, 1072), (372, 1040, 458, 1058)]),
    'sled': ((522, 1060, 732, 1246), 160, [(522, 1060, 560, 1112), (522, 1060, 530, 1246), (522, 1060, 732, 1074)]),
    'igloo': ((714, 1078, 970, 1246), 200, [(714, 1076, 970, 1090)]),
}
for name, spec in DECO.items():
    save(cut(spec[0], erase=spec[2] if len(spec) > 2 else ()), name, spec[1])

total = sum(os.path.getsize(os.path.join(OUT, n)) for n in os.listdir(OUT))
print('Sprites gesamt: %d Dateien, %.0f KB' % (len(os.listdir(OUT)), total / 1024))

# ---------------------------------------------------------------- Lauf-Animation der Rentiere
# Silhouetten 2–5 sind ein Galopp-Zyklus (Hufe in 4 Stellungen) → Filmstreifen, unten links bündig
frames = [Image.open(os.path.join(OUT, 'sleigh-%d.webp' % i)).convert('RGBA') for i in (2, 3, 4, 5)]
frames = [f.crop(f.getbbox()) for f in frames]
FW = max(f.size[0] for f in frames)
FH = max(f.size[1] for f in frames)
strip = Image.new('RGBA', (FW * 4, FH), (0, 0, 0, 0))
for i, f in enumerate(frames):
    strip.alpha_composite(f, (i * FW, FH - f.size[1]))
strip.save(os.path.join(OUT, 'sleigh-run.webp'), 'WEBP', quality=88, method=6)
print('Filmstreifen', FW, 'x', FH, '× 4')
