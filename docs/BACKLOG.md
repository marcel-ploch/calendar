# Backlog – fertige Spiele, die noch kein Türchen haben

| Spiel | Dateien | Stand |
|---|---|---|
| Fäden ziehen (Wollfäden-Bild, Mona Lisa + Mainz, Glas-Look, Lupe) | `backlog-faeden.html`, `backlog-faeden.js`, Bilder in `assets/sandbild/` | Fertig gespielt und getestet. War für Türchen 15 geplant, am 14.12. durch den Krimi ersetzt. |

## So kommt ein Backlog-Spiel wieder in ein Türchen

1. `backlog-<name>.html` / `.js` in `tuerchen-<tag>.html` / `.js` umbenennen.
2. Im HTML `data-door="<tag>"`, Titel, Türnummer und Sperrdatum („erst am … Dezember“) anpassen.
3. In `house.js` (`CONTENT`) und `sw.js` (Cache-Liste) eintragen.
4. `python3 tools/bump_version.py` ausführen.

Bis dahin lässt sich das Spiel direkt aufrufen: `backlog-faeden.html?debug=true`.
