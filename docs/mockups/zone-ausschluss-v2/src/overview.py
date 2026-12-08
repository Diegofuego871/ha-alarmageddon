# Beschriftete Übersicht am Handy (Aufruf im Ordner des Mockups: python3 src/overview.py)
from PIL import Image, ImageDraw, ImageFont

COLS = [("a1-handy.png", "A1: Runder Plus-Knopf"), ("a2-handy.png", "A2: Knopf \"Aufnehmen\""), ("a3-handy.png", "A3: Ankreuzen"),
        ("a1-nachher-handy.png", "A1 nach dem Tipp auf +")]
W, gap, head = 560, 30, 80
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30)
ims = []
for f, _ in COLS:
    im = Image.open(f).convert("RGB")
    ims.append(im.resize((W, int(im.height * W / im.width))))
sheet = Image.new("RGB", (len(COLS) * (W + gap) + gap, head + max(i.height for i in ims) + gap), "#f2f2f2")
d = ImageDraw.Draw(sheet)
for i, ((_, title), im) in enumerate(zip(COLS, ims)):
    x = gap + i * (W + gap)
    d.text((x, 24), title, fill="#111", font=font)
    sheet.paste(im, (x, head))
sheet.save("uebersicht.png")
print(sheet.size)
