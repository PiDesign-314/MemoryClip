from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'extension/settings.html').read_text(encoding='utf-8')
for asset in ('ui.css','settings.css','shared.js','favorite-sites.js','cover-image.js','sound.js','settings.js','settings-nav.js','appearance-settings.js','memory-shortcuts.js','shortcuts-settings.js','site-settings.js','preview-refresh.js','ai-presets.js','backup.js','data-settings.js','folder.js','folder-settings.js','icons/icon128.png'):
    html=html.replace(f'"{asset}"',f'"../extension/{asset}"')
html=html.replace('<script src="../extension/shared.js">','<script src="settings-mock.js"></script><script src="../extension/shared.js">')
html=html.replace('<script src="../extension/settings.js">','<script src="settings-player-mock.js"></script><script src="../extension/settings.js">')
html=html.replace('</body>','<pre id="test-results">RUNNING</pre><script src="settings-fixture.js"></script></body>')
(ROOT/'tests/settings-fixture.html').write_text(html,encoding='utf-8')
