# Sprite-Prompts für Türchen 11 „Elfen-Lieferdienst“

Vier Sprite-Sheets. Gib dem Bild-Agenten **zuerst den Stil-Block** und danach den Prompt des jeweiligen Sheets.
Die fertigen PNGs bitte so ablegen:

| Sheet | Dateiname | Inhalt |
|---|---|---|
| A | `tools/sprite-sheet-runner-elfen.png` | Elfen (Laufbilder von hinten) und der Grinch |
| B | `tools/sprite-sheet-runner-familie.png` | Mädchen, Junge, Mutter, Vater (Laufbilder von vorne) |
| C | `tools/sprite-sheet-runner-grosseltern.png` | Oma, Opa (Laufbilder) und alle „Freude“-Posen |
| D | `tools/sprite-sheet-runner-geschenke.png` | die 7 Sondergeschenke und das Geschenkpapier |

**So werden die Bilder im Spiel benutzt:**
- Die Kamera schaut schräg von oben (etwa 35–40°) auf eine Straße, wie bei Crowd-Runner-Spielen.
- Die Elfen sieht man **von hinten**, die Familien und der Grinch kommen **von vorne** entgegen.
- Jede Figur steht als flaches Bild in der 3D-Welt. Darum müssen alle Bilder einer Figur **exakt gleich groß** sein, mit den **Füßen auf derselben Grundlinie**. Sonst zappelt die Figur.

---

## Stil-Block (bei jedem Sheet voranstellen)

```
STYLE GUIDE – use for every sprite in this sheet:
High-quality stylized 3D render, like characters from a premium mobile crowd-runner game
(soft, rounded, Pixar-like 3D look, realistic materials: fabric, fur, felt, skin with soft
subsurface shading), cozy Christmas theme. Soft warm key light from the top-left, gentle rim
light, no hard outlines, no cel shading.
CAMERA: every character is seen from slightly ABOVE, camera tilted about 35 degrees downward,
like a top-down third-person runner game camera. Orthographic-looking, no strong perspective
distortion.
SPRITE SHEET RULES: a clean grid of EQUAL cells (exact sizes given below). Each character is
centered in its cell, all frames of the same character have the SAME scale, the SAME height,
and the feet touch the SAME baseline (bottom 6 % of the cell). Nothing crosses cell borders.
Fully TRANSPARENT background (PNG with alpha). If transparency is impossible, use one flat
solid #FF00FF magenta background everywhere. No ground, no cast shadow on the floor, no text,
no letters, no logos, no watermark, no frame lines between cells.
```

---

## Sheet A – Elfen und Grinch (`sprite-sheet-runner-elfen.png`)

```
Create a sprite sheet, 2048 x 2048 px, 4 columns x 4 rows, every cell exactly 512 x 512 px,
transparent background, in the style guide above.

ROW 1 – Christmas elf (boy), seen from BEHIND, walking/running AWAY from the camera, 4-frame
walk cycle (frame 1: left foot forward, frame 2: passing, frame 3: right foot forward,
frame 4: passing). Green tunic with golden buttons and a dark leather belt, red-and-white
striped stockings, curled-toe felt boots, a tall floppy red pointed hat with a white pompom,
pointy ears visible from behind, a small brown gift sack over one shoulder. Character about
380 px tall inside the cell.

ROW 2 – Christmas elf (girl), same style, same size, same camera, seen from BEHIND walking away,
4-frame walk cycle: red tunic with white fur trim, green striped stockings, braided hair under
a green pointed hat with a golden bell, a small wrapped present held in one hand, ready to
throw.

ROW 3 – A grumpy green Christmas grouch (a shaggy, furry green creature with a long face,
yellow eyes, mischievous wide grin, wearing a worn red Santa coat with white fur trim and a
droopy Santa hat), seen from the FRONT, walking TOWARDS the camera, 4-frame walk cycle,
hunched posture, long fingers. He is BIG: about 470 px tall inside the cell.
Original design – do not copy any existing movie or book character.

ROW 4 – the same green grouch, 4 single poses, same size and camera:
1) roaring angrily with arms raised, 2) hit/startled (squinting, leaning back),
3) suddenly happy: a big warm smile, hugging a wrapped present, a glowing red heart in his
chest, 4) waving goodbye happily.
```

---

## Sheet B – Familie (`sprite-sheet-runner-familie.png`)

```
Create a sprite sheet, 2048 x 2048 px, 4 columns x 4 rows, every cell exactly 512 x 512 px,
transparent background, in the style guide above.
All characters are seen from the FRONT, walking TOWARDS the camera, hopeful and expectant
facial expression (they are waiting for Christmas presents), 4-frame walk cycle per row
(frame 1: left foot forward, frame 2: passing, frame 3: right foot forward, frame 4: passing).
Winter clothing, bright friendly colors.

ROW 1 – little girl, about 7 years old, pink winter jacket, white knitted hat with pompom,
mittens, scarf. Character about 250 px tall.
ROW 2 – little boy, about 8 years old, blue puffer jacket, red beanie, green scarf,
snow boots. Character about 265 px tall.
ROW 3 – mother, about 35, long camel-colored winter coat, red knitted scarf, brown hair in a
ponytail. Character about 400 px tall.
ROW 4 – father, about 38, dark green parka, grey beanie, short beard, holding a thermos cup.
Character about 420 px tall.
```

---

## Sheet C – Großeltern und Freude-Posen (`sprite-sheet-runner-grosseltern.png`)

```
Create a sprite sheet, 2048 x 2048 px, 4 columns x 4 rows, every cell exactly 512 x 512 px,
transparent background, in the style guide above.

ROW 1 – grandmother, about 75, seen from the FRONT walking TOWARDS the camera, 4-frame slow
walk cycle, purple wool coat, knitted beret, round glasses, grey hair bun, a small handbag.
Character about 370 px tall.
ROW 2 – grandfather, about 78, seen from the FRONT walking TOWARDS the camera, 4-frame slow
walk cycle with a wooden walking cane, brown tweed coat, flat cap, white mustache.
Character about 390 px tall.
ROW 3 – HAPPY poses, seen from the front, each person joyfully holding a wrapped Christmas
present up in the air, big smile (same outfits and sizes as before):
1) the little girl, 2) the little boy, 3) the mother, 4) the father.
ROW 4 – HAPPY poses: 1) the grandmother hugging a present, 2) the grandfather lifting a present
and his cane, 3) a small red glossy heart (about 160 px), 4) a golden sparkle burst
(about 220 px).
(Girl: pink jacket, white hat. Boy: blue puffer jacket, red beanie. Mother: camel coat, red
scarf. Father: dark green parka, grey beanie, beard.)
```

---

## Sheet D – Sondergeschenke (`sprite-sheet-runner-geschenke.png`)

```
Create a sprite sheet, 2048 x 2048 px, 4 columns x 4 rows, every cell exactly 512 x 512 px,
transparent background, in the style guide above, but here the camera looks at the objects
from the FRONT and slightly above (about 20 degrees). Each object is a shiny "reward" item
floating on its own, about 360 px wide, with a soft golden glow behind it.

ROW 1: 1) a red toy race car, 2) a cuddly brown teddy bear with a red bow,
3) a big box of colorful plastic building bricks with a few loose bricks,
4) a shiny red children's bicycle.
ROW 2: 1) a white quadcopter drone, 2) a sleek tablet with a glowing colorful screen,
3) a white next-generation home video game console standing upright together with a black
wireless controller and a game case with a sunny neon city on the cover
(no real logos, no text), 4) a golden trophy with a star (for "all gifts unlocked").
ROW 3: 1) a seamless, tileable square of luxurious golden Christmas wrapping paper with
subtle embossed stars, filling the whole cell edge to edge (opaque, no transparency),
2) a seamless, tileable square of red satin ribbon pattern (a vertical ribbon band through
the middle, opaque), 3) a big decorative red bow, front view, 4) a glowing blue "+1" magic
crystal tile (a translucent blue glass slab with a soft inner glow, no text).
ROW 4: leave empty.
```

---

## Hinweise für den Bild-Agenten (falls Rückfragen kommen)

- **Gleich große Zellen und gleiche Grundlinie sind Pflicht.** Ich schneide jedes Sheet per Skript in feste Zellen.
- **Laufzyklen:** Bild 1 und 3 sind die Schrittstellungen, Bild 2 und 4 die Zwischenstellungen. Die Figur darf zwischen den Bildern nicht wandern oder ihre Größe ändern.
- **Blickrichtung ist wichtig:** Elfen von hinten (sie laufen vom Spieler weg), alle anderen von vorne (sie kommen entgegen).
- **Wenn nur ein Bild pro Durchlauf geht:** Reihenfolge A, B, C, D.
