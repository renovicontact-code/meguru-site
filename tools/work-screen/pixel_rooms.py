"""作業用画面の、場面ごとの背景（ジム・ステージ・図書室・勉強部屋・ランニングコース）のドット絵を描く。
  python3 tools/work-screen/pixel_rooms.py <出力フォルダ>
出力：room-<場面>-day.png・room-<場面>-night.png（筋トレ・読書・勉強の部屋。横 512 ドットで左右がつながる。窓は透明で、後ろの空が見える）
　　　stage-back.png・stage-floor-1/2.png・stage-beam-1/2.png・stage-eq.png（トレーニングのステージ。eq は縦に 8 コマ）
　　　fire.png（読書の部屋の暖炉の火。横 4 コマ）
　　　chest-1h.png・chest-3h.png・spark.png（1 日のスリープ時間でもらえる宝箱ときらめき）
　　　course-<時>.png（ランニングコース。横 320 ドット、時間帯の色は pixel_garden.py と同じ）
床や地面の高さは、庭の草地（下から 28 ドット）とそろえる
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import pixel_garden as g

W, H = 512, 340
BAYER = g.BAYER
rgb = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))


class Room:
    """x は真ん中が 0、u は床の下からの高さ"""

    def __init__(self, w=W, h=H):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w, h))
        self.d = ImageDraw.Draw(self.im)
        self.lamps = []

    def rect(self, x0, u0, x1, u1, col):
        if x1 <= x0 or u1 <= u0:
            return
        for k in (-self.w, 0, self.w):
            self.d.rectangle([x0 + self.w // 2 + k, self.h - u1, x1 + self.w // 2 - 1 + k, self.h - u0 - 1], fill=col)

    def frame(self, x0, u0, x1, u1, col, line, lite=None):
        """ふちつきの四角"""
        self.rect(x0, u0, x1, u1, line)
        self.rect(x0 + 1, u0 + 1, x1 - 1, u1 - 1, col)
        if lite:
            self.rect(x0 + 1, u1 - 2, x1 - 1, u1 - 1, lite)

    def disc(self, x, u, r, col, line=None, lite=None):
        for dy in range(-r - 1, r + 2):
            for dx in range(-r - 1, r + 2):
                q = math.hypot(dx, dy)
                if q <= r + .2:
                    c = line if line and q > r - .9 else lite if lite and dx - dy < -r * .95 else col
                    self.dot(x + dx, u + dy, c)

    def dot(self, x, u, col):
        self.im.putpixel(((x + self.w // 2) % self.w, max(0, min(self.h - 1, self.h - 1 - u))), (*rgb(col), 255) if isinstance(col, str) else col)

    def hole(self, x0, u0, x1, u1):
        self.d.rectangle([x0 + self.w // 2, self.h - u1, x1 + self.w // 2 - 1, self.h - u0 - 1], fill=(0, 0, 0, 0))

    def text(self, x, u, rows, cols):
        """文字で書いた小さな絵（上の段から）"""
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != '.' and ch != ' ':
                    self.dot(x + i, u - j, cols[ch])

    def window(self, x0, u0, x1, u1, line, frame, lite, panes, glass=(210, 236, 255, 26)):
        self.rect(x0 - 4, u0 - 4, x1 + 4, u1 + 4, line)
        self.rect(x0 - 3, u0 - 3, x1 + 3, u1 + 3, frame)
        self.rect(x0 - 3, u1 + 1, x1 + 3, u1 + 3, lite)
        self.hole(x0, u0, x1, u1)
        for k in range(1, panes):
            x = round(x0 + (x1 - x0) * k / panes)
            self.rect(x - 1, u0, x + 1, u1, frame)
            self.rect(x + 1, u0, x + 2, u1, line)
        mid = round(u0 + (u1 - u0) * .58)
        self.rect(x0, mid, x1, mid + 2, frame)
        self.rect(x0, mid - 1, x1, mid, line)
        # 窓台
        self.rect(x0 - 7, u0 - 8, x1 + 7, u0 - 3, line)
        self.rect(x0 - 6, u0 - 7, x1 + 6, u0 - 4, lite)

    def lamp(self, x, u, r, power=1.0):
        self.lamps.append((x + self.w // 2, self.h - u, r, power))

    def night(self, tint, glow='#ffc27a'):
        """夜の色：全体を暗く青くして、明かりのまわりだけを暖かく照らす（ドットの混ぜ合わせで段をつける）"""
        a = np.asarray(self.im).astype(float)
        yy, xx = np.mgrid[0:self.h, 0:self.w]
        lit = np.zeros((self.h, self.w))
        for x, y, r, power in self.lamps:
            dx = np.minimum(np.abs(xx - x), self.w - np.abs(xx - x))
            lit = np.maximum(lit, power * np.clip(1 - np.hypot(dx, (yy - y) * 1.1) / r, 0, 1))
        steps = 5
        v = lit * steps
        level = (np.floor(v) + ((v % 1) > np.tile(BAYER, (self.h // 4 + 1, self.w // 4 + 1))[:self.h, :self.w])) / steps
        t, warm = np.array(rgb(tint)) / 255, np.array(rgb(glow)) / 255
        k = (t + (warm * 1.06 - t) * np.clip(level, 0, 1)[..., None])
        out = a.copy()
        out[..., :3] = np.clip(a[..., :3] * k, 0, 255)
        return Image.fromarray(out.astype(np.uint8))


def planks(r, top, cols, line, seed=3, gap=46):
    """木の床（奥ほど板が細い）"""
    rng = random.Random(seed)
    u, row, heights = top, 0, [3, 4, 5, 6, 8, 10, 12]
    while u > 0:
        h = heights[min(row, 6)]
        off = rng.randrange(gap)
        for k in range(-1, W // gap + 2):
            x0 = -W // 2 + off + k * gap
            r.rect(x0, max(0, u - h), min(x0 + gap, W // 2 + gap), u, cols[rng.randrange(len(cols))])
            r.rect(x0, max(0, u - h), x0 + 1, u, line)
        r.rect(-W // 2, u - 1, W // 2, u, line)
        u -= h
        row += 1


def books(r, x0, x1, u, tall, seed, cols):
    """棚に並んだ本"""
    rng = random.Random(seed)
    x = x0
    while x < x1 - 2:
        w = min(rng.choice([3, 3, 4, 4, 5]), x1 - x)
        h = rng.randint(int(tall * .68), tall)
        col, dark, lite = cols[rng.randrange(len(cols))]
        if rng.random() < .1 and x + 9 < x1:  # 本を抜いたすきま
            x += 4
            continue
        r.rect(x, u, x + w, u + h, dark)
        r.rect(x, u, x + w - 1, u + h - 1, col)
        r.rect(x, u + h - 3, x + w - 1, u + h - 2, lite)
        if h > 9:
            r.rect(x, u + 2, x + w - 1, u + 3, lite)
        x += w


BOOKS = [('#e0708f', '#a64668', '#ffc9d6'), ('#6fa8dc', '#416f9f', '#cfe8ff'), ('#6cbf9f', '#3f8670', '#cdf5e2'), ('#e8b45c', '#a97a34', '#fff0c2'), ('#a58be0', '#6b55a5', '#e2d6ff'), ('#e58a5f', '#a55838', '#ffdcc2'), ('#f0e2c6', '#b3a07c', '#ffffff')]


def plant(r, x, u, pot, leaf=('#4f9a5c', '#7cc46f', '#2f6b48'), size=1.0):
    r.frame(x - 6, u, x + 6, u + 9, pot[0], pot[1], pot[2])
    r.rect(x - 7, u + 8, x + 7, u + 11, pot[1])
    r.rect(x - 6, u + 9, x + 6, u + 10, pot[2])
    for a, ln in [(-1.25, 15), (-.8, 19), (-.35, 22), (0.05, 25), (.42, 22), (.85, 18), (1.3, 14)]:
        ln *= size
        for i in range(int(ln)):
            t = i / ln
            px = x + math.sin(a) * i + math.copysign(t * t * 4, a)
            py = u + 11 + math.cos(a) * i - t * t * 5 * abs(math.sin(a))
            w = 2.4 * math.sin(math.pi * min(1, .15 + t * .85))
            for k in range(-int(w), int(w) + 1):
                r.dot(round(px + k), round(py), leaf[1] if k < 0 else leaf[0] if k <= 1 else leaf[2])


# ---- 筋トレ：ジム ----
def muscle():
    r = Room()
    L = W // 2
    r.rect(-L, 0, L, H, '#4f86a0')
    for u in range(38, H, 8):  # レンガの壁
        r.rect(-L, u, L, u + 1, '#437890')
        for x in range(-L + (8 if (u // 8) % 2 else 0), L, 16):
            r.rect(x, u, x + 1, u + 8, '#437890')
    rng = random.Random(5)
    for _ in range(150):
        u = 38 + 8 * rng.randrange((H - 40) // 8)
        x = -L + 16 * rng.randrange(W // 16) + (8 if (u // 8) % 2 else 0)
        r.rect(x + 1, u + 1, x + 16, u + 8, rng.choice(['#5a93ac', '#497f99', '#5a93ac']))
    r.rect(-L, 36, L, 66, '#2c5570')
    r.rect(-L, 64, L, 66, '#ffd166')
    r.rect(-L, 62, L, 64, '#1f4058')
    r.rect(-L, 36, L, 39, '#1f4058')
    r.window(-54, 92, 54, 176, '#1c3348', '#dfe9f0', '#ffffff', 3)
    # 床：ゴムマットと、真ん中の木の台
    r.rect(-L, 0, L, 36, '#4a4f6b')
    r.rect(-L, 35, L, 36, '#6a7094')
    for _ in range(420):
        x, u = rng.randrange(-L, L), rng.randrange(1, 34)
        r.dot(x, u, rng.choice(['#6a7094', '#3a3f59', '#7fb2c9', '#3a3f59']))
    for x in range(-L, L, 64):
        r.rect(x, 0, x + 1, 35, '#3a3f59')
    r.rect(-58, 8, 58, 30, '#6d4630')
    for i, u in enumerate(range(10, 30, 4)):
        r.rect(-57, u, 57, u + 3, ['#d29a62', '#c98f57', '#d8a36c'][i % 3])
    r.rect(-57, 29, 57, 30, '#f0c48c')
    # 左：ダンベルの棚
    for x0, sign in ((-146, 1), (70, 1)):
        r.frame(x0, 36, x0 + 4, 88, '#8794b3', '#2b3350', '#c9d3e8')
        r.frame(x0 + 72, 36, x0 + 76, 88, '#8794b3', '#2b3350', '#c9d3e8')
        for k, u in enumerate((42, 58, 74)):
            r.frame(x0 + 2, u, x0 + 74, u + 3, '#aab6d2', '#2b3350', '#dfe6f5')
            cols = [('#ff8fb8', '#b04a78'), ('#a98be8', '#6349a5'), ('#6cd0b0', '#33836c'), ('#ffd166', '#b0812a')]
            for i in range(4):
                x, (c, dk) = x0 + 7 + i * 17, cols[(i + k + (x0 > 0)) % 4]
                r.rect(x + 4, u + 6, x + 10, u + 8, '#c3cde2')
                for a in (0, 9):
                    r.frame(x + a, u + 3, x + a + 5, u + 11, c, dk, '#ffffff')
    # ケトルベルとボール（スマホの幅でも見えるところ）
    for x, col, dk in ((-51, '#ff9b6a', '#a34a35'), (52, '#7cc8f0', '#2f6f9f')):
        r.disc(x, 34, 6, col, dk, '#ffffff')
        r.rect(x - 4, 40, x - 2, 46, dk)
        r.rect(x + 2, 40, x + 4, 46, dk)
        r.rect(x - 4, 45, x + 4, 47, dk)
    # 壁のポスター
    for x0, bg, fg in ((-130, '#ffd166', '#c4465a'), (86, '#ff8fb8', '#5b3f97')):
        r.frame(x0, 106, x0 + 44, 162, bg, '#1c3348', '#fff6d8')
        r.rect(x0 + 6, 131, x0 + 38, 135, fg)
        for a in (5, 10, 30, 35):
            r.rect(x0 + a, 125 if a in (10, 30) else 128, x0 + a + 4, 141 if a in (10, 30) else 138, fg)
        r.rect(x0 + 8, 114, x0 + 36, 116, fg)
        r.rect(x0 + 14, 110, x0 + 30, 112, fg)
    plant(r, -172, 36, ('#f0f4fa', '#6a7a96', '#ffffff'))
    plant(r, 172, 36, ('#f0f4fa', '#6a7a96', '#ffffff'))
    # サンドバッグ
    for x in (-212, 212):
        r.rect(x, 128, x + 1, H, '#2b3350')
        r.frame(x - 11, 70, x + 12, 128, '#e0586a', '#6e2a45', '#ffb0b0')
        r.rect(x - 10, 92, x + 11, 97, '#fff0e0')
        r.rect(x - 10, 70, x - 6, 127, '#c44458')
    # 天井の明かり
    for x in (-192, -96, 0, 96, 192):
        r.rect(x, 214, x + 1, H, '#1c3348')
        r.frame(x - 13, 206, x + 14, 214, '#2b3350', '#1c3348')
        r.rect(x - 11, 204, x + 12, 207, '#fff6cf')
        r.lamp(x, 190, 122, .95)
    r.lamp(0, 40, 110, .75)
    return r, r.night('#5a5f92', '#ffe2b0')


# ---- 読書：暖炉のある図書室 ----
def reading():
    r = Room()
    L = W // 2
    r.rect(-L, 0, L, H, '#5c7f6c')
    for x in range(-L, L, 16):  # 縦じまの壁紙と小さな花
        r.rect(x, 36, x + 7, H, '#648a75')
        for u in range(50, H, 22):
            o = 11 if (x // 16) % 2 else 0
            for dx, du in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                r.dot(x + 11 + dx, min(H - 1, u + o + du), '#86ab90')
    r.window(-50, 92, 50, 178, '#4a2c22', '#b27a4c', '#dca46c', 2)
    # カーテン
    for s in (-1, 1):
        for i in range(17):
            x = s * (46 + i)
            wave = ['#e58f8a', '#d9797a', '#c4636c', '#d9797a'][(i // 2) % 4]
            r.rect(min(x, x + 1), 84 - (2 if (i // 3) % 2 else 0), min(x, x + 1) + 1, 186, wave)
        a, b = sorted((s * 46, s * 64))
        r.rect(a, 116, b, 120, '#ffd98a')
    r.rect(-70, 186, 70, 190, '#4a2c22')
    r.rect(-69, 187, 69, 189, '#dca46c')
    for x in (-72, 69):
        r.disc(x + 1, 187, 3, '#ffd98a', '#8a5a2c')
    # 窓の下の低い本棚
    r.frame(-60, 34, 60, 82, '#7a4a32', '#3f241c')
    r.rect(-62, 80, 62, 84, '#3f241c')
    r.rect(-61, 81, 61, 83, '#c98a58')
    for u, seed in ((38, 4), (59, 9)):
        r.rect(-57, u, 57, u + 18, '#4f2e22')
        books(r, -56, -20, u, 16, seed, BOOKS)
        books(r, -17, 18, u, 16, seed + 40, BOOKS)
        books(r, 21, 56, u, 16, seed + 80, BOOKS)
        for x in (-20, 18):
            r.rect(x, u, x + 3, u + 18, '#8f5a3c')
        r.rect(-57, u - 2, 57, u, '#a56c46')
    # 両わきの高い本棚
    for x0 in (-226, 154):
        r.frame(x0, 34, x0 + 72, 206, '#7a4a32', '#3f241c')
        r.rect(x0 - 2, 204, x0 + 74, 210, '#3f241c')
        r.rect(x0 - 1, 205, x0 + 73, 209, '#c98a58')
        for i, u in enumerate((40, 68, 96, 124, 152, 180)):
            r.rect(x0 + 4, u, x0 + 68, u + 23, '#4f2e22')
            books(r, x0 + 5, x0 + 67, u, 20, i * 7 + (x0 > 0) * 50, BOOKS)
            r.rect(x0 + 4, u - 3, x0 + 68, u, '#a56c46')
    # 暖炉（右）
    r.frame(78, 34, 146, 96, '#b9685a', '#5b2c30')
    for u in range(38, 94, 6):
        r.rect(79, u, 145, u + 1, '#8f4a48')
        for x in range(80 + (5 if (u // 6) % 2 else 0), 145, 10):
            r.rect(x, u, x + 1, u + 6, '#8f4a48')
    r.rect(92, 34, 132, 72, '#5b2c30')
    r.rect(94, 34, 130, 70, '#241420')
    r.rect(96, 36, 128, 40, '#6e4030')
    r.rect(99, 39, 124, 42, '#8f5a3c')
    r.rect(72, 94, 152, 101, '#3f241c')
    r.rect(73, 95, 151, 100, '#c98a58')
    r.rect(73, 99, 151, 100, '#e8b483')
    r.frame(98, 112, 128, 142, '#f4dfb4', '#4a2c22', '#ffffff')  # 額：山の絵
    for x in range(100, 126):
        top = 114 + int(9 + 6 * math.sin((x - 100) / 4.2))
        r.rect(x, 114, x + 1, top, '#7fae8c' if (x // 9) % 2 else '#6a9c86')
    r.frame(80, 101, 88, 113, '#a98be8', '#5b3f97', '#d9c8ff')
    r.disc(84, 116, 4, '#ff9fc4', '#b04a78', '#ffd3ea')
    # 左：ひじかけの机と電気スタンド・お茶
    r.frame(-128, 34, -84, 58, '#8f5a3c', '#3f241c', '#c98a58')
    r.rect(-132, 57, -80, 61, '#3f241c')
    r.rect(-131, 58, -81, 60, '#dca46c')
    r.rect(-111, 61, -108, 84, '#d9a94e')
    r.rect(-118, 61, -101, 63, '#8a5a2c')
    for i in range(16):
        r.rect(-120 + i // 3, 82 + i, -99 - i // 3, 83 + i, '#fff0b8' if i % 5 else '#f5cf7c')
    r.lamp(-110, 88, 96, 1)
    r.frame(-96, 61, -87, 68, '#ffffff', '#6a7a96')
    r.frame(-128, 101 + 14, -92, 101 + 46, '#f4dfb4', '#4a2c22', '#ffffff')
    r.disc(-110, 131, 9, '#f3b45c', None, '#ffc873')
    plant(r, -70, 34, ('#e58a5f', '#8a4630', '#ffc9a0'))
    r.lamp(112, 52, 104, 1)
    # 床とじゅうたん
    planks(r, 34, ['#a9704a', '#b27a52', '#a06844'], '#7a4a32')
    r.rect(-L, 33, L, 36, '#7a4a32')
    r.rect(-L, 35, L, 36, '#c98a58')
    for u in range(4, 31):
        half = int(76 * math.sqrt(max(0, 1 - ((u - 17) / 13.5) ** 2)))
        ring = 1 - math.hypot((u - 17) / 13.5, 0)
        r.rect(-half, u, half, u + 1, '#6f4f8f')
        r.rect(-max(0, half - 3), u, max(0, half - 3), u + 1, '#e8c98a' if half > 6 else '#6f4f8f')
        r.rect(-max(0, half - 7), u, max(0, half - 7), u + 1, '#8a68ad')
    for x in range(-62, 63, 12):
        for dx, du in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
            r.dot(x + dx, 9 + du if abs(x) < 50 else 13 + du, '#c9aee8')
    r.lamp(0, 20, 84, .7)
    return r, r.night('#4c4a7c', '#ffc27a')


# ---- 勉強：自分の部屋 ----
def study():
    r = Room()
    L = W // 2
    r.rect(-L, 0, L, H, '#8fb8c9')
    for x in range(-L, L, 12):
        for u in range(70, H, 12):
            r.dot(x + (6 if (u // 12) % 2 else 0), u, '#a9cdd9')
    r.rect(-L, 34, L, 74, '#e9dcc2')
    for x in range(-L, L, 16):
        r.rect(x, 38, x + 1, 72, '#cbb894')
        r.rect(x + 1, 38, x + 2, 72, '#fff6e2')
    r.rect(-L, 72, L, 76, '#b89b6e')
    r.rect(-L, 74, L, 76, '#fff6e2')
    r.rect(-L, 34, L, 39, '#cbb894')
    r.window(-56, 92, 56, 178, '#5b6a86', '#f7f3ea', '#ffffff', 3)
    # 三角の旗
    cols = ['#ff9fc4', '#ffd166', '#8fdcc0', '#a98be8', '#7cc8f0']
    for i, x in enumerate(range(-L + 6, L, 16)):
        sag = int(6 * math.sin((x % 128) / 128 * math.pi))
        r.rect(x - 8, 206 - sag, x + 8, 207 - sag, '#5b6a86')
        for k in range(9):
            r.rect(x - 5 + k // 2 + (k % 2) * 0, 205 - sag - k, x + 6 - k // 2, 206 - sag - k, cols[i % 5])
    # 左：コルクボード
    r.frame(-138, 104, -76, 158, '#d3a06a', '#7a4a32', '#e8bd8a')
    for x, u, w, h, col in [(-133, 134, 14, 16, '#fff3a8'), (-114, 138, 15, 13, '#ffc4da'), (-95, 132, 13, 18, '#c8f0e0'), (-130, 111, 17, 15, '#cfe4ff'), (-108, 110, 12, 18, '#ffffff'), (-92, 109, 12, 14, '#fff3a8')]:
        r.rect(x + 1, u - 1, x + w + 1, u + h - 1, '#a5744a')
        r.rect(x, u, x + w, u + h, col)
        for k in range(3, h - 3, 3):
            r.rect(x + 2, u + k, x + w - 2 - (k % 2) * 3, u + k + 1, '#8c9ab8')
        r.rect(x + w // 2, u + h - 2, x + w // 2 + 2, u + h, '#e0586a')
    # 左下：引き出しと地球儀
    r.frame(-134, 34, -80, 82, '#c98f57', '#6d4630', '#e8bd8a')
    for u in (38, 53, 68):
        r.frame(-131, u, -83, u + 12, '#d8a36c', '#8f5a3a', '#f0c48c')
        r.rect(-110, u + 5, -104, u + 7, '#6d4630')
    r.rect(-114, 82, -102, 84, '#6d4630')
    r.rect(-109, 84, -107, 88, '#6d4630')
    r.disc(-108, 98, 11, '#6fb8e8', '#2f5f9a', '#bfe6ff')
    for x, u, w, h in [(-114, 98, 6, 6), (-109, 92, 5, 5), (-106, 101, 7, 4), (-103, 95, 3, 3)]:
        r.rect(x, u, x + w, u + h, '#7cc46f')
    for i, (h, c) in enumerate([(17, 0), (14, 3), (18, 2)]):
        r.rect(-97 + i * 5, 82, -93 + i * 5, 82 + h, BOOKS[c][0])
        r.rect(-94 + i * 5, 82, -93 + i * 5, 82 + h, BOOKS[c][1])
    # 右：本棚と、がんばったしるしのトロフィー
    for u, seed in ((112, 21), (142, 33)):
        r.rect(74, u - 4, 142, u, '#6d4630')
        r.rect(75, u - 3, 141, u - 1, '#d8a36c')
        books(r, 78, 118 if u < 130 else 104, u, 18, seed, BOOKS)
    r.text(122, 130, ['.ggggggg.', 'gglyyyggg', 'g.lyyyg.g', 'gglyyyggg', '..lyyyg..', '...yyg...', '....g....', '....g....', '..ggggg..', '.kkkkkkk.', '.kkkkkkk.'], {'g': '#b9862c', 'y': '#ffd166', 'l': '#fff3b8', 'k': '#6d4630'})
    plant(r, 124, 142, ('#ffffff', '#7a8aa8', '#ffffff'), size=.55)
    r.frame(80, 34, 136, 84, '#f7f3ea', '#5b6a86', '#ffffff')
    r.rect(84, 39, 107, 80, '#dfe8f0')
    r.rect(109, 39, 132, 80, '#dfe8f0')
    r.rect(103, 58, 105, 63, '#5b6a86')
    r.rect(111, 58, 113, 63, '#5b6a86')
    plant(r, 160, 34, ('#ff9fc4', '#a34a6e', '#ffd3ea'))
    # ベッド（左の奥）
    r.frame(-232, 34, -152, 52, '#d8a36c', '#6d4630', '#f0c48c')
    r.frame(-230, 50, -154, 64, '#a9c8f2', '#4a6a9f', '#dcebff')
    r.frame(-228, 60, -206, 71, '#ffffff', '#7a8aa8')
    r.frame(-237, 34, -230, 84, '#c98f57', '#6d4630', '#e8bd8a')
    r.frame(180, 98, 232, 150, '#fff6e2', '#5b6a86', '#ffffff')  # カレンダー
    r.rect(181, 136, 231, 149, '#e0708f')
    for i in range(5):
        for j in range(3):
            r.rect(186 + i * 9, 103 + j * 10, 192 + i * 9, 109 + j * 10, '#ffd166' if (i + j * 5) in (2, 6, 7, 11) else '#d5dfe8')
    planks(r, 34, ['#d3a878', '#dbb285', '#caa070'], '#a87d52', 8, 54)
    r.rect(-L, 33, L, 35, '#a87d52')
    r.lamp(-40, 62, 128, 1)
    r.lamp(0, 24, 90, .55)
    return r, r.night('#50558c', '#ffd79a')


# ---- トレーニング：光るステージ ----
def stage(out):
    L = W // 2
    r = Room()
    ramp = ['#3b1d6e', '#33195f', '#2b1652', '#241346', '#1d103b', '#170d31', '#120a28']
    for y in range(H):
        for x in range(W):
            v = y / (H - 1)
            v = (1 - v) * (len(ramp) - 1) * 1.05
            i = int(v) + (1 if v % 1 > BAYER[y % 4, x % 4] else 0)
            r.im.putpixel((x, y), (*rgb(ramp[min(i, 6)]), 255))
    r.d = ImageDraw.Draw(r.im)
    rng = random.Random(8)
    for _ in range(90):  # 奥の小さな光
        x, u = rng.randrange(-L, L), rng.randrange(120, H - 2)
        r.dot(x, u, rng.choice(['#7a4fd0', '#c45ab8', '#4f8fd8']))
    # 上の骨組み
    for u in (196, 208):
        r.rect(-L, u, L, u + 2, '#5a4a92')
        r.rect(-L, u + 2, L, u + 3, '#9a86d8')
    for x in range(-L, L, 12):
        for k in range(10):
            r.dot(x + (k if (x // 12) % 2 else 11 - k), 198 + k, '#5a4a92')
    for i, x in enumerate(range(-208, 209, 52)):  # 照明
        c = ['#ff7ac6', '#7ae0ff', '#ffe36e', '#9dffb8'][i % 4]
        r.rect(x - 1, 190, x + 2, 197, '#9a86d8')
        r.frame(x - 6, 180, x + 7, 191, '#2a2148', '#9a86d8')
        r.rect(x - 4, 179, x + 5, 182, c)
    # 大きなスピーカー
    for x in (-150, -92, 92, 150):
        tall = 104 if abs(x) > 100 else 82
        r.frame(x - 23, 34, x + 23, tall, '#2a2148', '#7a63c8', '#a892f0')
        for u, q in ((53, 14), (tall - 18, 9)):
            r.disc(x, u, q, '#171030', '#ff7ac6' if q > 10 else '#7ae0ff')
            r.disc(x, u, q - 5, '#4a3a80', None, '#6d59b0')
            r.disc(x, u, 2, '#a892f0')
    # ネオンの輪（エコーの後ろ）と星
    for x in range(-60, 61):
        for u in range(60, 181):
            q = math.hypot(x, u - 104)
            if u > 70 and 54 <= q < 58:
                r.dot(x, u, '#ff9fe0' if 55 <= q < 57 else '#a03a90')
            elif u > 70 and 48 <= q < 50 and (int(math.atan2(u - 104, x) * 14) % 3):
                r.dot(x, u, '#5fc8f0')
    for x, c in ((-196, '#ffe36e'), (196, '#7ae0ff')):
        for k in range(80):
            a = k / 80 * math.tau
            q = 13 + 7 * math.cos(5 * a)
            r.disc(round(x + q * math.sin(a)), round(140 + q * math.cos(a)), 1, c)
    r.rect(-L, 34, L, 38, '#7a63c8')
    r.rect(-L, 36, L, 38, '#d8c8ff')
    r.im.save(out / 'stage-back.png', optimize=True)
    # 光る床：奥へいくほど小さなタイル。2 枚を交互に重ねる
    cols = [('#ff5fb0', '#8a2f78'), ('#5a7cff', '#2f3f9a'), ('#3fd0c0', '#1f7a80'), ('#ffb84a', '#9a5a2c'), ('#a86bff', '#5a349a')]
    for v in (0, 1):
        f = Room(W, 36)
        px = np.zeros((36, W, 4), np.uint8)
        for y in range(36):
            depth = 1 / (.42 + y / 36 * .58)
            row = int((depth - 1) * 5.2)
            for x in range(W):
                fx = (x - L + .5) * depth / 34
                col = math.floor(fx + .5)
                edge = abs(fx + .5 - round(fx + .5)) * 34 / depth < .8
                a, b = cols[(col * 2 + row * 3) % 5]
                on = (col + row + v) % 2 == 0
                c = '#1a1036' if edge else a if on else b
                px[y, x] = (*rgb(c), 255)
        rows = [int((1 / (.42 + y / 36 * .58) - 1) * 5.2) for y in range(36)]
        for y in range(1, 36):
            if rows[y] != rows[y - 1]:
                px[y] = (*rgb('#1a1036'), 255)
        px[0] = (*rgb('#d8c8ff'), 255)
        Image.fromarray(px).save(out / f'stage-floor-{v + 1}.png', optimize=True)
    # 上からの光の筋（点を間引いて透けさせる）
    for v in (0, 1):
        px = np.zeros((150, W, 4), np.uint8)
        for i, x0 in enumerate(range(-208, 209, 52)):
            c = rgb(['#ff7ac6', '#7ae0ff', '#ffe36e', '#9dffb8'][i % 4])
            lean = (-.42 if (i + v) % 2 else .42) * (1 if v else .72)
            for y in range(150):
                cx, half = L + x0 + lean * y, 3 + y * .13
                for x in range(int(cx - half), int(cx + half) + 1):
                    if (1 - y / 165) * .62 > BAYER[y % 4, x % 4]:
                        px[y, x % W] = (*c, 92)
        Image.fromarray(px).save(out / f'stage-beam-{v + 1}.png', optimize=True)
    # 音に合わせて動く光の棒（8 コマ）
    rng, frames, eh = random.Random(4), 8, 60
    px = np.zeros((eh * frames, W, 4), np.uint8)
    for b in range(W // 8):
        if any(abs(b * 8 + 4 - W // 2 - x) < 27 for x in (-150, -92, 92, 150)):  # スピーカーの前には出さない
            continue
        p, q, base = rng.random() * math.tau, rng.random() * math.tau, .34 + .3 * rng.random()
        for f in range(frames):
            t = f / frames * math.tau
            v = base + .26 * math.sin(t + p) + .16 * math.sin(2 * t + q)
            n = max(1, min(14, round(v * 14)))
            for k in range(n):
                c = '#3fd0c0' if k < 5 else '#7ae0ff' if k < 8 else '#c78bff' if k < 11 else '#ff7ac6'
                y = (f + 1) * eh - 4 * k - 4
                px[y:y + 3, b * 8 + 1:b * 8 + 7] = (*rgb(c), 170)
    Image.fromarray(px).save(out / 'stage-eq.png', optimize=True)


def fire(out):
    w, h, n = 32, 26, 4
    px = np.zeros((h, w * n, 4), np.uint8)
    for f in range(n):
        for x in range(w):
            for k, (c, s) in enumerate([('#e0503c', 1), ('#ff8a3c', .74), ('#ffd166', .48), ('#fff6cf', .22)]):
                t = f / n * math.tau
                d = (x - w / 2 + .5) / (w / 2 * (.55 + .45 * s))
                if abs(d) >= 1:
                    continue
                top = (1 - d * d) * (15 + 4 * math.sin(x * .9 + t) + 5 * math.sin(x * .45 - t + 1)) * s
                for y in range(int(max(0, top))):
                    px[h - 1 - y, f * w + x] = (*rgb(c), 255)
    Image.fromarray(px).save(out / 'fire.png', optimize=True)


def course(name):
    """ランニングコース：川ぞいの柵と街灯・赤いトラック・手前の草"""
    pal = g.palette(name)
    lit = lambda c: rgb(pal['tint'](c))
    grass = [rgb(c) for c in pal['ground']]
    w, h = 320, 82
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    rect = lambda x0, u0, x1, u1, c: [d.rectangle([x0 + k, h - u1, x1 - 1 + k, h - u0 - 1], fill=(*c, 255)) for k in (-w, 0, w) if x1 > x0 and u1 > u0]
    # 奥の草
    rect(0, 30, w, 36, grass[3])
    for x in range(w):
        rect(x, 36, x + 1, 36 + (x * 7 % 5 < 2) + (x * 5 % 17 < 6), grass[2 if x % 3 else 1])
    # 柵
    white, shade = lit('#ffffff'), lit('#b7c3da')
    for x in range(0, w, 16):
        rect(x, 34, x + 3, 50, white)
        rect(x + 2, 34, x + 3, 50, shade)
    for u in (39, 46):
        rect(0, u, w, u + 2, white)
        rect(0, u - 1, w, u, shade)
    # 街灯と旗
    pole = lit('#4a5a80')
    night = g.TONES[name].get('night', 0)
    for x in (60, 220):
        rect(x, 34, x + 2, 76, pole)
        rect(x - 5, 75, x + 7, 77, pole)
        glow = tuple(int(a + (b - a) * min(1, night * 1.2)) for a, b in zip(lit('#eef3fb'), rgb('#ffe9a8')))
        rect(x - 4, 71, x + 6, 75, glow)
        if night > .3:
            for dx in range(-9, 12):
                for du in range(-9, 10):
                    q = math.hypot(dx - 1, du)
                    if 6 < q < 10 and (dx + du) % 2 == 0:
                        px = (x + dx, h - 1 - (73 + du))
                        if 0 <= px[1] < h and im.getpixel(px)[3] == 0:
                            im.putpixel(px, (255, 233, 168, int(120 * night)))
    for x, c in ((130, '#ff7a9a'), (300, '#5aa8f0')):
        rect(x, 34, x + 2, 74, white)
        for i in range(18):
            wave = round(1.4 * math.sin(i / 3))
            rect(x + 2 + i, 60 + wave, x + 3 + i, 72 + wave, lit(c))
            if 5 <= i <= 12:
                rect(x + 2 + i, 65 + wave, x + 3 + i, 67 + wave, white)
    # 赤いトラック
    red = [lit(c) for c in ('#e88a68', '#d96f55', '#cf634c', '#c25745', '#a8483d')]
    for u in range(8, 31):
        rect(0, u, w, u + 1, red[0 if u == 30 else 1 if u > 24 else 2 if u > 15 else 3])
    rng = random.Random(6)
    for _ in range(260):
        x, u = rng.randrange(w), rng.randrange(9, 30)
        rect(x, u, x + 1, u + 1, red[rng.choice([0, 4, 4])])
    rect(0, 29, w, 30, white)
    rect(0, 24, w, 25, white)
    rect(0, 10, w, 12, white)
    for x in range(0, w, 40):  # 距離の目もり
        rect(x, 24, x + 2, 30, white)
        rect(x + 6, 10, x + 9, 24, red[1])
    rect(0, 7, w, 8, red[4])
    # 手前の草
    for u in range(0, 7):
        rect(0, u, w, u + 1, grass[5 if u > 4 else 6 if u > 2 else 7])
    for x in range(0, w):
        if x * 11 % 7 < 3:
            rect(x, 7, x + 1, 7 + 1 + (x * 5 % 3), grass[4])
    return im


def chest(body, trim, gem, line):
    """閉じた宝箱（横 18 × 縦 15 ドット）。色は明るい順"""
    im = Image.new('RGBA', (18, 15))
    put = lambda x, y, c: im.putpixel((x, y), (*rgb(c), 255))
    for y in range(15):
        inset = {0: 3, 1: 1, 2: 1}.get(y, 0)
        for x in range(inset, 18 - inset):
            edge = y in (0, 14) or x in (inset, 17 - inset) or (y == 1 and x in (2, 15))
            lid = y < 7
            band = x in (3, 4, 13, 14)
            if edge or y == 7:
                c = line
            elif band:
                c = trim[0] if y in (1, 2, 8) else trim[1] if x in (3, 13) else trim[2]
            elif lid:
                c = body[0] if y <= 2 else body[1] if y <= 4 else body[2]
            else:
                c = body[1] if y == 8 else body[2] if y <= 11 else body[3]
            if y in (6, 8) and not edge:
                c = trim[0] if y == 6 else trim[1]
            if y == 13 and not edge:
                c = trim[2]
            put(x, y, c)
    for y in range(5, 12):  # 錠前
        for x in range(6, 12):
            if (y in (5, 11) and x in (6, 11)):
                continue
            edge = y in (5, 11) or x in (6, 11)
            put(x, y, line if edge else trim[0] if y == 6 else trim[1])
    for x, y, c in ((8, 7, gem[0]), (9, 7, gem[1]), (8, 8, gem[1]), (9, 8, gem[2]), (8, 9, gem[2]), (9, 9, gem[2])):
        put(x, y, c)
    return im


def treasure(out):
    chest(['#f0b878', '#d08a4e', '#b06c3c', '#8a4f30'], ['#fff0b8', '#ffd166', '#d99a3a'], ['#7a4a26', '#5b3020', '#3f1f1a'], '#3a1d1c').save(out / 'chest-1h.png', optimize=True)
    chest(['#d9b8ff', '#a87af0', '#8055d0', '#5c39a4'], ['#fffbe0', '#ffe08a', '#e8ab45'], ['#ffd3ea', '#ff7ab8', '#c93280'], '#2a1748').save(out / 'chest-3h.png', optimize=True)
    spark = Image.new('RGBA', (7, 7))
    for x, y in [(3, 0), (3, 1), (3, 5), (3, 6), (0, 3), (1, 3), (5, 3), (6, 3)]:
        spark.putpixel((x, y), (255, 224, 138, 255))
    for x, y in [(3, 2), (2, 3), (3, 3), (4, 3), (3, 4)]:
        spark.putpixel((x, y), (255, 251, 224, 255))
    spark.save(out / 'spark.png', optimize=True)


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    for name, make in (('muscle', muscle), ('reading', reading), ('study', study)):
        day, night = make()
        day.im.save(out / f'room-{name}-day.png', optimize=True)
        night.save(out / f'room-{name}-night.png', optimize=True)
    stage(out)
    fire(out)
    treasure(out)
    for name in g.TONES:
        course(name).save(out / f'course-{name}.png', optimize=True)


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '.'))
