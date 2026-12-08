# Beschriftete Übersicht am Handy (Aufruf im Ordner des Mockups: python3 src/overview.py)
from PIL import Image, ImageDraw, ImageFont

COLS = [("a-leer-handy.png", "A: leere Liste"), ("a-vorschlag-handy.png", "A: Vorschläge"), ("a-nachher-handy.png", "A: übernommen"),
        ("b-handy.png", "B: Fenster"), ("c-handy.png", "C: sofort angelegt")]
W, gap, head = 520, 30, 80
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
