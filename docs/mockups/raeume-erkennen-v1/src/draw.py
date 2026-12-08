import json, sys
from PIL import Image, ImageDraw, ImageFont
data = json.load(open('rooms.json'))
TITLES = {'userLike': '1 Graue Wände, Türbögen, Treppe', 'lineDrawing': '2 Strichzeichnung', 'cadDouble': '3 CAD: Doppellinien, Schrift',
  'smallScale': '4 Kleiner Massstab', 'patio': '5 Terrassentür, offene Küche', 'corridor': '6 Flur zwischen Zimmern', 'simSample': '7 Beispielplan des Nachbaus'}
f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
cols = [(46,139,87),(0,122,204),(214,90,49),(150,80,190),(200,150,0),(0,150,150),(190,60,120),(90,110,40)]
tiles = []
for name in data:
    src = Image.open(f'{name}.pgm').convert('RGB'); im = src.resize((1000, round(1000 * src.height / src.width)))
    ov = Image.new('RGBA', im.size, (0,0,0,0)); d = ImageDraw.Draw(ov)
    for i, r in enumerate(data[name]):
        c = cols[i % len(cols)]
        pts = [tuple(p) for p in r['pts']]
        d.polygon(pts, fill=c + (60,), outline=c + (255,), width=3)
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        d.text((cx - 30, cy - 12), f'Raum {i+1}', fill=c + (255,), font=f)
    t = Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')
    ImageDraw.Draw(t).text((12, 8), TITLES.get(name, name), fill=(20, 20, 20), font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26))
    tiles.append(t)
cols_n = 3; rows_n = (len(tiles) + cols_n - 1) // cols_n
W = 1000 * cols_n + 20 * (cols_n + 1)
out = Image.new('RGB', (W, 820 * rows_n + 20), 'white')
for i, t in enumerate(tiles): out.paste(t, (20 + (i % cols_n) * 1020, 20 + (i // cols_n) * 820))
out.save(sys.argv[1] if len(sys.argv) > 1 else 'rooms.png'); print(out.size)
