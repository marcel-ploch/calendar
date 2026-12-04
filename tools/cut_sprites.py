"""
Schneidet die Grafiken aus tools/sprite-sheet.png aus und legt sie unter assets/sprites/ ab.

- entfernt die halbtransparenten Farbsäume der Freistellung (Alpha-Schwelle)
- Lastwagen (Draufsicht) werden um 180° gedreht (Führerhaus oben) und für 8/16/20 Plätze
  in der Länge gestreckt – nur das Dach, das Führerhaus bleibt unverzerrt
- Geschenke werden für alle 5 Spielfarben selektiv umgefärbt

Aufruf:  python3 tools/cut_sprites.py
"""
import colorsys
import json
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'sprite-sheet.png')
OUT = os.path.join(ROOT, 'assets', 'sprites')
os.makedirs(OUT, exist_ok=True)

sheet = Image.open(SRC).convert('RGBA')


def clean(img, thr=140):
    """Farbsäume weg: fast transparente Pixel ganz transparent, Kanten leicht geglättet."""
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


def cut(box, thr=140, erase=()):
    img = sheet.crop(box).copy()
    # störende Nachbar-Grafiken entfernen (absolute Koordinaten im Bogen)
    for ex in erase:
        x0, y0, x1, y1 = ex
        img.paste((0, 0, 0, 0), (max(0, x0 - box[0]), max(0, y0 - box[1]), max(0, x1 - box[0]), max(0, y1 - box[1])))
    return trim(clean(img, thr))


def save(img, name, max_side=None):
    if max_side and max(img.size) > max_side:
        s = max_side / max(img.size)
        img = img.resize((max(1, round(img.size[0] * s)), max(1, round(img.size[1] * s))), Image.LANCZOS)
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=88, method=6)
    return img.size


manifest = {}

# ---------- Lastwagen (Draufsicht, 3. Reihe) ----------
TRUCKS = {'rot': (30, 242, 118, 420), 'gruen': (152, 242, 240, 422), 'blau': (292, 242, 380, 422),
          'lila': (430, 242, 518, 422), 'gold': (546, 242, 634, 422)}
# Seitenverhältnis wie im Spiel: Breite 0.82, Länge L - 0.12 Zellen
for color, box in TRUCKS.items():
    t = cut(box).rotate(180)  # Führerhaus nach oben
    w, h = t.size
    # Übergang Führerhaus → Dach suchen: erste Zeile (von oben) mit überwiegend hellgrauem Dach
    px = t.load()
    split = None
    for y in range(int(h * 0.25), int(h * 0.7)):
        light = 0
        for x in range(int(w * 0.25), int(w * 0.75)):
            r, g, b, a = px[x, y]
            if a > 200 and min(r, g, b) > 150 and max(r, g, b) - min(r, g, b) < 40:
                light += 1
        if light > (w * 0.5) * 0.8:
            split = y
            break
    split = split or int(h * 0.42)
    cab = t.crop((0, 0, w, split + 4))
    rear_h = 8
    roof = t.crop((0, split + 4, w, h - rear_h))
    rear = t.crop((0, h - rear_h, w, h))
    for L in (2, 3):
        target_h = round(w * (L - 0.12) / 0.82)
        roof_h = max(4, target_h - cab.size[1] - rear_h)
        img = Image.new('RGBA', (w, target_h), (0, 0, 0, 0))
        img.alpha_composite(cab, (0, 0))
        img.alpha_composite(roof.resize((w, roof_h), Image.LANCZOS), (0, cab.size[1]))
        img.alpha_composite(rear, (0, cab.size[1] + roof_h))
        save(img, 'truck-%s-%d' % (color, L))
        manifest['truck-%d' % L] = {'w': w, 'h': target_h, 'cargoTop': cab.size[1], 'cargoBottom': cab.size[1] + roof_h}

# ---------- Geschenke in 5 Farben ----------
def recolor(img, src_hue, target, tol=0.09, sat_min=0.35):
    """Nur die Farbe der Schachtel ändern (Pixel nahe src_hue), Schleife bleibt."""
    out = img.copy()
    px = out.load()
    th, ts, tv = target
    for y in range(out.size[1]):
        for x in range(out.size[0]):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            d = min(abs(h - src_hue), 1 - abs(h - src_hue))
            if d < tol and s > sat_min:
                nr, ng, nb = colorsys.hsv_to_rgb(th, min(1, s * ts), min(1, v * tv))
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return out


gift_red = cut((556, 782, 634, 858))     # rot mit goldener Schleife
gift_green = cut((556, 688, 634, 780))   # grün mit roter Schleife
gift_blue = cut((662, 782, 744, 858))    # blau mit goldener Schleife
gifts = {
    'rot': gift_red,
    'gruen': gift_green,
    'blau': gift_blue,
    'lila': recolor(gift_blue, 0.6, (0.77, 1.0, 1.0), tol=0.08),
    'gold': recolor(gift_green, 0.33, (0.125, 1.15, 1.6), tol=0.1),
}
for c, g in gifts.items():
    save(g, 'gift-' + c, 72)

# ---------- Umgebung ----------
DECO = {
    'cabin': ((800, 812, 1088, 1072), 220, [(1020, 812, 1088, 950), (800, 812, 908, 906)]),
    'elf': ((410, 690, 540, 852), 120),
    'snowman': ((262, 690, 392, 840), 110),
    'tree': ((12, 676, 134, 848), 110),
    'tree2': ((134, 676, 256, 848), 110),
    'trees-small': ((1016, 826, 1146, 950), 100),
    'lamp': ((12, 874, 82, 1070), 110),
    'fence': ((474, 972, 802, 1068), 260),
    'fence-small': ((100, 874, 212, 966), 100),
    'bush': ((228, 866, 338, 982), 100),
    'bush-wide': ((464, 866, 618, 974), 130),
    'rocks': ((626, 878, 796, 988), 140),
    'snowpile': ((76, 976, 224, 1072), 120),
    'snowpile-flat': ((318, 1090, 466, 1152), 120),
    'snowpile-big': ((354, 1156, 492, 1240), 120),
    'cane-red': ((742, 688, 822, 810), 90),
    'cane-green': ((824, 688, 904, 830), 90),
    'gingerbread': ((902, 696, 988, 808), 90),
    'holly': ((708, 842, 896, 928), 150),
    'garland': ((1096, 20, 1226, 66), 200),
    'garland2': ((1096, 252, 1228, 300), 200),
    'garland3': ((1094, 438, 1232, 488), 200),
    'icicles': ((14, 1082, 182, 1188), 150),
    'cone': ((1182, 644, 1250, 730), 70),
    'roadblock': ((1066, 638, 1178, 724), 110),
    'hazard': ((638, 558, 752, 664), 90),
}
for name, spec in DECO.items():
    box, size = spec[0], spec[1]
    save(cut(box, erase=spec[2] if len(spec) > 2 else ()), name, size)

with open(os.path.join(OUT, 'sprites.json'), 'w') as f:
    json.dump(manifest, f, indent=1)

total = sum(os.path.getsize(os.path.join(OUT, n)) for n in os.listdir(OUT))
print('Dateien:', len(os.listdir(OUT)), 'Gesamt: %.0f KB' % (total / 1024))
print(json.dumps(manifest))
