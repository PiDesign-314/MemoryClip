"""Draw the Memory Clip mark and export browser icon sizes (requires Pillow)."""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw

PROJECT = Path(__file__).resolve().parents[1]
OUTPUT = PROJECT / "extension" / "icons"
SCALE = 4


def arc(x, y, radius, start):
    return [
        (x + radius * cos(radians(angle)), y + radius * sin(radians(angle)))
        for angle in range(start, start + 181, 3)
    ]


def draw_mark():
    image = Image.new("RGBA", (128 * SCALE, 128 * SCALE))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((0, 0, image.width - 1, image.height - 1),
                           radius=30 * SCALE, fill="#0071e3")

    # A continuous stroke with a clear gap between the nested curves at 16 px.
    clip = [(42, 81)]
    clip += arc(64, 41, 22, 180)
    clip += arc(71, 86, 15, 0)
    clip += arc(64, 42, 8, 180)
    clip.append((72, 83))

    angle = radians(35)
    points = [
        ((64 + (x - 64) * cos(angle) - (y - 62) * sin(angle)) * SCALE,
         (64 + (x - 64) * sin(angle) + (y - 62) * cos(angle)) * SCALE)
        for x, y in clip
    ]
    stroke = 8 * SCALE
    radius = stroke / 2
    draw.line(points, fill="white", width=stroke)
    for x, y in points:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill="white")
    return image


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    image = draw_mark()
    for size in (16, 48, 128):
        image.resize((size, size), Image.Resampling.LANCZOS).save(
            OUTPUT / f"icon{size}.png", optimize=True
        )


if __name__ == "__main__":
    main()
