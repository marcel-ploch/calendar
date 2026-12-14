"""Erzeugt die Fälle für Türchen 15 (Krimi im Elfenhaus) – Logikrätsel im Murdoku-Stil.

Regeln:
- In jeder Zeile und jeder Spalte steht genau eine Figur (auch der gesuchte Gegenstand zählt).
- Figuren stehen nur auf freiem Boden, Teppich, Stuhl oder Bett – nie auf Tisch, Ofen, Regal, Baum, Geschenken.
- Der Täter ist die einzige Figur, die mit dem Gegenstand im selben Raum war.
Jeder Fall hat genau eine Lösung (per Löser geprüft).

Aufruf: python3 tools/make_krimi.py  -> schreibt assets/krimi/faelle.js
"""
import json, random, sys, os

STAND = {'.': 'boden', 'c': 'teppich', 's': 'stuhl', 'b': 'bett'}
BLOCK = {'T': 'tisch', 'O': 'ofen', 'R': 'regal', 'X': 'baum', 'G': 'geschenke', 'P': 'pflanze'}
KIND_ALL = {**STAND, **BLOCK}

# ---------------------------------------------------------------- Fälle
FAELLE = [
    dict(
        id='plaetzchen', titel='Die genaschten Plätzchen',
        intro='Heute Morgen stand ein voller Teller Plätzchen im Elfenhaus – jetzt ist nur noch ein Krümel übrig! Wer hat genascht?',
        gegenstand=dict(id='plaetzchen', name='Plätzchenteller', nom='Der Plätzchenteller', sprite='gingerbread'),
        figuren=['bruno', 'lotte', 'mira', 'pip'],
        rooms=["KKKSS",
               "KKKSS",
               "FFFSS",
               "BBFSS",
               "BBFFF"],
        furn=["OTs.c",
              ".s.cc",
              "...sX",
              "b.c.s",
              "bs.R."],
        windows=[(0, 0, 'N'), (0, 4, 'N'), (2, 4, 'E'), (4, 0, 'S'), (3, 0, 'W')],
        raumnamen={'K': 'Küche', 'S': 'Stube', 'F': 'Flur', 'B': 'Kammer'},
        seed=11, tries=120, wantlevel=0,
    ),
    dict(
        id='glocke', titel='Rudolphs verschwundene Glocke',
        intro='Rudolph kann ohne seine silberne Glocke nicht losfliegen. Gestern Abend hing sie noch am Haken – wer hat sie mitgenommen?',
        gegenstand=dict(id='glocke', name='Glocke', nom='Die Glocke', sprite='bells'),
        figuren=['bruno', 'fridolin', 'lotte', 'mira', 'pip'],
        rooms=["WWWLLL",
               "WWWLLL",
               "WWFFFF",
               "SSFKKK",
               "SSFKKK",
               "SSFKKK"],
        furn=["RT.sGG",
              ".Ts..c",
              "c....s",
              "..c.Ts",
              "bs.sT.",
              "b.cO.R"],
        windows=[(0, 0, 'N'), (0, 2, 'N'), (0, 5, 'N'), (3, 0, 'W'), (5, 1, 'S'), (5, 4, 'S'), (3, 5, 'E')],
        raumnamen={'W': 'Werkstatt', 'L': 'Lager', 'F': 'Flur', 'S': 'Schlafkammer', 'K': 'Küche'},
        seed=23, tries=60, wantlevel=1,
    ),
    dict(
        id='stern', titel='Der gestohlene Weihnachtsstern',
        intro='Der goldene Stern von der Spitze des großen Baums ist weg! Sieben Wichtel und Freunde waren im Haus. Einer von ihnen war mit dem Stern allein …',
        gegenstand=dict(id='stern', name='Stern', nom='Der Stern', sprite='l-star'),
        figuren=['bruno', 'fridolin', 'lotte', 'mira', 'pip', 'frosti', 'lene'],
        rooms=["WWWWPPPP",
               "WWWWPPPP",
               "WWWWPPPP",
               "FFFFFFFF",
               "KKKFSSSS",
               "KKKFSSSS",
               "BBBFSSSS",
               "BBBFSSSS"],
        furn=["R.Ts.cGG",
              "..T..ccs",
              "s....R..",
              ".c..P...",
              "OT.c.cXc",
              ".s...cc.",
              "b.c.s..T",
              "bs.cR.sT"],
        windows=[(0, 0, 'N'), (0, 3, 'N'), (0, 5, 'N'), (0, 7, 'N'), (3, 0, 'W'), (5, 0, 'W'),
                 (7, 1, 'S'), (7, 5, 'S'), (2, 7, 'E'), (5, 7, 'E')],
        raumnamen={'W': 'Werkstatt', 'P': 'Postkammer', 'F': 'Flur', 'K': 'Küche', 'B': 'Bad', 'S': 'Wohnstube'},
        seed=37, tries=40, maxclues=3, wantlevel=1,
    ),
]

FIGUREN = {
    'bruno': dict(name='Bruno', bild='assets/sprites/elf6-bruno.webp'),
    'fridolin': dict(name='Fridolin', bild='assets/sprites/elf6-fridolin.webp'),
    'lotte': dict(name='Lotte', bild='assets/sprites/elf6-lotte.webp'),
    'mira': dict(name='Mira', bild='assets/sprites/elf6-mira.webp'),
    'pip': dict(name='Pip', bild='assets/sprites/elf6-pip.webp'),
    'frosti': dict(name='Frosti', bild='assets/sprites/snowman.webp'),
    'lene': dict(name='Lene', bild='assets/sprites/gingerbread.webp'),
}

DIRS4 = [(-1, 0), (1, 0), (0, -1), (0, 1)]
WINSIDE = {'N': (-1, 0), 'S': (1, 0), 'W': (0, -1), 'E': (0, 1)}


class Plan:
    def __init__(s, f):
        s.N = len(f['rooms'])
        s.rooms, s.furn = f['rooms'], f['furn']
        assert all(len(r) == s.N for r in s.rooms + s.furn)
        s.cells = [(r, c) for r in range(s.N) for c in range(s.N)]
        s.stand = [p for p in s.cells if s.furn[p[0]][p[1]] in STAND]
        s.win = set((r, c) for r, c, _ in f['windows'])
        for r, c, side in f['windows']:   # Fenster nur an Außenwänden
            dr, dc = WINSIDE[side]
            assert not (0 <= r + dr < s.N and 0 <= c + dc < s.N), (r, c, side)

    def kind(s, p): return KIND_ALL[s.furn[p[0]][p[1]]]
    def room(s, p): return s.rooms[p[0]][p[1]]

    def neigh_kinds(s, p):
        ks = set()
        for dr, dc in DIRS4:
            q = (p[0] + dr, p[1] + dc)
            if 0 <= q[0] < s.N and 0 <= q[1] < s.N:
                ks.add(s.kind(q))
        if p in s.win:
            ks.add('fenster')
        return ks


NEXT_KINDS = ['tisch', 'ofen', 'regal', 'baum', 'geschenke', 'pflanze', 'fenster', 'bett']
ON_KINDS = ['teppich', 'stuhl', 'bett', 'boden']


def unary_ok(plan, clue, p):
    t = clue[0]
    if t == 'auf': return plan.kind(p) == clue[1]
    if t == 'nichtauf': return plan.kind(p) != clue[1]
    if t == 'neben': return clue[1] in plan.neigh_kinds(p)
    if t == 'nichtneben': return clue[1] not in plan.neigh_kinds(p)
    if t == 'raum': return plan.room(p) == clue[1]
    if t == 'nichtraum': return plan.room(p) != clue[1]
    return True


def full_ok(plan, clue, me, pos):
    """pos: dict token->cell. Prüft alle Hinweisarten bei vollständiger Belegung."""
    t = clue[0]
    p = pos[me]
    if t in ('auf', 'nichtauf', 'neben', 'nichtneben', 'raum', 'nichtraum'):
        return unary_ok(plan, clue, p)
    if t == 'allein':
        return all(plan.room(q) != plan.room(p) for k, q in pos.items() if k != me)
    if t == 'einzigauf':
        return plan.kind(p) == clue[1] and all(plan.kind(q) != clue[1] for k, q in pos.items() if k != me)
    if t == 'gleicherraum':
        return plan.room(p) == plan.room(pos[clue[1]])
    if t == 'nichtgleicherraum':
        return plan.room(p) != plan.room(pos[clue[1]])
    if t == 'noerdlich': return p[0] < pos[clue[1]][0]
    if t == 'suedlich': return p[0] > pos[clue[1]][0]
    if t == 'westlich': return p[1] < pos[clue[1]][1]
    if t == 'oestlich': return p[1] > pos[clue[1]][1]
    raise ValueError(t)


def rules_ok(plan, pos, item):
    ir = plan.room(pos[item])
    others = [k for k, q in pos.items() if k != item and plan.room(q) == ir]
    return len(others) == 1


DEP = ('gleicherraum', 'nichtgleicherraum', 'noerdlich', 'suedlich', 'westlich', 'oestlich')


def partial_ok(plan, clue, me, pos):
    """Prüft einen Hinweis, soweit die nötigen Figuren schon stehen."""
    t = clue[0]
    if me not in pos: return True
    if t in DEP:
        return clue[1] not in pos or full_ok(plan, clue, me, pos)
    if t == 'allein':
        return all(plan.room(q) != plan.room(pos[me]) for k, q in pos.items() if k != me)
    if t == 'einzigauf':
        return plan.kind(pos[me]) == clue[1] and all(plan.kind(q) != clue[1] for k, q in pos.items() if k != me)
    return True


def solve(plan, tokens, clues, item, limit=2):
    """Sucht Lösungen (bis limit). clues: dict token->list of clues."""
    dom = {}
    for t in tokens:
        dom[t] = [p for p in plan.stand if all(unary_ok(plan, c, p) for c in clues.get(t, []))]
        if not dom[t]: return []
    order = sorted(tokens, key=lambda t: len(dom[t]))
    # welche Hinweise hängen an welchen Figuren
    watch = {t: [] for t in tokens}
    for t in tokens:
        for c in clues.get(t, []):
            if c[0] in ('allein', 'einzigauf'):
                for o in tokens: watch[o].append((t, c))
            else:
                watch[t].append((t, c))
                if c[0] in DEP: watch[c[1]].append((t, c))
    sols = []
    pos, rows, cols = {}, set(), set()
    room_cnt = {}

    def rec(i):
        if len(sols) >= limit: return
        if i == len(order):
            if rules_ok(plan, pos, item): sols.append(dict(pos))
            return
        t = order[i]
        for p in dom[t]:
            if p[0] in rows or p[1] in cols: continue
            pos[t] = p
            if all(partial_ok(plan, c, w, pos) for w, c in watch[t]):
                # Täterregel teilweise: im Raum des Gegenstands höchstens eine weitere Figur
                ok = True
                if item in pos:
                    ir = plan.room(pos[item])
                    if sum(1 for k, q in pos.items() if k != item and plan.room(q) == ir) > 1: ok = False
                if ok:
                    rows.add(p[0]); cols.add(p[1])
                    rec(i + 1)
                    rows.discard(p[0]); cols.discard(p[1])
            del pos[t]
    rec(0)
    return sols


class Contra(Exception):
    pass


def propagate(plan, tokens, clues, item, dom):
    """Engt Bereiche mit menschlichen Schlüssen ein. dom: token->set(cells). Wirft Contra."""
    N = plan.N
    rel = []
    for t in tokens:
        for c in clues.get(t, []):
            if c[0] in DEP: rel.append((t, c))
    changed = True
    while changed:
        changed = False
        def setd(t, new):
            nonlocal changed
            if not new: raise Contra()
            if new != dom[t]: dom[t] = new; changed = True
        # feste Zeile/Spalte -> bei anderen streichen
        for t in tokens:
            rows = {p[0] for p in dom[t]}; cols = {p[1] for p in dom[t]}
            for o in tokens:
                if o == t: continue
                if len(rows) == 1:
                    setd(o, {q for q in dom[o] if q[0] not in rows})
                if len(cols) == 1:
                    setd(o, {q for q in dom[o] if q[1] not in cols})
        # jede Zeile/Spalte braucht genau eine Figur
        for k in range(N):
            for ax in (0, 1):
                who = [t for t in tokens if any(p[ax] == k for p in dom[t])]
                if not who: raise Contra()
                if len(who) == 1:
                    setd(who[0], {p for p in dom[who[0]] if p[ax] == k})
        # Beziehungen
        for t, c in rel:
            o = c[1]
            setd(t, {p for p in dom[t] if any(q[0] != p[0] and q[1] != p[1] and full_ok(plan, c, t, {t: p, o: q}) for q in dom[o])})
            setd(o, {q for q in dom[o] if any(q[0] != p[0] and q[1] != p[1] and full_ok(plan, c, t, {t: p, o: q}) for p in dom[t])})
        # allein / einzigauf
        for t in tokens:
            for c in clues.get(t, []):
                if c[0] == 'allein':
                    setd(t, {p for p in dom[t] if not any(all(plan.room(q) == plan.room(p) for q in dom[o]) for o in tokens if o != t)})
                    rooms = {plan.room(p) for p in dom[t]}
                    if len(rooms) == 1:
                        R = next(iter(rooms))
                        for o in tokens:
                            if o != t: setd(o, {q for q in dom[o] if plan.room(q) != R})
                if c[0] == 'einzigauf':
                    for o in tokens:
                        if o != t: setd(o, {q for q in dom[o] if plan.kind(q) != c[1]})
        # Täterregel: im Raum des Gegenstands genau eine weitere Figur
        keep = set()
        for p in dom[item]:
            R = plan.room(p)
            can = [o for o in tokens if o != item and any(plan.room(q) == R for q in dom[o])]
            must = [o for o in tokens if o != item and all(plan.room(q) == R for q in dom[o])]
            if can and len(must) <= 1: keep.add(p)
        setd(item, keep)
    return dom


def human_level(plan, tokens, clues, item):
    """0 = nur mit direkten Schlüssen lösbar, 1 = braucht einmal "Was wäre wenn", 2 = schwerer."""
    dom = {t: {p for p in plan.stand if all(unary_ok(plan, c, p) for c in clues.get(t, []))} for t in tokens}
    try:
        propagate(plan, tokens, clues, item, dom)
    except Contra:
        return 9
    if all(len(d) == 1 for d in dom.values()): return 0
    progress = True
    while progress:
        progress = False
        for t in tokens:
            for p in list(dom[t]):
                if len(dom[t]) == 1: break
                trial = {k: set(v) for k, v in dom.items()}
                trial[t] = {p}
                try:
                    propagate(plan, tokens, clues, item, trial)
                except Contra:
                    dom[t].discard(p)
                    try:
                        propagate(plan, tokens, clues, item, dom)
                    except Contra:
                        return 9
                    progress = True
        if all(len(d) == 1 for d in dom.values()): return 1
    return 2


def candidates(plan, pos, me, tokens, item, raumnamen):
    p = pos[me]
    out = []
    k = plan.kind(p)
    out.append((('auf', k), 2 if k != 'boden' else 1))
    for kk in ['teppich', 'stuhl', 'bett']:
        if kk != k: out.append((('nichtauf', kk), 1))
    nk = plan.neigh_kinds(p)
    for kk in NEXT_KINDS:
        if kk in nk: out.append((('neben', kk), 3))
        else: out.append((('nichtneben', kk), 1.2))
    out.append((('raum', plan.room(p)), 1.5))
    for r in raumnamen:
        if r != plan.room(p): out.append((('nichtraum', r), 0.8))
    if all(plan.room(q) != plan.room(p) for kk, q in pos.items() if kk != me):
        out.append((('allein',), 2.5))
    if k != 'boden' and all(plan.kind(q) != k for kk, q in pos.items() if kk != me):
        out.append((('einzigauf', k), 2.5))
    for o in tokens:
        if o == me: continue
        q = pos[o]
        if plan.room(q) == plan.room(p):
            if item not in (me, o): out.append((('gleicherraum', o), 2))
        else: out.append((('nichtgleicherraum', o), 1))
        if p[0] < q[0]: out.append((('noerdlich', o), 2.5))
        if p[0] > q[0]: out.append((('suedlich', o), 2.5))
        if p[1] < q[1]: out.append((('westlich', o), 2.5))
        if p[1] > q[1]: out.append((('oestlich', o), 2.5))
    return out


def wpick(rng, cands):
    tot = sum(w for _, w in cands)
    x = rng.random() * tot
    for c, w in cands:
        x -= w
        if x <= 0: return c
    return cands[-1][0]


def random_solution(rng, plan, tokens, item):
    for _ in range(20000):
        perm = list(range(plan.N)); rng.shuffle(perm)
        cells = [(r, perm[r]) for r in range(plan.N)]
        if not all(plan.furn[r][c] in STAND for r, c in cells): continue
        rng.shuffle(cells)
        pos = dict(zip(tokens, cells))
        if rules_ok(plan, pos, item):
            return pos
    return None


def build_clues(rng, plan, pos, tokens, item, f):
    cands = {t: candidates(plan, pos, t, tokens, item, f['raumnamen']) for t in tokens}
    cands[item] = [c for c in cands[item] if c[0][0] != 'allein']
    clues = {t: [] for t in tokens}
    for t in f['figuren']:            # jede Figur sagt zuerst etwas
        clues[t].append(wpick(rng, cands[t]))
    for _ in range(60):
        sols = solve(plan, tokens, clues, item)
        if len(sols) == 1: break
        other = sols[0] if sols[0] != pos else sols[1]
        # Hinweis wählen, der die falsche Lösung ausschließt, bevorzugt bei Figuren mit wenig Hinweisen
        opts = []
        for t in tokens:
            if len(clues[t]) >= f.get('maxclues', 2): continue
            for c, w in cands[t]:
                if c in clues[t]: continue
                if not full_ok(plan, c, t, other):
                    opts.append((t, c, w / (1 + 2 * len(clues[t]))))
        if not opts: return None
        tot = sum(o[2] for o in opts); x = rng.random() * tot
        for t, c, w in opts:
            x -= w
            if x <= 0: break
        clues[t].append(c)
    else:
        return None
    if len(solve(plan, tokens, clues, item)) != 1: return None
    # überflüssige Hinweise entfernen (aber jede Figur behält einen)
    flat = [(t, c) for t in tokens for c in clues[t]]
    rng.shuffle(flat)
    for t, c in flat:
        if t in f['figuren'] and len(clues[t]) == 1: continue
        clues[t].remove(c)
        if len(solve(plan, tokens, clues, item)) != 1: clues[t].append(c)
    return clues


def make_case(f):
    rng = random.Random(f['seed'])
    plan = Plan(f)
    item = f['gegenstand']['id']
    tokens = f['figuren'] + [item]
    best = None
    for attempt in range(f.get('tries', 120)):
        pos = random_solution(rng, plan, tokens, item)
        clues = build_clues(rng, plan, pos, tokens, item, f)
        if not clues: continue
        lvl = human_level(plan, tokens, clues, item)
        if lvl > f.get('maxlevel', 1): continue
        score = difficulty(plan, tokens, clues, item) + (8 if lvl == f.get('wantlevel', 0) else 0)
        if best is None or score > best[0]:
            best = (score, pos, clues)
            print('   Versuch', attempt, 'Level', lvl, 'Score', score, flush=True)
    score, pos, clues = best
    thief = [k for k, q in pos.items() if k != item and plan.room(q) == plan.room(pos[item])][0]
    return plan, pos, clues, thief, score


def difficulty(plan, tokens, clues, item):
    """Grobe Schwierigkeit: wie groß die Suchräume nach den Einzelhinweisen bleiben, plus Beziehungs-Hinweise."""
    sc = 0
    for t in tokens:
        d = [p for p in plan.stand if all(unary_ok(plan, c, p) for c in clues.get(t, []))]
        sc += min(len(d), 12)
        for c in clues.get(t, []):
            if c[0] in ('noerdlich', 'suedlich', 'westlich', 'oestlich', 'gleicherraum', 'nichtgleicherraum', 'allein', 'einzigauf'):
                sc += 3
            if c[0] == 'raum': sc -= 3
        if len(clues.get(t, [])) > 1: sc -= 4
    return sc


# ---------------------------------------------------------------- Texte
ART = {  # (Dativ mit unbestimmtem Artikel, "auf"-Formulierung)
    'tisch': 'einem Tisch', 'ofen': 'dem Ofen', 'regal': 'einem Regal', 'baum': 'dem Weihnachtsbaum',
    'geschenke': 'den Geschenken', 'pflanze': 'dem Mistelzweig', 'fenster': 'einem Fenster', 'bett': 'einem Bett',
}
AUF_ICH = {'teppich': 'Ich stand auf einem Teppich.', 'stuhl': 'Ich saß auf einem Stuhl.',
           'bett': 'Ich lag auf einem Bett.', 'boden': 'Ich stand auf dem freien Boden.'}
NICHTAUF_ICH = {'teppich': 'Ich stand nicht auf einem Teppich.', 'stuhl': 'Ich saß nicht auf einem Stuhl.',
                'bett': 'Ich lag nicht auf einem Bett.'}
EINZIG_ICH = {'teppich': 'Außer mir stand niemand auf einem Teppich.', 'stuhl': 'Außer mir saß niemand auf einem Stuhl.',
              'bett': 'Außer mir lag niemand auf einem Bett.'}
AUF_IT = {'teppich': 'lag auf einem Teppich.', 'stuhl': 'lag auf einem Stuhl.', 'bett': 'lag auf einem Bett.',
          'boden': 'lag auf dem freien Boden.'}


def text(f, me, clue):
    rn = f['raumnamen']
    item = f['gegenstand']
    name = lambda t: item['nom'] if t == item['id'] else FIGUREN[t]['name']
    dname = lambda t: ('dem ' + item['name'] if item['nom'].startswith('Der') else 'der ' + item['name']) if t == item['id'] else FIGUREN[t]['name']
    room_in = lambda r: ('im ' if rn[r] in ('Flur', 'Lager') else 'in der ') + rn[r]
    t = clue[0]
    if me == item['id']:
        subj = item['nom']
        if t == 'auf': return subj + ' ' + AUF_IT[clue[1]]
        if t == 'nichtauf': return subj + ' lag nicht auf einem ' + {'teppich': 'Teppich', 'stuhl': 'Stuhl', 'bett': 'Bett'}[clue[1]] + '.'
        if t == 'neben': return subj + ' lag neben ' + ART[clue[1]] + '.'
        if t == 'nichtneben': return subj + ' lag nicht neben ' + ART[clue[1]] + '.'
        if t == 'raum': return subj + ' war ' + room_in(clue[1]) + '.'
        if t == 'nichtraum': return subj + ' war nicht ' + room_in(clue[1]) + '.'
        if t == 'einzigauf': return subj + ' war das Einzige auf einem ' + {'teppich': 'Teppich', 'stuhl': 'Stuhl', 'bett': 'Bett'}[clue[1]] + '.'
        rel = {'noerdlich': 'nördlich von', 'suedlich': 'südlich von', 'westlich': 'westlich von', 'oestlich': 'östlich von'}
        if t in rel: return subj + ' lag ' + rel[t] + ' ' + name(clue[1]) + '.'
        if t == 'gleicherraum': return subj + ' war im selben Raum wie ' + name(clue[1]) + '.'
        if t == 'nichtgleicherraum': return subj + ' war nicht im selben Raum wie ' + name(clue[1]) + '.'
        raise ValueError(clue)
    if t == 'auf': return AUF_ICH[clue[1]]
    if t == 'nichtauf': return NICHTAUF_ICH[clue[1]]
    if t == 'neben': return 'Ich war neben ' + ART[clue[1]] + '.'
    if t == 'nichtneben': return 'Ich war nicht neben ' + ART[clue[1]] + '.'
    if t == 'raum': return 'Ich war ' + room_in(clue[1]) + '.'
    if t == 'nichtraum': return 'Ich war nicht ' + room_in(clue[1]) + '.'
    if t == 'allein': return 'Ich war ganz allein in einem Raum.'
    if t == 'einzigauf': return EINZIG_ICH[clue[1]]
    rel = {'noerdlich': 'nördlich von', 'suedlich': 'südlich von', 'westlich': 'westlich von', 'oestlich': 'östlich von'}
    if t in rel: return 'Ich war ' + rel[t] + ' ' + dname(clue[1]) + '.'
    wie = lambda t: (item['nom'][0].lower() + item['nom'][1:]) if t == item['id'] else FIGUREN[t]['name']
    if t == 'gleicherraum': return 'Ich war im selben Raum wie ' + wie(clue[1]) + '.'
    if t == 'nichtgleicherraum': return 'Ich war nicht im selben Raum wie ' + wie(clue[1]) + '.'
    raise ValueError(clue)


def main():
    out = dict(figuren=FIGUREN, faelle=[])
    old = {}
    if os.path.exists('assets/krimi/faelle.js'):
        txt = open('assets/krimi/faelle.js').read()
        old = {c['id']: c for c in json.loads(txt[txt.index('{'):txt.rindex('}') + 1])['faelle']}
    only = sys.argv[1:]
    for f in FAELLE:
        if only and f['id'] not in only and f['id'] in old:
            out['faelle'].append(old[f['id']]); continue
        plan, pos, clues, thief, score = make_case(f)
        tokens = f['figuren'] + [f['gegenstand']['id']]
        assert len(solve(plan, tokens, clues, f['gegenstand']['id'], limit=3)) == 1
        print('==', f['titel'], flush=True); print('  ', f['titel'], plan.N, 'x', plan.N, 'Score', score, 'Täter', thief)
        for r in range(plan.N):
            line = ''
            for c in range(plan.N):
                k = [t for t, q in pos.items() if q == (r, c)]
                line += (k[0][:2].upper() if k else ' ' + plan.furn[r][c]) + ' '
            print('   ', line, '  ', plan.rooms[r])
        for t in tokens:
            for c in clues.get(t, []):
                print('   ', t, ':', text(f, t, c))
        out['faelle'].append(dict(
            id=f['id'], titel=f['titel'], intro=f['intro'], gegenstand=f['gegenstand'],
            figuren=f['figuren'], rooms=f['rooms'], furn=f['furn'], windows=f['windows'],
            raumnamen=f['raumnamen'],
            hinweise={t: [text(f, t, c).replace(' von dem ', ' vom ') for c in clues.get(t, [])] for t in tokens},
            loesung={t: list(pos[t]) for t in tokens}, taeter=thief,
        ))
    os.makedirs('assets/krimi', exist_ok=True)
    with open('assets/krimi/faelle.js', 'w') as fh:
        fh.write('/* erzeugt von tools/make_krimi.py – nicht von Hand bearbeiten */\nwindow.KRIMI = ' +
                 json.dumps(out, ensure_ascii=False, indent=1) + ';\n')


if __name__ == '__main__':
    main()
