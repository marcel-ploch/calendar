# Sprite-Prompts für Türchen 10 „Ab in den Sack!“

Drei Sprite-Sheets, jedes mit einem eigenen Prompt. Gib dem Bild-Agenten **zuerst den Stil-Block** und danach den Prompt des jeweiligen Sheets.
Die fertigen PNGs bitte so ablegen:

| Sheet | Dateiname | Inhalt |
|---|---|---|
| A | `tools/sprite-sheet-pins-objekte.png` | Geschenke, Schnee, Kohle, Zuckerstange, Holzbalken |
| B | `tools/sprite-sheet-pins-zonen.png` | Kamin + Flammen, Schredder, Schlitten + Sack |
| C | `tools/sprite-sheet-pins-kulisse.png` | Hintergrund, Rahmen-Deko, Sterne, Effekte |

---

## Stil-Block (bei jedem Sheet voranstellen)

```
STYLE GUIDE – use for every sprite in this sheet:
Cute, chunky, cartoon / comic style Christmas game art, like a cozy mobile puzzle game.
Thick dark-brown outlines (not black, about 3–4 px at 1024 px sheet size), soft cel shading
with 2–3 tones per color, a small white highlight on top-left of every object.
Light comes from the top-left. Pure 2D side view (camera looks straight at the objects,
no perspective, no isometric), because objects fall down under gravity.
Warm, saturated palette: Christmas red #dc2626, pine green #16a34a, royal blue #2563eb,
purple #9333ea, gold #fbbf24, cream #fef3c7, snow white #f8fbff, warm wood browns.
Rounded, soft, friendly shapes – "knuffig". No text, no letters, no numbers, no watermark,
no logos, no characters' faces unless asked.
Sprite sheet rules: every sprite stands alone with generous empty space around it (at least
40 px), nothing overlaps, nothing touches the edge of the image, no drop shadows on the
ground, no background scenery. Background must be fully TRANSPARENT (PNG with alpha).
If transparency is impossible, use one flat solid #FF00FF magenta background everywhere.
Arrange the sprites in a clean grid in the order listed.
```

---

## Sheet A – Spielobjekte (`sprite-sheet-pins-objekte.png`)

Diese Teile fallen, rollen und stapeln sich. Im Spiel sind sie sehr klein (ca. 12–16 px), sie brauchen also **klare, einfache Silhouetten** und kräftige Konturen.

```
Create a sprite sheet, 2048 x 2048 px, transparent background, in the style guide above.
Grid of 4 columns. Contents, row by row:

ROW 1 – Gift boxes (4 sprites): small square Christmas gift boxes seen exactly from the front,
each about 220 x 220 px, perfectly square silhouette, crossed ribbon and a small bow on top.
1) red box with gold ribbon, 2) green box with pink ribbon, 3) blue box with gold ribbon,
4) WHITE/very light grey box with white ribbon (neutral base for recoloring).
Bow must stay small and inside the square – the box must read as a square at 14 px size.

ROW 2 – Snowballs and coal (4 sprites, each about 200 x 200 px):
1) round snowball, white with soft light-blue shading and a little sparkle,
2) a second snowball variant, slightly lumpy,
3) a lump of black coal, roughly round, faceted, with a dull grey shine,
4) a second coal lump variant, with one tiny glowing orange ember crack (subtle).
All four must have an almost round outline (they behave like balls in physics).

ROW 3 – Candy cane pin, split into pieces so it can be stretched to any length:
1) a perfectly STRAIGHT horizontal candy cane shaft segment, 512 x 64 px, red and white
   diagonal stripes, glossy, seamless-tileable left-to-right (the left and right edges must
   continue the stripe pattern without a seam), no ends, no hook,
2) the candy cane END CAP: rounded tip, 64 x 64 px, matching the shaft,
3) the PULL HANDLE: a shiny golden ring with a tiny red bow, 160 x 160 px, ring opening
   empty (transparent), designed to sit at the end of the shaft,
4) the same golden handle ring, but glowing (soft warm yellow glow halo around it) for
   the "pull me" highlight state.

ROW 4 – Wooden beams (the level walls), also built from pieces:
1) a STRAIGHT horizontal wooden plank, 512 x 72 px, warm brown wood grain, two small iron
   nails, seamless-tileable left-to-right,
2) a snow cap strip that sits on top of the plank: 512 x 40 px, fluffy white snow with
   soft blue shading, bumpy top edge, flat bottom edge, seamless-tileable left-to-right,
3) a rounded plank END piece, 72 x 72 px, matching the plank (round wooden end grain),
4) a small icicle row, 256 x 48 px, hanging down from a flat top edge, tileable.
```

---

## Sheet B – Zonen (`sprite-sheet-pins-zonen.png`)

Ziel, Gefahren und ihre Zustände. Die Flammen brauche ich als **4 Animationsbilder** wie beim Rentierschlitten.

```
Create a sprite sheet, 2048 x 2048 px, transparent background, in the style guide above.

ROW 1 – Fireplace (hearth), front view:
1) an open brick fireplace, cozy and festive, about 640 x 420 px: red-brown brick frame,
   a little pine garland with red berries on the mantel, a DARK EMPTY fire opening in the
   middle (the inside of the opening is very dark brown, almost black, no flames, no logs),
   flat bottom,
2) a pile of 3 crossed firewood logs, 360 x 120 px, separate sprite, sits at the bottom of
   the opening,
3) the same log pile, but extinguished: charred, grey ash on top, wet dark spots, one thin
   wisp of grey-blue steam.

ROW 2 – Flame animation, 4 frames, all the SAME size 300 x 360 px, same baseline, aligned
in a perfectly even row so they can be cut into equal cells:
a lively cartoon campfire flame, yellow core, orange middle, red tips, the 4 frames show
one looping flicker cycle (tips leaning slightly left, center, right, center), bottom edge
flat and wide so it sits on the logs. No logs in these frames, only the flames.

ROW 3 – Shredder, front view, as a cute but dangerous elf-workshop machine:
1) the shredder housing, about 640 x 420 px: chunky grey-blue metal box with rivets,
   yellow-black warning stripe along the TOP edge, a little bent Christmas bow on one corner,
   an EMPTY rectangular dark slot across the middle where the rollers will sit
   (do not draw the rollers inside),
2) one shredder roller seen from the side: round steel gear with 8 sharp teeth and a dark hub,
   240 x 240 px, perfectly centered and rotationally symmetric (it will spin),
3) a little pile of colorful shredded paper strips and ribbon confetti, 300 x 100 px.

ROW 4 – Santa's sleigh with the gift sack (the goal):
1) a red wooden sleigh with golden curled runners, side view, facing right, about 760 x 300 px,
   WITHOUT the sack (empty seat area, flat top),
2) the BACK half of a big open brown-red sack: only the inner back wall of the opened sack,
   with dark inside, 520 x 360 px, the opening faces up and is very wide,
3) the FRONT half of the same sack: the front fabric with a golden rope rim along the top
   edge, 520 x 300 px, so that sprite 2 + sprite 3 stacked together look like one open sack
   and objects can fall between them,
4) the complete sack in one piece (back + front combined) on the sleigh, as a reference,
   about 760 x 520 px.
```

---

## Sheet C – Kulisse & UI (`sprite-sheet-pins-kulisse.png`)

Hintergrund hinter dem Spielfeld, Rahmen-Deko, Sterne der Auswertung und kleine Effekte.

```
Create a sprite sheet, 2048 x 2048 px, in the style guide above. Everything transparent
EXCEPT sprite 1, which is a full opaque background painting.

1) Background painting, 1000 x 1600 px (portrait, ratio exactly 5:8), fully opaque:
   the cozy interior back wall of Santa's workshop at night, very calm and low contrast so
   game objects stay readable: dark blue night window with stars in the upper half,
   soft dark wood paneling in the lower half, a hint of hanging fairy lights at the very top,
   a white snow drift along the bottom edge (bottom 10 %). Keep the middle area quiet –
   no strong details, no furniture, no characters. Dominant colors deep navy #0b1733 to
   #1d3557 and dark warm wood.
2) Corner decoration: a holly branch with 3 red berries and a small golden bell,
   320 x 320 px, designed for the TOP-LEFT corner of a frame (I will mirror it for the
   other corners).
3) A short garland of pine with small glowing warm light bulbs, 900 x 140 px, slightly
   sagging, for the top edge of the game board.
4) Result star FILLED: a chunky golden cartoon star with a white shine, 260 x 260 px.
5) Result star EMPTY: the same star shape, dull grey-blue, flat, 260 x 260 px.
6) Smoke puff: soft round grey cartoon cloud, 160 x 160 px.
7) Steam puff: soft round white-blue cartoon cloud, 160 x 160 px.
8) Spark: small 4-point golden-orange spark star, 96 x 96 px.
9) A small sleeping elf peeking over the edge of the board, holding a candy cane,
    260 x 200 px, only head, hands and hat visible, for a cute idle detail at the top
    corner of the board.
```

---

## Hinweise für den Bild-Agenten (falls Rückfragen kommen)

- **Größenverhältnisse sind wichtiger als exakte Pixel.** Ich schneide jedes Sheet per Skript aus und skaliere selbst.
- **Gleich große Zellen bei den Flammen sind Pflicht** (wie beim Rentier-Galopp), sonst ruckelt die Animation.
- **Die kachelbaren Teile müssen nahtlos sein** (Zuckerstangen-Schaft, Holzbalken, Schneekappe, Eiszapfen). Die Stangen und Balken haben im Spiel jede Länge und teils schräge Winkel.
- **Kein Schlagschatten auf dem Boden** und keine Perspektive. Die Teile werden gedreht und gestapelt.
- **Wenn nur ein Bild pro Durchlauf geht:** Sheet A ist am wichtigsten, dann B, dann C.
