"""Draws the demo's made-up camera photos (demo/photos). Needs: pip install cairocffi opencv-python-headless
python3 demo/tools/photos.py demo/photos
p0 is today's photo, p3 is three or more days old. Basil 2 (the second box) yellows from its lower leaves up."""
import math, os, random, sys
import cairocffi as cairo
import cv2
import numpy as np

W, H = 1280, 720


def leaf(c, x, y, ang, ln, wd, col):
    c.save(); c.translate(x, y); c.rotate(ang)
    c.move_to(0, 0)
    c.curve_to(ln * .3, -wd, ln * .75, -wd * .8, ln, 0)
    c.curve_to(ln * .75, wd * .8, ln * .3, wd, 0, 0)
    c.set_source_rgb(*col); c.fill_preserve()
    c.set_source_rgba(0, 0, 0, .18); c.set_line_width(1.2); c.stroke()
    c.move_to(ln * .08, 0); c.line_to(ln * .9, 0); c.set_source_rgba(1, 1, 1, .22); c.set_line_width(1.4); c.stroke()
    c.restore()


def green(rnd, light=0.0):
    g = rnd.uniform(.50, .62) + light
    return (rnd.uniform(.20, .30) + light * .5, g, rnd.uniform(.14, .22))


def yellowed(rnd, k):
    a = green(rnd)
    y = (rnd.uniform(.78, .86), rnd.uniform(.74, .8), rnd.uniform(.22, .3))
    return tuple(a[i] * (1 - k) + y[i] * k for i in range(3))


def basil(c, rnd, x, base, size, yellow=0.0):
    pairs = int(4 + size * 4)
    top = base - 300 * size - 70
    c.set_source_rgb(.33, .5, .2); c.set_line_width(9 * size + 3)
    c.move_to(x, base); c.curve_to(x - 6, base - 60, x + 6, top + 40, x, top); c.stroke()
    for i in range(pairs):
        f = i / max(1, pairs - 1)
        yy = base - (base - top) * (.12 + .88 * f)
        ln = (120 - 55 * f) * (.6 + size * .6)
        wd = ln * .42
        k = yellow * max(0, 1 - f * 1.8)
        for side in (-1, 1):
            ang = (math.pi if side < 0 else 0) + side * rnd.uniform(-.45, -.15) + (i % 2) * .5 * side
            col = yellowed(rnd, k * rnd.uniform(.7, 1)) if k > .05 else green(rnd, .04 * f)
            leaf(c, x + side * 3, yy, ang, ln, wd, col)
    for j in range(5):
        ang = -math.pi / 2 + (j - 2) * .45
        leaf(c, x, top + 6, ang, 60 * (.6 + size * .6), 24 * (.6 + size * .6), green(rnd, .08))


def lettuce(c, rnd, x, base, size):
    n = int(22 + size * 10)
    for i in range(n):
        ang = -math.pi / 2 + rnd.uniform(-1.4, 1.4)
        ln = rnd.uniform(110, 210) * (.5 + size * .6)
        g = rnd.uniform(.62, .74)
        leaf(c, x + rnd.uniform(-10, 10), base - 10, ang, ln, ln * .55, (g * .55, g, g * .38))


def cutting(c, rnd, x, base, size):
    top = base - 150 * size - 40
    c.set_source_rgb(.38, .52, .22); c.set_line_width(7); c.move_to(x, base); c.line_to(x + rnd.uniform(-4, 4), top); c.stroke()
    for j in range(3):
        ang = -math.pi / 2 + (j - 1) * .9 + rnd.uniform(-.2, .2)
        leaf(c, x, top + j * 14, ang, 70 * size + 18, 30 * size + 8, green(rnd, .02))


def room(c, rnd, warm):
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, .93, .93, .9 if warm else .95); g.add_color_stop_rgb(.55, .62, .63, .63); g.add_color_stop_rgb(1, .4, .41, .42)
    c.set_source(g); c.paint()
    for i in range(22):
        x = rnd.uniform(0, W); c.move_to(x, 0); c.curve_to(x + rnd.uniform(-60, 60), H * .3, x + rnd.uniform(-60, 60), H * .6, x + rnd.uniform(-40, 40), H)
        c.set_source_rgba(1, 1, 1, rnd.uniform(.05, .16)); c.set_line_width(rnd.uniform(6, 26)); c.stroke()
    r = cairo.RadialGradient(W / 2, -80, 40, W / 2, -80, 700)
    r.add_color_stop_rgba(0, 1, 1, .96, .9); r.add_color_stop_rgba(1, 1, 1, .96, 0)
    c.set_source(r); c.paint()


def tent(day, path):
    rnd = random.Random(7 + day)
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); c = cairo.Context(s)
    room(c, rnd, True)
    size = [1.0, .9, .8, .68][day]
    yellow = [.85, .55, .2, 0][day]
    base = H * .8
    c.rectangle(0, base, W, H - base); c.set_source_rgb(.09, .09, .1); c.fill()
    c.rectangle(0, base - 8, W, 16); c.set_source_rgb(.16, .16, .17); c.fill()
    for x in (.21, .51, .79):
        c.arc(W * x, base, 60, math.pi, 2 * math.pi); c.set_source_rgb(.05, .05, .05); c.fill()
        c.rectangle(W * x - 60, base - 2, 120, 12); c.set_source_rgb(.12, .12, .12); c.fill()
    basil(c, rnd, W * .21, base, size)
    basil(c, rnd, W * .51, base, size * .94, yellow)
    lettuce(c, rnd, W * .79, base, size * .9)
    finish(s, path)


def clones(day, path):
    rnd = random.Random(31 + day)
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); c = cairo.Context(s)
    room(c, rnd, False)
    size = [1.0, .92, .85, .78][day]
    top = H * .8
    c.move_to(W * .08, top); c.line_to(W * .92, top); c.line_to(W * .97, H); c.line_to(W * .03, H); c.close_path()
    c.set_source_rgb(.15, .16, .17); c.fill()
    c.rectangle(W * .08, top - 10, W * .84, 14); c.set_source_rgb(.22, .23, .24); c.fill()
    for row, y in enumerate((top - 4,)):
        for i in range(7):
            x = W * (.17 + i * .11)
            c.arc(x, y, 22, 0, 2 * math.pi); c.set_source_rgb(.05, .05, .05); c.fill()
            if i in (0, 1, 2, 5):
                cutting(c, rnd, x, y, size * rnd.uniform(.85, 1.1))
    finish(s, path)


def finish(s, path):
    a = np.ndarray((H, W, 4), np.uint8, s.get_data())[:, :, :3].copy()
    a = cv2.GaussianBlur(a, (0, 0), .8)
    noise = np.random.default_rng(len(path)).integers(-5, 6, a.shape, dtype=np.int16)
    a = np.clip(a.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    cv2.imwrite(path, a, [cv2.IMWRITE_JPEG_QUALITY, 80])
    cv2.imwrite(path.replace('.jpg', '_t.jpg'), cv2.resize(a, (320, 180), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 75])


if __name__ == '__main__':
    out = sys.argv[1]
    for cam, draw in (('demo-tent', tent), ('demo-clones', clones)):
        os.makedirs(os.path.join(out, cam), exist_ok=True)
        for d in range(4):
            draw(d, os.path.join(out, cam, f'p{d}.jpg'))
