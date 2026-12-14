/* erzeugt von tools/make_krimi.py – nicht von Hand bearbeiten */
window.KRIMI = {
 "figuren": {
  "bruno": {
   "name": "Bruno",
   "bild": "assets/sprites/elf6-bruno.webp"
  },
  "fridolin": {
   "name": "Fridolin",
   "bild": "assets/sprites/elf6-fridolin.webp"
  },
  "lotte": {
   "name": "Lotte",
   "bild": "assets/sprites/elf6-lotte.webp"
  },
  "mira": {
   "name": "Mira",
   "bild": "assets/sprites/elf6-mira.webp"
  },
  "pip": {
   "name": "Pip",
   "bild": "assets/sprites/elf6-pip.webp"
  },
  "frosti": {
   "name": "Frosti",
   "bild": "assets/sprites/snowman.webp"
  },
  "lene": {
   "name": "Lene",
   "bild": "assets/sprites/gingerbread.webp"
  }
 },
 "faelle": [
  {
   "id": "plaetzchen",
   "titel": "Die genaschten Plätzchen",
   "intro": "Heute Morgen stand ein voller Teller Plätzchen im Elfenhaus – jetzt ist nur noch ein Krümel übrig! Wer hat genascht?",
   "gegenstand": {
    "id": "plaetzchen",
    "name": "Plätzchenteller",
    "nom": "Der Plätzchenteller",
    "sprite": "gingerbread"
   },
   "figuren": [
    "bruno",
    "lotte",
    "mira",
    "pip"
   ],
   "rooms": [
    "KKKSS",
    "KKKSS",
    "FFFSS",
    "BBFSS",
    "BBFFF"
   ],
   "furn": [
    "OTs.c",
    ".s.cc",
    "...sX",
    "b.c.s",
    "bs.R."
   ],
   "windows": [
    [
     0,
     0,
     "N"
    ],
    [
     0,
     4,
     "N"
    ],
    [
     2,
     4,
     "E"
    ],
    [
     4,
     0,
     "S"
    ],
    [
     3,
     0,
     "W"
    ]
   ],
   "raumnamen": {
    "K": "Küche",
    "S": "Stube",
    "F": "Flur",
    "B": "Kammer"
   },
   "hinweise": {
    "bruno": [
     "Ich war nördlich von Pip."
    ],
    "lotte": [
     "Ich war neben einem Regal."
    ],
    "mira": [
     "Ich war südlich von Bruno."
    ],
    "pip": [
     "Außer mir saß niemand auf einem Stuhl.",
     "Ich war östlich vom Plätzchenteller."
    ],
    "plaetzchen": [
     "Der Plätzchenteller lag östlich von Bruno."
    ]
   },
   "loesung": {
    "bruno": [
     1,
     0
    ],
    "lotte": [
     4,
     2
    ],
    "mira": [
     2,
     1
    ],
    "pip": [
     3,
     4
    ],
    "plaetzchen": [
     0,
     3
    ]
   },
   "taeter": "pip"
  },
  {
   "id": "glocke",
   "titel": "Rudolphs verschwundene Glocke",
   "intro": "Rudolph kann ohne seine silberne Glocke nicht losfliegen. Gestern Abend hing sie noch am Haken – wer hat sie mitgenommen?",
   "gegenstand": {
    "id": "glocke",
    "name": "Glocke",
    "nom": "Die Glocke",
    "sprite": "bells"
   },
   "figuren": [
    "bruno",
    "fridolin",
    "lotte",
    "mira",
    "pip"
   ],
   "rooms": [
    "WWWLLL",
    "WWWLLL",
    "WWFFFF",
    "SSFKKK",
    "SSFKKK",
    "SSFKKK"
   ],
   "furn": [
    "RT.sGG",
    ".Ts..c",
    "c....s",
    "..c.Ts",
    "bs.sT.",
    "b.cO.R"
   ],
   "windows": [
    [
     0,
     0,
     "N"
    ],
    [
     0,
     2,
     "N"
    ],
    [
     0,
     5,
     "N"
    ],
    [
     3,
     0,
     "W"
    ],
    [
     5,
     1,
     "S"
    ],
    [
     5,
     4,
     "S"
    ],
    [
     3,
     5,
     "E"
    ]
   ],
   "raumnamen": {
    "W": "Werkstatt",
    "L": "Lager",
    "F": "Flur",
    "S": "Schlafkammer",
    "K": "Küche"
   },
   "hinweise": {
    "bruno": [
     "Ich war westlich von Mira."
    ],
    "fridolin": [
     "Ich war nördlich von Lotte.",
     "Ich war östlich von Lotte."
    ],
    "lotte": [
     "Ich war im selben Raum wie Fridolin."
    ],
    "mira": [
     "Ich stand auf einem Teppich."
    ],
    "pip": [
     "Ich war westlich von Lotte.",
     "Ich war nicht in der Schlafkammer."
    ],
    "glocke": [
     "Die Glocke lag westlich von Bruno."
    ]
   },
   "loesung": {
    "bruno": [
     2,
     1
    ],
    "fridolin": [
     4,
     5
    ],
    "lotte": [
     5,
     4
    ],
    "mira": [
     3,
     2
    ],
    "pip": [
     0,
     3
    ],
    "glocke": [
     1,
     0
    ]
   },
   "taeter": "bruno"
  },
  {
   "id": "stern",
   "titel": "Der gestohlene Weihnachtsstern",
   "intro": "Der goldene Stern von der Spitze des großen Baums ist weg! Sieben Wichtel und Freunde waren im Haus. Einer von ihnen war mit dem Stern allein …",
   "gegenstand": {
    "id": "stern",
    "name": "Stern",
    "nom": "Der Stern",
    "sprite": "l-star"
   },
   "figuren": [
    "bruno",
    "fridolin",
    "lotte",
    "mira",
    "pip",
    "frosti",
    "lene"
   ],
   "rooms": [
    "WWWWPPPP",
    "WWWWPPPP",
    "WWWWPPPP",
    "FFFFFFFF",
    "KKKFSSSS",
    "KKKFSSSS",
    "BBBFSSSS",
    "BBBFSSSS"
   ],
   "furn": [
    "R.Ts.cGG",
    "..T..ccs",
    "s....R..",
    ".c..P...",
    "OT.c.cXc",
    ".s...cc.",
    "b.c.s..T",
    "bs.cR.sT"
   ],
   "windows": [
    [
     0,
     0,
     "N"
    ],
    [
     0,
     3,
     "N"
    ],
    [
     0,
     5,
     "N"
    ],
    [
     0,
     7,
     "N"
    ],
    [
     3,
     0,
     "W"
    ],
    [
     5,
     0,
     "W"
    ],
    [
     7,
     1,
     "S"
    ],
    [
     7,
     5,
     "S"
    ],
    [
     2,
     7,
     "E"
    ],
    [
     5,
     7,
     "E"
    ]
   ],
   "raumnamen": {
    "W": "Werkstatt",
    "P": "Postkammer",
    "F": "Flur",
    "K": "Küche",
    "B": "Bad",
    "S": "Wohnstube"
   },
   "hinweise": {
    "bruno": [
     "Ich war westlich von Mira.",
     "Ich war nördlich von Mira."
    ],
    "fridolin": [
     "Ich war westlich vom Stern.",
     "Ich war südlich vom Stern.",
     "Ich war östlich von Frosti."
    ],
    "lotte": [
     "Ich war östlich von Mira.",
     "Ich war neben einem Tisch."
    ],
    "mira": [
     "Ich war nördlich von Lene.",
     "Ich war westlich von Pip."
    ],
    "pip": [
     "Ich war nicht neben den Geschenken.",
     "Ich war nördlich vom Stern."
    ],
    "frosti": [
     "Ich war neben einem Regal."
    ],
    "lene": [
     "Ich war nördlich von Lotte.",
     "Ich war östlich vom Stern."
    ],
    "stern": [
     "Der Stern lag nördlich von Frosti."
    ]
   },
   "loesung": {
    "bruno": [
     1,
     0
    ],
    "fridolin": [
     6,
     5
    ],
    "lotte": [
     4,
     2
    ],
    "mira": [
     2,
     1
    ],
    "pip": [
     0,
     4
    ],
    "frosti": [
     7,
     3
    ],
    "lene": [
     3,
     7
    ],
    "stern": [
     5,
     6
    ]
   },
   "taeter": "fridolin"
  }
 ]
};
