"""Builds the app icons (iOS and Windows) and the in-page button icon.

The iOS icon and the in-page button come from art/cover-source.webp. The Windows icon comes from
art/win-icon-source.png when that file is present, so the program on the desktop and in the task bar
wears the site's own mark; without it the cover is used for Windows too.

iOS app icons must be 1024x1024, opaque (no alpha). The in-page icon is a 160 px circle.
Run: python tools/make_icons.py
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art" / "cover-source.webp"
WINDOWS_SRC = ROOT / "art" / "win-icon-source.png"
APPICON_DIR = ROOT / "ios" / "WellChess" / "Assets.xcassets" / "AppIcon.appiconset"
WINDOWS_ICON = ROOT / "windows" / "app.ico"
WEB_ICON = ROOT / "src" / "assets" / "icon-160.png"


def main() -> None:
    im = Image.open(SRC).convert("RGB")
    side = min(im.size)
    left = (im.width - side) // 2
    top = (im.height - side) // 2
    im = im.crop((left, top, left + side, top + side))

    APPICON_DIR.mkdir(parents=True, exist_ok=True)
    im.resize((1024, 1024), Image.LANCZOS).save(APPICON_DIR / "AppIcon-1024.png", optimize=True)
    (APPICON_DIR / "Contents.json").write_text(json.dumps({
        "images": [{"filename": "AppIcon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
        "info": {"author": "xcode", "version": 1},
    }, indent=2))
    (APPICON_DIR.parent / "Contents.json").write_text(json.dumps({"info": {"author": "xcode", "version": 1}}, indent=2))

    sizes = [(s, s) for s in (16, 20, 24, 32, 40, 48, 64, 128, 256)]
    if WINDOWS_SRC.exists():
        Image.open(WINDOWS_SRC).convert("RGBA").save(WINDOWS_ICON, sizes=sizes)
    else:
        im.save(WINDOWS_ICON, sizes=sizes)

    small = im.resize((160, 160), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (160, 160), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, 159, 159), fill=255)
    small.putalpha(mask)
    WEB_ICON.parent.mkdir(parents=True, exist_ok=True)
    small.save(WEB_ICON, optimize=True)
    print("ok", APPICON_DIR / "AppIcon-1024.png", WEB_ICON, WEB_ICON.stat().st_size)


if __name__ == "__main__":
    main()
