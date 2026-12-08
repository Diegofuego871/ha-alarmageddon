# Übersichten (Computer und Handy), beschriftet. Aufruf im Ordner des Mockups: python3 src/overview.py
from PIL import Image, ImageDraw, ImageFont

BG, FG = (245, 246, 248), (30, 30, 30)


def font(size):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def sheet(items, cols, scale, file, head=60, gap=28):
    imgs = [(t, Image.open(f)) for t, f in items]
    imgs = [(t, i.resize((int(i.width * scale), int(i.height * scale)), Image.LANCZOS)) for t, i in imgs]
    rows = [imgs[i:i + cols] for i in range(0, len(imgs), cols)]
    cw = max(i.width for _, i in imgs)
    W = cols * cw + (cols + 1) * gap
    H = sum(head + max(i.height for _, i in r) + gap for r in rows) + gap
    out = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(out)
    y = gap
    for r in rows:
        x = gap
        for t, i in r:
            d.text((x, y + 10), t, fill=FG, font=font(30))
            out.paste(i, (x, y + head))
            x += cw + gap
        y += head + max(i.height for _, i in r) + gap
    out.save(file, optimize=True)


sheet([("Heute (90 %, Rand abgeschnitten)", "heute-computer.png"), ("A: ganze Breite (90 %, nichts abgeschnitten)", "a-computer.png"),
       ("A: 90° gedreht", "a-computer-gedreht.png"), ("B: 90° gedreht, ein Knopf", "b-computer-gedreht.png"),
       ("C: frei gedreht (78°)", "c-computer-frei.png")], 2, 0.5, "uebersicht-computer.png")
sheet([("Heute", "heute-handy.png"), ("A: nicht gedreht", "a-handy.png"), ("A: 90° gedreht", "a-handy-gedreht.png"),
       ("B: 90° gedreht", "b-handy-gedreht.png"), ("C: frei (78°)", "c-handy-frei.png")], 5, 1.0, "uebersicht-handy.png")
