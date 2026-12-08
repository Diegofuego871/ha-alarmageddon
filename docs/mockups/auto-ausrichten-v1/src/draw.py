# Zeichnet das Ergebnis des Machbarkeitstests: links die gezeichneten Formen, rechts nach "Auto-Ausrichten" (Aufruf siehe test.mjs)
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

here = Path(__file__).parent
plan = Image.open(here / "plan.pgm").convert("RGB")
data = json.loads((here / "result.json").read_text())
S = plan.width / 1000
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 34)
small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
COLORS = [(3, 155, 229), (0, 150, 136), (233, 30, 99), (103, 58, 183), (120, 120, 120)]


def panel(title: str, after: bool) -> Image.Image:
    im = plan.copy()
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for item, color in zip(data, COLORS):
        pts = item["after"] if after and item["after"] else item["before"]
        xy = [(p[0] * S, p[1] * S) for p in pts]
        d.polygon(xy, fill=color + (60,))
        d.line(xy + [xy[0]], fill=color + (255,), width=5)
        if after:
            cx, cy = sum(p[0] for p in xy) / len(xy), sum(p[1] for p in xy) / len(xy)
            text = f"{item['found']} von {item['edges']} Kanten" if item["after"] else "keine Linie: bleibt"
            d.text((cx - d.textlength(text, font=small) / 2, cy - 14), text, fill=(20, 20, 20, 255), font=small)
    im = Image.alpha_composite(im.convert("RGBA"), layer).convert("RGB")
    out = Image.new("RGB", (im.width, im.height + 70), "white")
    out.paste(im, (0, 70))
    ImageDraw.Draw(out).text((20, 16), title, fill=(20, 20, 20), font=font)
    return out


a, b = panel("Vorher: ungenau gezeichnet", False), panel("Nachher: Auto-Ausrichten", True)
sheet = Image.new("RGB", (a.width + b.width + 30, a.height), "white")
sheet.paste(a, (0, 0))
sheet.paste(b, (a.width + 30, 0))
sheet = sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS)
sheet.save(here.parent / "machbarkeit.png")
print(sheet.size)
