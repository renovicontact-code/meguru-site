"""Finish the six plates: paint the dragon's pastel book into the last plate,
sharpen after the resize, and write the WebP files used by the picture book.
Run it in the folder where plates.py wrote raw-<plate>.png."""
import os
import numpy as np, cv2
from PIL import Image, ImageFilter

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'meguru') + os.sep
OUT = REPO + 'scene6/assets/memory-plate-%s.webp'
KEYS = ['sky', 'branch', 'fall', 'shelter', 'time', 'book']


def soft(a, s):
    return cv2.GaussianBlur(a, (0, 0), s)


def paint_book(plate):
    img = np.asarray(plate).astype(np.float32)
    H, W = img.shape[:2]
    # 1) take the small brown book out of the grass
    old = np.zeros((H, W), np.uint8)
    cv2.ellipse(old, (767, 537), (98, 70), -18, 0, 360, 255, -1)
    img8 = cv2.inpaint(np.clip(img, 0, 255).astype(np.uint8), old, 11, cv2.INPAINT_TELEA)
    img = img8.astype(np.float32)
    # 2) the pastel book, lying in the sunlit patch, a little larger so it reads on a phone
    book = Image.open(REPO + 'scene2/assets/learning-book-ground-pastel.webp').convert('RGBA')
    book = book.crop(book.getbbox())
    bw = 318
    bh = round(book.height * bw / book.width)
    book = book.resize((bw * 2, bh * 2), Image.LANCZOS).rotate(-7, resample=Image.BICUBIC, expand=True)
    book = book.resize((book.width // 2, book.height // 2), Image.LANCZOS)
    b = np.asarray(book).astype(np.float32)
    rgb, alpha = b[:, :, :3], b[:, :, 3] / 255.0
    # watercolour it: soften the digital edges, lower the saturation a little,
    # take the warm sun of the patch, and give the paint a faint granulation
    rgb = soft(rgb, 0.75)
    gray = rgb.mean(axis=2, keepdims=True)
    rgb = gray + (rgb - gray) * 0.84
    rgb = rgb * np.array([1.02, 0.985, 0.9]) + np.array([10, 8, 0])
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]].astype(np.float32)
    sun = 1.0 + 0.08 * np.clip(1 - (xx / rgb.shape[1] + yy / rgb.shape[0]) * 0.8, 0, 1)
    rgb = rgb * sun[:, :, None]
    rng = np.random.default_rng(7)
    grain = soft(rng.normal(0, 1, rgb.shape[:2]).astype(np.float32), 1.3)
    rgb = rgb * (1 - 0.035 * grain[:, :, None])
    alpha = soft(alpha, 0.7)
    bhh, bww = alpha.shape
    cx, cy = 760, 548
    x0, y0 = cx - bww // 2, cy - bhh // 2
    # 3) shadows on the grass: a wide soft one and a close contact one
    shadow = np.zeros((H, W), np.float32)
    shadow[y0:y0 + bhh, x0:x0 + bww] = alpha
    wide = soft(np.roll(np.roll(shadow, 16, 0), 12, 1), 12) * 0.42
    close = soft(np.roll(np.roll(shadow, 5, 0), 3, 1), 3) * 0.38
    sh = np.clip(wide + close, 0, 0.6)[:, :, None]
    shade_col = np.array([70, 78, 36], np.float32)
    img = img * (1 - sh) + (img * shade_col / 255.0) * sh
    # 4) a warm glow of the sunlit patch around the book
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
    glow = np.exp(-(((gx - cx) / 230) ** 2 + ((gy - cy) / 150) ** 2))
    img = 255 - (255 - img) * (1 - 0.16 * glow[:, :, None] * np.array([1.0, 0.92, 0.6]))
    region = img[y0:y0 + bhh, x0:x0 + bww]
    a = alpha[:, :, None]
    img[y0:y0 + bhh, x0:x0 + bww] = region * (1 - a) + rgb * a
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


for key in KEYS:
    im = Image.open(f'raw-{key}.png').convert('RGB')
    if key == 'book':
        im = paint_book(im)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.1, percent=38, threshold=2))
    im.save(OUT % key, 'WEBP', quality=84, method=6)
    im.save(f'final-{key}.png')
    print(key, im.size)
