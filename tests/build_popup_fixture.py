"""Use the production popup markup and scripts in a local browser fixture."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / "extension/popup.html").read_text(encoding="utf-8")
for asset in ("ui.css", "popup.css", "shared.js", "sound.js", "popup.js", "icons/icon128.png"):
    html = html.replace(f'"{asset}"', f'"../extension/{asset}"')
html = html.replace('<script src="../extension/shared.js">',
                    '<script src="popup-mock.js"></script>\n  <script src="../extension/shared.js">')
html = html.replace('</body>', '<script src="popup-case.js"></script>\n</body>')
(ROOT / "tests/popup-case.html").write_text(html, encoding="utf-8")
