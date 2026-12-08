# Übersichten der Varianten (Handy und Computer), beschriftet. Aufruf im Ordner des Mockups: python3 src/overview.py
from PIL import Image, ImageDraw, ImageFont

NAMES = {"heute": "Heute", "a": "A: Pille in der Ecke", "b": "B: Plakette am Symbol", "c": "C: Zahl ohne Pille"}
BG, FG = (17, 17, 17), (230, 230, 230)


def font(size):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def grid(rows, cols, cell, scale, file, head=56, gap=24):
    imgs = {(r, c): Image.open(cell(r, c)) for r in rows for c in cols}
    imgs = {k: v.resize((int(v.width * scale), int(v.height * scale)), Image.LANCZOS) for k, v in imgs.items()}
    cw = [max(imgs[(r, c)].width for r in rows) for c in cols]
    rh = [max(imgs[(r, c)].height for c in cols) for r in rows]
    W = sum(cw) + gap * (len(cols) + 1)
    H = sum(rh) + (head + gap) * len(rows) + gap
    out = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(out)
    y = gap
    for i, r in enumerate(rows):
        x = gap
        for j, c in enumerate(cols):
            d.text((x, y + 8), f"{NAMES.get(r, r) if j == 0 else ''}{' · ' if j == 0 else ''}{c[1]}" if isinstance(c, tuple) else NAMES[c], fill=FG, font=font(30))
            out.paste(imgs[(r, c)], (x, y + head))
            x += cw[j] + gap
        y += head + rh[i] + gap
    out.save(file, optimize=True)


# Handy: Spalten = Varianten, Zeilen = Fenster der Zone, Sensorliste
grid(["fenster", "liste"], ["heute", "a", "b", "c"], lambda r, c: f"{c}-{r}-handy.png", 1.0, "uebersicht-handy.png")
# Computer: Zeilen = Varianten, Spalten = Fenster der Zone, Sensorliste
grid(["heute", "a", "b", "c"], [("fenster", "Fenster der Zone"), ("liste", "Sensorliste")], lambda r, c: f"{r}-{c[0]}-computer.png", 0.75,
     "uebersicht-computer.png")
