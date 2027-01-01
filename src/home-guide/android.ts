// Android（Chrome）の 2 本。長さは、よくある画面（360 × 800）の中の dp。ボタンの場所・順番・大きさは、本物の画面を測ったもの。
import { icon, SMALL, SYMBOL } from './drawings'
import type { Art } from './drawings'
import { BAR, bar, BEND, clamp, faded, glyph, grow, HEAD, ink, inOut, inside, line, mixBox, moved, NAME, pale, plate, pop, rim, round, settle, shade, SHELF, sized, slowStart, soft, span, stretch, tile, write } from './kit'
import type { Box, Ctx, Shot } from './kit'
import { AFTER, call, ending, glide, home, LOGO, lowered, middle, opening, OPENING, pull, row, swipe, target, veil, wholeOf, WIDTH } from './parts'
import type { Beat, Cut, Echoes, Scene, Stop, Touch } from './parts'
import type { FilmPictures } from './types'

export type Android = 'top' | 'bottom'

const SCREEN: Box = [0, 0, 360, 800, 30]
const PHONE = grow(SCREEN, 11)
const MIDDLE = 180
/** ページの絵（幅 393）の大きさと、左のはし。ブラウザを開いているあいだは、上の段の分だけ下がる */
const PAGE = 0.94, ASIDE = MIDDLE - (393 * PAGE) / 2, LOWERED: Record<Android, number> = { top: 40, bottom: 50 }

// ───── ブラウザのボタン ─────
const FIRST: Record<Android, Box> = { top: [315, 42, 44, 44, 22], bottom: [293, 702, 44, 44, 22] }
/** 上の段 */
const upper = (ctx: Ctx, by: number, paint: () => void) => moved(ctx, 0, by, () => {
  shade(ctx, [0, -60, 360, 152, 0], 0, 16, 0.12)
  plate(ctx, [0, -60, 360, 152, 0], SHELF)
  paint()
})
/** Android の、いちばん下の 3 つの記号。まんなかの ○ で、ホーム画面にもどる */
const keys = (ctx: Ctx, color: string) => [SMALL.triangle, SYMBOL.circle, SMALL.square].forEach((art, n) => glyph(ctx, art, 90 + n * 90, 776, 20, color, 1.8))
const BARS: Record<Android, (ctx: Ctx, size: (n: number) => number) => void> = {
  top: (ctx, size) => {
    upper(ctx, (size(0) - 1) * 125, () => {
      glyph(ctx, SYMBOL.house, 22, 64, 23, line, 1.8)
      plate(ctx, [43, 44, 178, 40, 20], tile)
      bar(ctx, 62, 64, 104, BEND, 9)
      plate(ctx, [236, 55, 18, 18, 6], BEND)
      glyph(ctx, SYMBOL.tab, 292, 64, 25, line, 1.8)
      glyph(ctx, SYMBOL.kebab, 337, 64, 26, line)
    })
    moved(ctx, 0, (1 - size(1)) * 60, () => {
      plate(ctx, [0, 752, 360, 60, 0], SHELF)
      keys(ctx, BEND)
    })
  },
  bottom: (ctx, size) => {
    upper(ctx, (size(0) - 1) * 125, () => {
      plate(ctx, [16, 44, 328, 40, 20], tile)
      glyph(ctx, SYMBOL.back, 38, 64, 20, BEND)
      bar(ctx, 64, 64, 128, BEND, 9)
      glyph(ctx, SYMBOL.share, 322, 64, 20, BEND)
    })
    moved(ctx, 0, (1 - size(1)) * 120, () => {
      shade(ctx, [0, 696, 360, 160, 0], 0, 16, 0.12)
      plate(ctx, [0, 696, 360, 116, 0], SHELF)
      glyph(ctx, SYMBOL.house, 45, 724, 25, line, 1.8)
      plate(ctx, [115, 704, 40, 40, 12], tile)
      glyph(ctx, SYMBOL.plus, 135, 724, 24, line)
      glyph(ctx, SYMBOL.tab, 225, 724, 25, line, 1.8)
      glyph(ctx, SYMBOL.kebab, 315, 724, 27, line)
      keys(ctx, BEND)
    })
  },
}

// ───── メニュー ─────
const MENU: Record<Android, Box> = { top: [112, 41, 243, 686, 22], bottom: [105, 56, 243, 686, 22] }
/** 押し上げる長さ */
const SCROLL = 174
const ROW = 45
/** 名前のない行は、本物の名前と同じくらいの長さの棒。0 は、区切りの線 */
const ROWS: (string | number)[] = [76, 158, 142, 0, 34, 150, 0, 86, 88, 106, 0, 48, 100, 44, 146, 'リーディング モード', 'ホーム画面に追加', 'PC 版サイト', 0, 34, 150]
/** メニューの上はしから見た、行のまんなか */
const LINES = ROWS.reduce<number[]>((all, words, n) => [...all, (all[n - 1] ?? 32) + (words === 0 || ROWS[n - 1] === 0 ? 27 : ROW)], [])
const ENTRY = ROWS.indexOf('ホーム画面に追加')
const TOP_ROW: Art[] = [SYMBOL.back, SYMBOL.forward, SMALL.star, SYMBOL.down, SYMBOL.reload]

const menuRows = (ctx: Ctx, [x, , w]: Box) => {
  TOP_ROW.forEach((art, n) => {
    round(ctx, x + 27 + n * 47.2, 32, 17, pale)
    glyph(ctx, art, x + 27 + n * 47.2, 32, 18, BEND)
  })
  ROWS.forEach((words, n) => {
    const y = LINES[n]
    if (words === 0) return bar(ctx, x, y, w, pale, 1.5)
    if (typeof words === 'number') plate(ctx, [x + 17, y - 9, 18, 18, 6], pale)
    row(ctx, x + 49, y, words, typeof words === 'string' ? NAME : pale, 16.5)
  })
  const glasses = LINES[ENTRY - 1], site = LINES[ENTRY + 1]
  glyph(ctx, SYMBOL.books, x + 26, glasses, 23, line, 1.7)
  glyph(ctx, SYMBOL.install, x + 26, LINES[ENTRY], 23, line, 1.8)
  plate(ctx, [x + 17, site - 9, 18, 18, 6], pale)
  glyph(ctx, SYMBOL.tab, x + w - 25, site, 24, BEND, 1.9)
}

// ───── 下から出てくる 2 つの行と、まんなかの小さな窓 ─────
const SHEET: Box = [-3, 535, 366, 300, 28]
const UPPER: Box = [13, 604, 334, 62, 21]
const badge = (ctx: Ctx, y: number, arrow: string) => {
  round(ctx, 72, y + 15, 9.5, '#fff')
  glyph(ctx, SMALL.arrow, 72, y + 15, 15, arrow, 2.8)
}
const sheetRows = (ctx: Ctx, pictures: FilmPictures) => {
  write(ctx, 'ホーム画面に追加', MIDDLE, 573, 18.5, HEAD, 'center')
  plate(ctx, [22, 603, 316, 129, 22], pale)
  bar(ctx, 85, 667.5, 236, BAR, 1.3)
  icon(ctx, pictures.icon, 54.5, 635, 37)
  badge(ctx, 635, line)
  write(ctx, 'インストール', 85, 635, 18, NAME)
  glyph(ctx, SYMBOL.forward, 309, 635, 20, BEND)
  faded(ctx, 0.5, () => icon(ctx, pictures.icon, 54.5, 699, 37))
  round(ctx, 72, 714, 9, BEND)
  write(ctx, 'ショートカットを作成', 85, 691, 16.5, NAME)
  bar(ctx, 85, 712, 172, BAR, 7)
  glyph(ctx, SYMBOL.forward, 309, 699, 20, BEND)
}
const WINDOW: Box = [34, 296, 292, 200, 28]
const INSTALL: Box = [184, 434, 126, 46, 23]
const windowFace = (ctx: Ctx, pictures: FilmPictures) => {
  shade(ctx, WINDOW, 10, 34, 0.26)
  plate(ctx, WINDOW, tile)
  write(ctx, 'アプリをインストール', 58, 333, 19.5, HEAD)
  icon(ctx, pictures.icon, 80, 384, 44)
  write(ctx, 'めぐるマネーサロン', 114, 374, 16.5, HEAD)
  bar(ctx, 114, 396, 126, BAR)
  write(ctx, 'キャンセル', 127, 457, 16, NAME, 'center')
  write(ctx, 'インストール', middle(INSTALL)[0], 457, 16.5, NAME, 'center')
}

/** 下に少しのあいだ出る、小さなお知らせ */
const notice = (ctx: Ctx, y: number) => {
  const box: Box = [22, y - 21, 316, 42, 21]
  shade(ctx, box, 5, 16, 0.2)
  plate(ctx, box, tile)
  write(ctx, '「めぐる」をインストールしています…', MIDDLE, y, 15.5, HEAD, 'center')
}

// ───── 1 本の流れ ─────
const wide = (y: number): Shot => ({ x: MIDDLE, y, w: PHONE[2], h: 400, near: WIDTH / PHONE[2] })
const HOME_KEY: Box = [MIDDLE - 23, 753, 46, 46, 23]

export const android = (kind: Android, beats: Beat[], pictures: FilmPictures): Scene => {
  const [, tap, add, install, again, leave, ...rest] = beats, [done, , self] = rest, button = FIRST[kind], menu = MENU[kind]
  const opens = tap.press + AFTER, rises = add.press + AFTER, asks = install.press + AFTER, closes = again.press + AFTER
  const entry = menu[1] + LINES[ENTRY] - SCROLL
  const paintHome = (ctx: Ctx, echoes?: Echoes, top = 0) => moved(ctx, ASIDE, top, () => {
    ctx.scale(PAGE, PAGE)
    home(ctx, pictures, echoes)
  })
  const end = ending(PHONE, SCREEN, {
    size: 58, r: 20, x: 54, y: 116, stepX: 84, stepY: 91, count: 10, large: [MIDDLE, 190, 146],
    dock: (ctx, each) => {
      for (let n = 0; n < 4; n++) each(10 + n, 54 + n * 84, 690)
      keys(ctx, rim)
    },
  }, pictures, leave.press, rest, (ctx, t) => {
    paintHome(ctx, {}, LOWERED[kind])
    veil(ctx, SCREEN, 0.36 * (1 - span(t, leave.press + AFTER, 0.3)))
    BARS[kind](ctx, () => 1)
  }, paintHome)
  /** ブラウザの段の大きさ。順に、ぽん、と出る（はじめと、おわりの、自分で押す番で） */
  const size = (t: number, n: number) => pop(t, (t < done.from ? OPENING - 1 : end.back) + n * 0.1, 1.15)
  const down = (t: number) => lowered(LOWERED[kind], size(t, 0))
  const begin = opening(PHONE, SCREEN, pictures, paintHome, [LOGO[0] * PAGE + ASIDE, LOGO[1] * PAGE, LOGO[2] * PAGE], down)

  const push = swipe(add, [262, menu[1] + 590], SCROLL)
  const menuBox = (t: number) => mixBox(button, menu, glide(t, opens) - slowStart(span(t, rises, 0.2)))
  const sheetTop = (t: number) => (1 - settle(t, rises, 0.48, 0.28, 0.02)) * 300 + slowStart(span(t, asks, 0.3)) * 300

  const first = (beat: Beat): Stop => ({ beat, box: () => button, face: (ctx) => glyph(ctx, SYMBOL.kebab, ...middle(button), 29, '#fff') })
  const stops: Stop[] = [
    first(tap),
    {
      beat: add, box: (t) => [menu[0] + 7, entry + SCROLL - push.by(t) - 22.5, menu[2] - 14, ROW, 16], face: (ctx, [x, y, , h]) => {
        glyph(ctx, SYMBOL.install, x + 19, y + h / 2, 25, '#fff', 2.1)
        write(ctx, 'ホーム画面に追加', x + 42, y + h / 2, 17.5, '#fff')
      },
    },
    {
      beat: install, box: (t) => [UPPER[0], UPPER[1] + sheetTop(Math.min(t, asks)), UPPER[2], UPPER[3], UPPER[4]], face: (ctx, [x, y, , h]) => {
        icon(ctx, pictures.icon, x + 41.5, y + h / 2, 37)
        badge(ctx, y + h / 2, ink)
        write(ctx, 'インストール', x + 74, y + h / 2, 20, '#fff')
        glyph(ctx, SYMBOL.forward, x + 296, y + h / 2, 21, BEND, 2.2)
      },
    },
    { beat: again, box: () => INSTALL, face: (ctx, box) => write(ctx, 'インストール', ...middle(box), 18, '#fff', 'center') },
    { beat: leave, box: () => HOME_KEY, face: (ctx, box) => glyph(ctx, SYMBOL.circle, ...middle(box), 27, '#fff', 2.4) },
  ]
  const [bx, by] = middle(button), [homeX, homeY] = middle(HOME_KEY)
  const touches: Touch[] = [
    { press: tap.press, at: [bx + 5, by + 9] },
    { press: add.press, at: [menu[0] + 200, entry + 10], push },
    { press: install.press, at: [254, 642] },
    { press: again.press, at: [293, 473] },
    { press: leave.press, at: [homeX + 6, homeY + 9] },
    end.touch,
  ]

  const begins: Shot = { x: 250, y: kind === 'top' ? 0 : 800, w: 310, h: 320, near: 1.2, air: 30 }
  const cuts: Cut[] = [
    [0, 0, wholeOf(PHONE)],
    [OPENING - 0.55, 0.95, begins],
    // メニューと、下から出てくる行は、同じところで見せる
    [opens, 0.85, wide(640)],
    [asks, 0.85, wide(440)],
    [closes, 0.9, { ...wide(800), foot: 50 }],
    [leave.press + AFTER, 0.9, end.near],
    ...end.cuts,
    [end.back, 0.95, begins],
  ]

  const pageMenu = (ctx: Ctx, t: number) => {
    if (t < opens || t > rises + 0.2) return
    const box = menuBox(t)
    shade(ctx, box, 8, 28, 0.24 * clamp((box[3] - button[3]) / 320))
    plate(ctx, box, tile)
    inside(ctx, box, () => faded(ctx, span(t, opens + 0.2, 0.26) * (1 - span(t, rises, 0.1)), () => moved(ctx, 0, menu[1] - push.by(t), () => menuRows(ctx, menu))))
    pull(ctx, t, add, push)
  }

  const sheet = (ctx: Ctx, t: number) => {
    if (t < rises || t > asks + 0.4) return
    moved(ctx, 0, sheetTop(t), () => {
      shade(ctx, SHEET, 0, 34, 0.24)
      plate(ctx, SHEET, tile)
      sheetRows(ctx, pictures)
    })
  }

  /** まんなかの小さな窓。大きくなりながら出て、ちぢんで消える */
  const question = (ctx: Ctx, t: number) => {
    const appears = asks + 0.28, closing = slowStart(span(t, closes, 0.18))
    if (t < appears || closing === 1) return
    faded(ctx, span(t, appears, 0.08) * (1 - span(t, closes + 0.1, 0.08)), () => sized(ctx, middle(WINDOW), 0.84 + 0.16 * pop(t, appears, 1.2) - 0.16 * closing, () => windowFace(ctx, pictures)))
  }

  return {
    phone: PHONE, cuts, touches, body: begin.body, view: begin.view,
    paint: (ctx, t) => {
      if (t < OPENING) begin.paint(ctx, t)
      if (t < leave.press + AFTER || t > end.back) {
        if (t >= OPENING || down(t) > 0) paintHome(ctx, {}, down(t))
        veil(ctx, SCREEN, 0.36 * inOut(span(t, t < done.from ? OPENING - 0.45 : end.back, 0.7)))
        if (t > OPENING - 1) BARS[kind](ctx, (n) => size(t, n))
        pageMenu(ctx, t)
        // Chrome は、うしろを暗くする
        veil(ctx, SCREEN, 0.2 * (soft(span(t, rises, 0.35)) - soft(span(t, closes, 0.35))), ink)
        sheet(ctx, t)
        question(ctx, t)
        const told = span(t, closes + 0.4, 0.3) * (1 - span(t, leave.press - 1.2, 0.3))
        faded(ctx, told, () => notice(ctx, (kind === 'top' ? 716 : 660) + (1 - told) * 12))
        faded(ctx, span(t, 1.15, 0.4), () => round(ctx, MIDDLE, 20, 6.5, t > OPENING - 0.75 ? BAR : rim))
      }
      end.paint(ctx, t)
      // メニューの行は、メニューの中だけに見える
      if (t >= opens && t < rises) inside(ctx, menuBox(t), () => target(ctx, t, stops))
      else if (t < leave.press + AFTER) target(ctx, t, stops)
      else target(ctx, t, [first(self)])
    },
    over: (ctx, t) => {
      if (t < OPENING) begin.over(ctx, t)
      for (const { beat, box } of stops) call(ctx, t, (beat === add ? push.from + 1.1 : beat.from) + 0.45, beat.press, box(t))
      call(ctx, t, self.from + 0.45, self.press, button)
      end.over(ctx, t)
      // 押した ○ は、その場で、ちぢんで消える
      if (t >= leave.press + AFTER && t < done.from) plate(ctx, stretch(HOME_KEY, 1 - slowStart(span(t, leave.press + AFTER, 0.2))), ink)
    },
  }
}
