# Draws the app icons (run: python tools/make-icons.py). Pillow only.
from PIL import Image, ImageDraw

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def art(size, full_bleed):
    S = size * 4                                  # draw big, then shrink = smooth edges
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bg = Image.new('RGBA', (S, S))
    top, bot = (86, 170, 226), (47, 93, 138)
    px = bg.load()
    for y in range(S):
        c = lerp(top, bot, y / S)
        for x in range(S): px[x, y] = c + (255,)
    mask = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(mask)
    if full_bleed: md.rectangle([0, 0, S, S], fill=255)
    else: md.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.23), fill=255)
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    k = 0.74 if full_bleed else 0.9                # keep the drawing inside the safe zone
    def P(x, y): return (S / 2 + (x - 0.5) * S * k, S / 2 + (y - 0.5) * S * k)
    def R(x0, y0, x1, y1, r, fill):
        a, b = P(x0, y0), P(x1, y1); d.rounded_rectangle([a[0], a[1], b[0], b[1]], radius=r * S * k, fill=fill)
    # ground shadow
    a, b = P(0.2, 0.83), P(0.8, 0.89); d.ellipse([a[0], a[1], b[0], b[1]], fill=(20, 40, 70, 90))
    # bus body (front view)
    R(0.25, 0.24, 0.75, 0.8, 0.08, (251, 248, 242, 255))
    R(0.25, 0.62, 0.75, 0.68, 0.0, (226, 85, 79, 255))          # coral stripe
    R(0.3, 0.31, 0.7, 0.55, 0.045, (159, 211, 230, 255))        # windscreen
    R(0.36, 0.205, 0.64, 0.26, 0.02, (242, 184, 75, 255))       # sign
    for cx in (0.335, 0.665):                                   # lights
        a, b = P(cx - 0.035, 0.705), P(cx + 0.035, 0.775); d.ellipse([a[0], a[1], b[0], b[1]], fill=(242, 184, 75, 255))
    R(0.29, 0.79, 0.39, 0.86, 0.025, (43, 50, 64, 255))         # wheels
    R(0.61, 0.79, 0.71, 0.86, 0.025, (43, 50, 64, 255))
    # sound waves on the windscreen
    w = int(S * k * 0.022)
    for i, r in enumerate((0.06, 0.11)):
        c = P(0.44, 0.43); rr = r * S * k
        d.arc([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], -50, 50, fill=(47, 93, 138, 255), width=w)
    c = P(0.4, 0.43); rr = 0.03 * S * k
    d.ellipse([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], fill=(47, 93, 138, 255))
    return img.resize((size, size), Image.LANCZOS)

art(192, False).save('icons/icon-192.png')
art(512, False).save('icons/icon-512.png')
art(512, True).save('icons/maskable-512.png')
art(180, True).convert('RGB').save('icons/apple-touch-icon.png')
art(32, False).save('icons/favicon-32.png')
print('icons done')
