"""
Neue Versionsnummer für alle eigenen CSS/JS-Dateien setzen (Cache-Busting).

GitHub Pages schickt Dateien mit "Cache-Control: max-age=600". Ohne Versionsnummer kann ein Handy
neues HTML mit altem CSS/JS mischen. Vor jedem Deploy ausführen:

    python3 tools/bump_version.py
"""
import os
import re
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
version = time.strftime('%Y%m%d%H%M')

pattern = re.compile(r'((?:href|src)=")((?!https?:|//|#)[^"?]+\.(?:css|js))(?:\?v=[0-9]+)?(")')
for name in sorted(os.listdir(ROOT)):
    if not name.endswith('.html') or name == 'example.html':
        continue
    path = os.path.join(ROOT, name)
    with open(path, encoding='utf-8') as f:
        html = f.read()
    new = pattern.sub(lambda m: m.group(1) + m.group(2) + '?v=' + version + m.group(3), html)
    if new != html:
        with open(path, 'w', encoding='utf-8') as f:
            f.write(new)
        print('aktualisiert:', name)

sw = os.path.join(ROOT, 'sw.js')
with open(sw, encoding='utf-8') as f:
    s = f.read()
s = re.sub(r"const CACHE = 'elfenhaus-[^']*';", "const CACHE = 'elfenhaus-" + version + "';", s)
# auch die vorab gespeicherten CSS/JS-Dateien mit Version ablegen (passend zum HTML)
s = re.sub(r"'(\./[^'?]+\.(?:css|js))(?:\?v=[0-9]+)?'", lambda m: "'" + m.group(1) + "?v=" + version + "'", s)
with open(sw, 'w', encoding='utf-8') as f:
    f.write(s)
print('Version', version)
