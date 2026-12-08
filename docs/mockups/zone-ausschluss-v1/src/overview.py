# Beschriftete Übersicht aller Varianten am Handy (Aufruf im Ordner des Mockups: python3 src/overview.py)
from PIL import Image, ImageDraw, ImageFont

COLS = [("heute", "Heute"), ("a", "A: Ausschluss merken"), ("b", "B: Meldung mit Knopf"), ("c", "C: Schalter je Zone")]
W = 560
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30)
small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)


def fit(path):
    im = Image.open(path).convert("RGB")
    return im.resize((W, int(im.height * W / im.width)))


rows = [[fit(f"{k}-editor-handy.png") for k, _ in COLS]]
rows.append([fit(f"{k}-fenster-handy.png") if k in ("a", "c") else None for k, _ in COLS])
heights = [max(im.height for im in r if im) for r in rows]
gap, head, sub = 30, 70, 40
H = head + sum(heights) + sub * 2 + gap * 2
sheet = Image.new("RGB", (len(COLS) * (W + gap) + gap, H), "#f2f2f2")
d = ImageDraw.Draw(sheet)
for i, (_, title) in enumerate(COLS):
    d.text((gap + i * (W + gap), 20), title, fill="#111", font=font)
y = head
for r, (row, h, label) in enumerate(zip(rows, heights, ["Plan-Editor, Zone gewählt", "Fenster der Zone (nur A und C ändern es)"])):
    d.text((gap, y), label, fill="#555", font=small)
    y += sub
    for i, im in enumerate(row):
        x = gap + i * (W + gap)
        if im:
            sheet.paste(im, (x, y))
        else:
            d.rectangle([x, y, x + W, y + 200], outline="#bbb", width=2)
            d.text((x + 20, y + 85), "unverändert", fill="#888", font=small)
    y += h + gap
sheet.save("uebersicht.png")
print(sheet.size)
