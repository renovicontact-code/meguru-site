// iPhone の 4 本。長さは、iPhone の画面（393 × 852）の中の pt。ボタンの場所・順番・大きさは、本物の画面を測ったもの。
import { icon, SMALL, SYMBOL } from './drawings'
import type { Art } from './drawings'
import { BAR, bar, BEND, clamp, faded, glyph, grow, HEAD, ink, inOut, inside, line, mixBox, moved, NAME, pale, plate, pop, quick, rim, round, shade, SHELF, sized, slowStart, soft, span, tile, write } from './kit'
import type { Box, Ctx, Shot } from './kit'
import { AFTER, call, ending, glide, home, LOGO, lowered, middle, opening, OPENING, row, swipe, target, veil, wholeOf, WIDTH } from './parts'
import type { Beat, Cut, Echoes, Scene, Spot, Touch } from './parts'
import type { FilmPictures } from './types'

export type IPhone = 'lines' | 'dots' | 'share' | 'share-top'

const SCREEN: Box = [0, 0, 393, 852, 50]
const PHONE = grow(SCREEN, 13)
const MIDDLE = 196.5

// ───── ブラウザのボタン ─────
const FIRST: Record<IPhone, { box: Box; art: Art; size: number }> = {
  lines: { box: [92.5, 772, 46, 44, 22], art: SYMBOL.lines, size: 26 },
  dots: { box: [311, 770, 48, 48, 24], art: SYMBOL.dots, size: 29 },
  share: { box: [167.5, 768, 58, 48, 18], art: SYMBOL.share, size: 29 },
  'share-top': { box: [329, 59, 48, 45, 22.5], art: SYMBOL.share, size: 27 },
}
/** 浮いている 3 つの形（iOS 26・27） */
const floating = (ctx: Ctx, size: (n: number) => number, left: Art, right: Art) => {
  const shapes: [Box, () => void][] = [
    [[34, 770, 48, 48, 24], () => glyph(ctx, SMALL.back, 57, 794, 25, line)],
    [[90, 770, 213, 48, 24], () => {
      glyph(ctx, left, 115.5, 794, 23, line, 1.9)
      bar(ctx, 152, 794, 94, BEND, 9)
      glyph(ctx, SMALL.reload, 280, 794, 21, line)
    }],
    [[311, 770, 48, 48, 24], () => glyph(ctx, right, 335, 794, 26, line, 1.8)],
  ]
  shapes.forEach(([box, face], n) => sized(ctx, middle(box), size(n), () => {
    shade(ctx, box, 4, 13, 0.17)
    plate(ctx, box, tile)
    face()
  }))
}
/** アドレスの入った、横長の枠 */
const address = (ctx: Ctx, y: number, reload: number) => {
  plate(ctx, [16, y - 22.5, 361, 45, 22.5], tile)
  bar(ctx, 132, y, 129, BEND, 9)
  glyph(ctx, SMALL.reload, reload, y, 20, line)
}
const five = (ctx: Ctx, y: number, arts: Art[], color: string) => arts.forEach((art, n) => glyph(ctx, art, 39.5 + n * 78.5, y, 27, color, 1.8))
const BARS: Record<IPhone, (ctx: Ctx, size: (n: number) => number) => void> = {
  lines: (ctx, size) => floating(ctx, size, SYMBOL.lines, SMALL.tabs),
  dots: (ctx, size) => floating(ctx, size, SMALL.page, SYMBOL.dots),
  share: (ctx, size) => moved(ctx, 0, (1 - size(0)) * 175, () => {
    shade(ctx, [0, 690, 393, 200, 0], 0, 16, 0.12)
    plate(ctx, [0, 690, 393, 190, 0], SHELF)
    address(ctx, 727, 355)
    five(ctx, 792, [SMALL.back, SMALL.forward, SYMBOL.share, SMALL.books, SMALL.tabs], line)
  }),
  'share-top': (ctx, size) => {
    moved(ctx, 0, (size(0) - 1) * 125, () => {
      shade(ctx, [0, -60, 393, 175, 0], 0, 16, 0.12)
      plate(ctx, [0, -60, 393, 175, 0], SHELF)
      address(ctx, 81.5, 40)
      glyph(ctx, SYMBOL.share, 353, 81.5, 25, line, 1.9)
    })
    moved(ctx, 0, (1 - size(1)) * 90, () => {
      plate(ctx, [0, 772, 393, 90, 0], SHELF)
      five(ctx, 800, [SMALL.back, SMALL.forward, SMALL.plus, SMALL.tab, SYMBOL.dots], BEND)
    })
  },
}

// ───── ボタンから開くメニュー ─────
type Menu = { box: Box; top: number; rows: [y: number, words: string | number][]; lines: number[]; look: number }
const MENUS: Partial<Record<IPhone, Menu>> = {
  lines: {
    box: [85, 312, 246, 508, 34], top: 345, look: 470,
    rows: [[389, 'ブックマークに追加'], [431, 118], [489, 96], [531, 128], [573, 104], [615, 136], [678, 92], [738, 110], [780, 132]],
    lines: [460, 646.5, 708],
  },
  // 「共有」のほかは、順番がはっきりしないので、名前を書かない
  dots: { box: [123, 548, 236, 272, 34], top: 581, look: 852, rows: [[630, 112], [676, 88], [722, 124], [768, 100]], lines: [] },
}

// ───── 共有の画面 ─────
const HIGH = 62
/** いちばん大きくひらいたとき。左右は、画面の外まで */
const FULL: Box = [-3, HIGH, 399, 860, 40]
const COLUMNS = [63, 152, 241, 330]
const closer = (ctx: Ctx, x: number, y: number) => {
  round(ctx, x, y, 21, pale)
  glyph(ctx, SMALL.close, x, y, 24, line)
}
const head = (ctx: Ctx, pictures: FilmPictures) => {
  icon(ctx, pictures.icon, 62, 61, 60)
  write(ctx, 'めぐるマネーサロン', 108, 44, 18.5, HEAD)
  bar(ctx, 108, 67, 122, BAR, 9)
  plate(ctx, [108, 83, 90, 27, 13.5], pale)
  bar(ctx, 122, 96.5, 52, BEND)
  closer(ctx, 350, 36)
  bar(ctx, 30, 129, 333, pale, 1.5)
}
const apps = (ctx: Ctx, y: number) => COLUMNS.forEach((x) => {
  plate(ctx, [x - 31, y - 31, 62, 62, 15], pale)
  bar(ctx, x - 21, y + 46, 42, pale)
})
const ROW = 49
/** 灰色の一覧 */
const list = (ctx: Ctx, top: number, rows: [words: string | number, art?: Art][]) => {
  plate(ctx, [16, top, 361, rows.length * ROW, 24], pale)
  rows.forEach(([words, art], n) => {
    const y = top + (n + 0.5) * ROW
    if (n) bar(ctx, 76, y - ROW / 2, 283, BAR, 1.2)
    if (art) glyph(ctx, art, 50, y, 25, line, 1.7)
    else plate(ctx, [40, y - 10, 20, 20, 6], BAR)
    row(ctx, 77, y, words, art ? NAME : BAR)
  })
}
const ADD_ROW: [string, Art] = ['ホーム画面に追加', SYMBOL['plus-box']]
/** low … はじめに出てくる高さ。add … 「ホーム画面に追加」の行（この画面の上はしから） */
type Sheet = { low: Box; add: number; paint: (ctx: Ctx, pictures: FilmPictures, opened: number, label: string) => void }
/** iOS 26・27：丸いボタンが 4 つ。右はしの「表示を増やす」を押すか、押し上げると、下に一覧が出る */
const ROUNDS: Sheet = {
  low: [8, 452, 377, 470, 38],
  add: 388 + 3 * ROW,
  paint: (ctx, pictures, opened, label) => {
    head(ctx, pictures)
    apps(ctx, 176)
    glyph(ctx, SYMBOL.dots, 330, 176, 27, BEND)
    bar(ctx, 30, 247, 333, pale, 1.5)
    COLUMNS.forEach((x, n) => {
      round(ctx, x, 297, 32, pale)
      if (n < 3) glyph(ctx, [SMALL.copy, SMALL.ribbon, SMALL.glasses][n], x, 297, 29, line, 1.7)
      if (n < 3) bar(ctx, x - 23, 343, 46, pale)
    })
    faded(ctx, 1 - opened * 2, () => {
      glyph(ctx, SYMBOL.down, 330, 297, 29, line)
      write(ctx, '表示を増やす', 324, 346, 16, label, 'center')
    })
    faded(ctx, opened * 2 - 1, () => {
      glyph(ctx, SMALL.up, 330, 297, 29, line)
      bar(ctx, 307, 343, 46, pale)
    })
    faded(ctx, opened, () => moved(ctx, 0, (1 - quick(opened)) * 30, () => {
      list(ctx, 388, [['ブックマークの追加先…', SMALL.books], ['お気に入りに追加', SMALL.star], ['ページを検索', SMALL.page], ADD_ROW])
      list(ctx, 606, [[96], [72], [120]])
      plate(ctx, [140, 774, 113, 44, 22], pale)
      bar(ctx, 160, 796, 73, BAR)
    }))
  },
}
/** iOS 18 まで：はじめから一覧がある。「ホーム画面に追加」は、「お気に入りに追加」のすぐ下 */
const ROWS: Sheet = {
  low: [-3, 404, 399, 860, 40],
  add: 412 + 3 * ROW,
  paint: (ctx, pictures) => {
    head(ctx, pictures)
    for (const x of COLUMNS) {
      round(ctx, x, 177, 30, pale)
      bar(ctx, x - 21, 223, 42, pale)
    }
    apps(ctx, 281)
    list(ctx, 350, [[64]])
    list(ctx, 412, [[132], [104], ['お気に入りに追加', SMALL.star], ADD_ROW, [88], [116], [72]])
  },
}

// ───── 最後の画面（右上の「追加」） ─────
const ADD: Box = [309, 76, 72, 44, 22]
const NEW_ICON = [44, 193, 58] as const
/** caret … 文字を打つところの、点めつする棒。held … アイコンが、まだここにある。blue … 青い「追加」の見え方 */
const naming = (ctx: Ctx, pictures: FilmPictures, kind: IPhone, caret: boolean, held: boolean, blue: number) => {
  // iOS 18 までは、ボタンに形がなく、文字だけ。緑のスイッチは、iOS 26 からの Safari にある
  const old = kind === 'share', switched = kind === 'lines' || kind === 'dots'
  plate(ctx, FULL, '#f3efe3')
  if (old) write(ctx, 'キャンセル', 18, 98, 17, NAME)
  else closer(ctx, 37, 98)
  write(ctx, 'ホーム画面に追加', MIDDLE - 4, 98, 18, HEAD, 'center')
  faded(ctx, blue, () => {
    if (!old) plate(ctx, ADD, '#8fb3d6')
    write(ctx, '追加', middle(ADD)[0], 98, 18, old ? '#8fb3d6' : '#fff', 'center')
  })
  plate(ctx, [-3, 147, 399, 93, 0], tile)
  if (held) icon(ctx, pictures.icon, ...NEW_ICON)
  write(ctx, 'めぐる', 90, 168, 19, HEAD)
  if (caret) bar(ctx, 151, 168, 2.4, '#8fb3d6', 23)
  round(ctx, 366, 168, 8.5, '#d8d2c1')
  glyph(ctx, SMALL.close, 366, 168, 13, tile, 3.2)
  bar(ctx, 90, 193.5, 310, pale, 1.3)
  bar(ctx, 90, 217, 148, BAR, 9)
  if (switched) {
    plate(ctx, [-3, 275, 399, 50, 0], tile)
    write(ctx, 'Webアプリとして開く', 20, 300, 17, NAME)
    plate(ctx, [312, 286, 61, 28, 14], '#7fb089')
    plate(ctx, [338, 288.5, 32.5, 23, 11.5], '#fff')
  }
  const small = switched ? 343 : 262
  bar(ctx, 20, small, 300, '#e0dacb')
  bar(ctx, 20, small + 17, 176, '#e0dacb')
  // 文字を打つキー
  plate(ctx, [-3, 532, 399, 390, 24], '#e2dccd')
  for (let y = 0; y < 3; y++) for (let x = 0; x < 10 - y; x++) plate(ctx, [7 + y * 19 + x * 38.2, 583 + y * 53, 33, 43, 8], tile)
  plate(ctx, [96, 742, 202, 42, 9], tile)
}

// ───── 1 本の流れ ─────
const wide = (y: number): Shot => ({ x: MIDDLE, y, w: PHONE[2], h: 400, near: WIDTH / PHONE[2] })
const close = (x: number, y: number, near = 1.1): Shot => ({ x, y, w: 330, h: 330, near, air: x > MIDDLE ? 30 : 12 })
const BUTTON: Record<IPhone, Shot> = { lines: close(150, 852), dots: close(290, 852), share: close(MIDDLE, 852, 1), 'share-top': close(290, 0) }

export const iphone = (kind: IPhone, beats: Beat[], pictures: FilmPictures): Scene => {
  const menu = MENUS[kind], { box: button, art, size: big } = FIRST[kind], sheet = kind === 'share' ? ROWS : ROUNDS
  // ≡ と ••• は、メニューの「共有」と、「表示を増やす」が、あいだに入る
  const [, tap, ...rest] = beats, [share, more] = menu ? rest : [tap]
  const [add, save, done] = rest.slice(menu ? 2 : 0)
  const opens = tap.press + AFTER, rises = share.press + AFTER, grows = more && more.press + AFTER, last = add.press + AFTER
  const paintHome = (ctx: Ctx, echoes?: Echoes, top = 0) => moved(ctx, 0, top, () => home(ctx, pictures, echoes))
  /** ブラウザのボタンの大きさ。順に、ぽん、と出る */
  const size = (t: number, n: number) => pop(t, OPENING - 1 + n * 0.08, 1.15)
  const down = (t: number) => (kind === 'share-top' ? lowered(80, size(t, 0)) : 0)
  const begin = opening(PHONE, SCREEN, pictures, paintHome, LOGO, down)
  const end = ending(PHONE, SCREEN, {
    size: 62, r: 15.5, x: 61, y: 122, stepX: 90.3, stepY: 96, count: 10, large: [MIDDLE, 202, 158],
    dock: (ctx, each) => {
      plate(ctx, [13, 742, 367, 92, 34], 'rgba(253,251,244,.45)')
      for (let n = 0; n < 4; n++) each(10 + n, 61 + n * 90.3, 788)
    },
  }, pictures, save.press, done, NEW_ICON, paintHome)

  const [bx, by] = middle(button), push = more ? undefined : swipe(add, [262, 772], sheet.low[1] - HIGH)
  const opened = (t: number) => (push ? push.by(t) / (sheet.low[1] - HIGH) : glide(t, grows!))
  const touches: Touch[] = [
    { press: tap.press, at: [bx + (kind === 'share-top' ? 3 : 7), by + 12] },
    ...(menu && more ? [{ press: share.press, at: [menu.box[0] + 180, menu.top + 6] }, { press: more.press, at: [350, sheet.low[1] + 286], turn: -0.5 }] as Touch[] : []),
    { press: add.press, at: [290, HIGH + sheet.add + 30], push },
    { press: save.press, at: [347, 115] },
    end.touch,
  ]
  /** しずくの出るところ（前に押したところ） */
  const before = (beat: Beat, top = 0): Spot => { const [x, y] = touches[beats.indexOf(beat) - 2].at; return [x, y - top] }

  const cuts: Cut[] = [
    [0, 0, wholeOf(PHONE)],
    [OPENING - 0.55, 0.95, BUTTON[kind]],
    ...(menu ? [[opens, 0.85, wide(menu.look)]] as Cut[] : []),
    [rises, 0.85, wide(852)],
    ...(grows ? [[grows, 0.85, wide(520)]] as Cut[] : []),
    [last, 0.9, end.near],
    ...end.cuts,
  ]

  const browser = (ctx: Ctx, t: number) => {
    if (t < OPENING - 1) return
    BARS[kind](ctx, (n) => size(t, n))
    target(ctx, t, tap, button, null, () => glyph(ctx, art, bx, by, big, '#fff', 2.1), tap.press + 0.5)
  }

  const pageMenu = (ctx: Ctx, t: number) => {
    if (!menu || t < opens || t > rises + 0.24) return
    const u = glide(t, opens), box = mixBox(button, menu.box, u), x = menu.box[0]
    faded(ctx, 1 - span(t, rises, 0.22), () => {
      shade(ctx, box, 10, 30, 0.22 * clamp(u * 2))
      plate(ctx, box, tile)
      inside(ctx, box, () => faded(ctx, span(t, opens + 0.2, 0.26), () => {
        for (const [y, words] of menu.rows) {
          if (typeof words === 'string') glyph(ctx, SMALL.ribbon, x + 41, y, 23, line, 1.7)
          else plate(ctx, [x + 32, y - 9, 18, 18, 6], pale)
          row(ctx, x + 66, y, words, typeof words === 'string' ? NAME : pale)
        }
        for (const y of menu.lines) bar(ctx, x + 24, y, 198, pale, 1.5)
        glyph(ctx, SYMBOL.share, x + 41, menu.top, 24, line, 1.8)
        write(ctx, '共有', x + 66, menu.top, 18, NAME)
      }))
      // 押したボタンは、ひらくメニューの下へ、消えていく
      faded(ctx, 1 - span(t, opens, 0.14), () => plate(ctx, button, ink))
      target(ctx, t, share, [x + 9, menu.top - 24, menu.box[2] - 18, 48, 25], before(share), () => {
        glyph(ctx, SYMBOL.share, x + 41, menu.top, 25, '#fff', 2.1)
        write(ctx, '共有', x + 66, menu.top, 20, '#fff')
      })
    })
  }

  const shareSheet = (ctx: Ctx, t: number) => {
    if (t < rises || t > last + 0.8) return
    const o = opened(t), box = mixBox(sheet.low, FULL, o), top = box[1] + (1 - glide(t, rises)) * (890 - sheet.low[1])
    const card: Box = [box[0], top, box[2], box[3], box[4]]
    shade(ctx, card, 0, 34, 0.24)
    plate(ctx, card, tile)
    inside(ctx, card, () => moved(ctx, 0, top, () => sheet.paint(ctx, pictures, grows ? span(t, grows + 0.16, 0.34) : clamp(o * 2.2 - 0.3), more && t > more.from + 0.35 ? ink : NAME)))
    moved(ctx, 0, top, () => {
      if (more) target(ctx, t, more, [297, 264, 66, 66, 33], before(more, top), () => glyph(ctx, SYMBOL.down, 330, 297, 32, '#fff', 2.3), more.press + 0.5)
      target(ctx, t, add, [9, sheet.add, 375, ROW, 19], before(add, top), () => {
        glyph(ctx, SYMBOL['plus-box'], 50, sheet.add + ROW / 2, 26, '#fff', 2.1)
        write(ctx, 'ホーム画面に追加', 77, sheet.add + ROW / 2, 20, '#fff')
      })
    })
  }

  const lastScreen = (ctx: Ctx, t: number) => {
    if (t < last || t > save.press + 0.75) return
    moved(ctx, 0, (1 - glide(t, last)) * 830 + slowStart(span(t, save.press + AFTER, 0.55)) * 830, () => {
      shade(ctx, FULL, 0, 34, 0.24)
      naming(ctx, pictures, kind, t % 1.06 < 0.53, t < save.press + 0.05, 1 - span(t, save.from + 0.5, 0.1))
      target(ctx, t, save, ADD, before(save), () => write(ctx, '追加', middle(ADD)[0], 98, 20, '#fff', 'center'))
    })
  }

  return {
    phone: PHONE, cuts, touches, end: end.end, body: begin.body, view: begin.view,
    paint: (ctx, t) => {
      if (t < OPENING) begin.paint(ctx, t)
      if (t < save.press + 0.6) {
        if (t >= OPENING || down(t) > 0) paintHome(ctx, {}, down(t))
        veil(ctx, SCREEN, 0.36 * inOut(span(t, OPENING - 0.45, 0.7)) + 0.2 * soft(span(t, rises, 0.4)))
        browser(ctx, t)
        pageMenu(ctx, t)
        shareSheet(ctx, t)
        faded(ctx, span(t, 1.15, 0.4), () => plate(ctx, [MIDDLE - 60, 12, 120, 34, 17], rim))
      }
      end.paint(ctx, t)
      lastScreen(ctx, t)
    },
    over: (ctx, t) => {
      if (t < OPENING) begin.over(ctx, t)
      call(ctx, t, tap, [bx, by], Math.max(button[2], button[3]) / 2)
      end.over(ctx, t)
    },
  }
}
