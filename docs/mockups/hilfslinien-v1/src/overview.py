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


def sheet(items, cols, scale, file, crop=None, head=60, gap=28):
    imgs = []
    for t, f in items:
        i = Image.open(f)
        if crop:
            w, h = i.size
            i = i.crop((int(w * crop[0]), int(h * crop[1]), int(w * crop[2]), int(h * crop[3])))
        imgs.append((t, i.resize((int(i.width * scale), int(i.height * scale)), Image.LANCZOS)))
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


NAMES = {"heute": "Heute (keine Hilfslinien)", "a": "A: Linie zwischen den Sensoren", "b": "B: Linie über den ganzen Plan", "c": "C: wie A, dazu Mitte und Kanten von Bereichen und Zonen"}
sheet([(NAMES[k], f"{k}-computer.png") for k in ["heute", "a", "b", "c"]], 2, 0.6, "uebersicht-computer.png", crop=(0.08, 0.15, 0.66, 0.82))
sheet([(k.upper() if k != "heute" else "Heute", f"{k}-handy.png") for k in ["heute", "a", "b", "c"]], 4, 1.0, "uebersicht-handy.png", crop=(0, 0, 1, 0.42))
