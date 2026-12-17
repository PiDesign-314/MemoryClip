"""Build portable extension ZIPs with manifest.json at the archive root."""
import argparse
from pathlib import Path
import json
import zipfile


ROOT = Path(__file__).resolve().parents[1]

PC_FILES = [
    "manifest.json", "background.js", "content.js", "xhs.js", "favorite-sites.js", "favorite-detector.js",
    "cover-image.js", "cover-fetch.js", "feedback.css", "shared.js", "memory-shortcuts.js", "ai.js", "backup.js",
    "ai-presets.js", "data-settings.js", "site-settings.js", "preview-refresh.js", "popup.html", "popup.css",
    "popup.js", "library.html", "library.css", "library.js", "library-suggestions.css", "library-suggestions.js",
    "memory-suggest.js", "suggestion-fan.js", "library-chat.css", "library-chat.js", "memory-chat.js",
    "chat-services.js", "popup-listbox.js", "collection-menu.js", "ui.css", "icons/icon16.png", "icons/icon48.png",
    "icons/icon128.png", "icons/sites/xiaohongshu.png", "icons/sites/zhihu.png", "icons/sites/douyin.png",
    "icons/sites/bilibili.png", "icons/sites/csdn.png", "icons/sites/weibo.png", "icons/sites/website.svg", "sound.js",
    "settings.html", "settings.css", "settings.js", "settings-nav.js", "appearance-settings.js",
    "shortcuts-settings.js", "folder-float.js", "folder-float.css", "audio/shutter.mp3", "audio/bottle.mp3",
    "detail-model.js", "detail.html", "detail.css", "detail.js", "memory-card.js", "memory-card.css",
    "export.html", "export.css", "export.js", "folder.js", "folder-settings.js",
]

PHONE_FILES = [
    item for item in PC_FILES if item not in (
        "memory-shortcuts.js", "shortcuts-settings.js", "folder-float.js", "folder-float.css",
        # The folder handle store needs the desktop folder APIs; the phone build
        # keeps the JSON backup path from 「数据与备份」 instead.
        "folder.js", "folder-settings.js",
    )
] + [
    "phone-preferences.js", "page-float.js", "phone-settings.js", "memory-text.js",
    "share.html", "share.css", "share.js",
    "memory-dialogue.html", "memory-dialogue.css", "memory-dialogue.js",
    "memory-conversations.js", "memory-conversations.css",
]


def build_zip(source_dir: Path, files: list[str], target: str, prefix: str) -> Path:
    manifest = json.loads((source_dir / "manifest.json").read_text(encoding="utf-8"))
    for file in files:
        if not (source_dir / file).is_file():
            raise FileNotFoundError(f"{source_dir.name}/{file}")
    output = ROOT / "dist" / target / f"{prefix}-v{manifest['version']}.zip"
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(source_dir / file, file)
    with zipfile.ZipFile(output) as archive:
        assert archive.testzip() is None
        assert "manifest.json" in archive.namelist()
    print(f"{output} ({output.stat().st_size} bytes)")
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=("all", "pc", "phone"), default="all")
    args = parser.parse_args()
    if args.target in ("all", "pc"):
        build_zip(ROOT / "extension", PC_FILES, "pc", "memory-clip-extension")
    if args.target in ("all", "phone"):
        build_zip(ROOT / "extension-mi-phone", PHONE_FILES, "phone", "memory-clip-mi-phone")


if __name__ == "__main__":
    main()
