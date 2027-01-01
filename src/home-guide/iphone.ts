// iPhone の 5 本。長さは、iPhone の画面（393 × 852）の中の pt。ボタンの場所・順番・大きさは、本物の画面を測ったもの。
import { icon, SMALL, SYMBOL } from './drawings'
import type { Art } from './drawings'
import { BAR, bar, BEND, clamp, faded, glyph, grow, HEAD, ink, inOut, inside, line, mixBox, moved, NAME, pale, plate, pop, quick, rim, round, shade, SHELF, sized, slowStart, soft, span, tile, write } from './kit'
import type { Box, Ctx, Shot } from './kit'
import { AFTER, call, ending, glide, home, LOGO, lowered, middle, opening, OPENING, pull, row, swipe, target, veil, wholeOf, WIDTH } from './parts'
import type { Beat, Cut, Echoes, Scene, Stop, Touch } from './parts'
import type { FilmPictures } from './types'

export type IPhone = 'lines' | 'dots' | 'share-26' | 'share' | 'share-top'

const SCREEN: Box = [0, 0, 393, 852, 50]
const PHONE = grow(SCREEN, 13)
const MIDDLE = 196.5

// ───── ブラウザのボタン ─────
type First = { box: Box; art: Art; size: number }
const MIDDLE_SHARE: First = { box: [167.5, 768, 58, 48, 18], art: SYMBOL.share, size: 29 }
const FIRST: Record<IPhone, First> = {
  lines: { box: [92.5, 772, 46, 44, 22], art: SYMBOL.lines, size: 26 },
  dots: { box: [311, 770, 48, 48, 24], art: SYMBOL.dots, size: 29 },
  'share-26': MIDDLE_SHARE,
  share: MIDDLE_SHARE,
  'share-top': { box: [329, 59, 48, 45, 22.5], art: SYMBOL.share, size: 27 },
}
/** 浮いている 3 つの形（iOS 26・27） */
const floating = (ctx: Ctx, size: (n: number) => number, left: Art, right: Art) => {
  const shapes: [Box, () => void][] = [
    [[34, 770, 48, 48, 24], () => glyph(ctx, SYMBOL.back, 57, 794, 25, line)],
    [[90, 770, 213, 48, 24], () => {
      glyph(ctx, left, 115.5, 794, 23, line, 1.9)
      bar(ctx, 152, 794, 94, BEND, 9)
      glyph(ctx, SYMBOL.reload, 280, 794, 21, line)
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
  glyph(ctx, SYMBOL.reload, reload, y, 20, line)
}
const five = (ctx: Ctx, y: number, arts: Art[], color: string) => arts.forEach((art, n) => glyph(ctx, art, 39.5 + n * 78.5, y, 27, color, 1.8))
type Bars = (ctx: Ctx, size: (n: number) => number) => void
/** 下に、2 段 */
const twoRows: Bars = (ctx, size) => moved(ctx, 0, (1 - size(0)) * 175, () => {
  shade(ctx, [0, 690, 393, 200, 0], 0, 16, 0.12)
  plate(ctx, [0, 690, 393, 190, 0], SHELF)
  address(ctx, 727, 355)
  five(ctx, 792, [SYMBOL.back, SYMBOL.forward, SYMBOL.share, SYMBOL.books, SYMBOL.tabs], line)
})
const BARS: Record<IPhone, Bars> = {
  lines: (ctx, size) => floating(ctx, size, SYMBOL.lines, SYMBOL.tabs),
  dots: (ctx, size) => floating(ctx, size, SYMBOL.page, SYMBOL.dots),
  'share-26': twoRows,
  share: twoRows,
  'share-top': (ctx, size) => {
    moved(ctx, 0, (size(0) - 1) * 125, () => {
      shade(ctx, [0, -60, 393, 175, 0], 0, 16, 0.12)
      plate(ctx, [0, -60, 393, 175, 0], SHELF)
      address(ctx, 81.5, 40)
      glyph(ctx, SYMBOL.share, 353, 81.5, 25, line, 1.9)
    })
    moved(ctx, 0, (1 - size(1)) * 90, () => {
      plate(ctx, [0, 772, 393, 90, 0], SHELF)
      five(ctx, 800, [SYMBOL.back, SYMBOL.forward, SYMBOL.plus, SYMBOL.tab, SYMBOL.dots], BEND)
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
/** low … はじめに出てくる高さ。add … 「ホーム画面に追加」の行（この画面の上はしから）。kind … となりの行は、はっきりしないブラウザでは、名前を書かない */
type Sheet = { low: Box; add: number; paint: (ctx: Ctx, pictures: FilmPictures, opened: number, label: string, kind: IPhone) => void }
/** iOS 26・27：丸いボタンが 4 つ。右はしの「表示を増やす」を押すか、押し上げると、下に一覧が出る */
const ROUNDS: Sheet = {
  low: [8, 452, 377, 470, 38],
  add: 388 + 3 * ROW,
  paint: (ctx, pictures, opened, label, kind) => {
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
      list(ctx, 388, kind === 'share-top' ? [[150], [118], [132], ADD_ROW] : [['ブックマークの追加先…', SYMBOL.books], ['お気に入りに追加', SMALL.star], ['ページを検索', SMALL.find], ADD_ROW])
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
  const old = kind === 'share', switched = !old && kind !== 'share-top'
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
const BUTTON: Record<IPhone, Shot> = { lines: close(150, 852), dots: close(290, 852), 'share-26': close(MIDDLE, 852, 1), share: close(MIDDLE, 852, 1), 'share-top': close(290, 0) }

export const iphone = (kind: IPhone, beats: Beat[], pictures: FilmPictures): Scene => {
  const menu = MENUS[kind], { box: button, art, size: big } = FIRST[kind], sheet = kind === 'share' ? ROWS : ROUNDS
  // ≡ と ••• だけは、あいだに、メニューの「共有」が入る。共有の画面は、右の「表示を増やす」を押すか、押し上げると、一覧が出る
  const presses = beats.slice(1, -3), rest = beats.slice(-3), [done, , self] = rest
  const tap = presses[0], save = presses[presses.length - 1], add = presses[presses.length - 2]
  const share = menu ? presses[1] : tap, more = presses[presses.length - 3] === share ? undefined : presses[presses.length - 3]
  const opens = tap.press + AFTER, rises = share.press + AFTER, grows = more && more.press + AFTER, last = add.press + AFTER
  const paintHome = (ctx: Ctx, echoes?: Echoes, top = 0) => moved(ctx, 0, top, () => home(ctx, pictures, echoes))
  const end = ending(PHONE, SCREEN, {
    size: 62, r: 15.5, x: 61, y: 122, stepX: 90.3, stepY: 96, count: 10, large: [MIDDLE, 202, 158],
    dock: (ctx, each) => {
      plate(ctx, [13, 742, 367, 92, 34], 'rgba(253,251,244,.45)')
      for (let n = 0; n < 4; n++) each(10 + n, 61 + n * 90.3, 788)
    },
  }, pictures, save.press, rest, NEW_ICON, paintHome)
  /** ブラウザのボタンの大きさ。順に、ぽん、と出る（はじめと、おわりの、自分で押す番で） */
  const size = (t: number, n: number) => pop(t, (t < done.from ? OPENING - 1 : end.back) + n * 0.08, 1.15)
  const down = (t: number) => (kind === 'share-top' ? lowered(80, size(t, 0)) : 0)
  const begin = opening(PHONE, SCREEN, pictures, paintHome, LOGO, down)

  const push = more ? undefined : swipe(add, [262, 772], sheet.low[1] - HIGH)
  const opened = (t: number) => (push ? push.by(t) / (sheet.low[1] - HIGH) : glide(t, grows!))
  const sheetBox = (t: number): Box => {
    const [x, y, w, h, r] = mixBox(sheet.low, FULL, opened(t))
    return [x, y + (1 - glide(t, rises)) * (890 - sheet.low[1]), w, h, r]
  }
  const leaves = (t: number) => slowStart(span(t, save.press + AFTER, 0.55)) * 830

  const first = (beat: Beat): Stop => ({ beat, box: () => button, face: (ctx) => glyph(ctx, art, ...middle(button), big, '#fff', 2.1) })
  const stops: Stop[] = [
    first(tap),
    ...(menu ? [{
      beat: share, box: () => [menu.box[0] + 9, menu.top - 24, menu.box[2] - 18, 48, 25], face: (ctx, [x, y]) => {
        glyph(ctx, SYMBOL.share, x + 32, y + 24, 25, '#fff', 2.1)
        write(ctx, '共有', x + 57, y + 24, 20, '#fff')
      },
    }] as Stop[] : []),
    ...(more ? [{ beat: more, box: () => [297, sheet.low[1] + 264, 66, 66, 33], name: [272, sheet.low[1] + 334, 104, 24, 8], face: (ctx, box) => glyph(ctx, SYMBOL.down, ...middle(box), 32, '#fff', 2.3) }] as Stop[] : []),
    {
      beat: add, fixed: !more, box: (t) => [9, (push ? sheetBox(t)[1] : HIGH) + sheet.add, 375, ROW, 19], face: (ctx, [x, y, , h]) => {
        glyph(ctx, SYMBOL['plus-box'], x + 41, y + h / 2, 26, '#fff', 2.1)
        write(ctx, 'ホーム画面に追加', x + 68, y + h / 2, 20, '#fff')
      },
    },
    { beat: save, box: (t) => [ADD[0], ADD[1] + leaves(t), ADD[2], ADD[3], ADD[4]], face: (ctx, box) => write(ctx, '追加', ...middle(box), 20, '#fff', 'center') },
  ]
  const [bx, by] = middle(button)
  const touches: Touch[] = [
    { press: tap.press, at: [bx + (kind === 'share-top' ? 3 : 7), by + 12] },
    ...(menu ? [{ press: share.press, at: [menu.box[0] + 180, menu.top + 6] }] as Touch[] : []),
    ...(more ? [{ press: more.press, at: [342, sheet.low[1] + 284], turn: -0.62 }] as Touch[] : []),
    { press: add.press, at: [290, HIGH + sheet.add + 30], push },
    { press: save.press, at: [347, 115] },
    end.touch,
  ]

  const cuts: Cut[] = [
    [0, 0, wholeOf(PHONE)],
    [OPENING - 0.55, 0.95, BUTTON[kind]],
    ...(menu ? [[opens, 0.85, wide(menu.look)]] as Cut[] : []),
    // 右はしのボタンを押す手が、画面の外に出ないように
    [rises, 0.85, { ...wide(852), lean: more ? 16 : 0 }],
    [last, 0.9, end.near],
    ...end.cuts,
    [end.back, 0.95, BUTTON[kind]],
  ]

  const pageMenu = (ctx: Ctx, t: number) => {
    const closing = slowStart(span(t, rises, 0.2))
    if (!menu || t < opens || closing === 1) return
    const u = glide(t, opens), box = mixBox(button, menu.box, u - closing), x = menu.box[0]
    shade(ctx, box, 10, 30, 0.22 * clamp((u - closing) * 2))
    plate(ctx, box, tile)
    // 中の行は、ひらくメニューの左上に、ついていく
    inside(ctx, box, () => faded(ctx, span(t, opens + 0.2, 0.26) * (1 - span(t, rises, 0.1)), () => moved(ctx, box[0] - x, box[1] - menu.box[1], () => {
      for (const [y, words] of menu.rows) {
        if (typeof words === 'string') glyph(ctx, SMALL.ribbon, x + 41, y, 23, line, 1.7)
        else plate(ctx, [x + 32, y - 9, 18, 18, 6], pale)
        row(ctx, x + 66, y, words, typeof words === 'string' ? NAME : pale)
      }
      for (const y of menu.lines) bar(ctx, x + 24, y, 198, pale, 1.5)
      glyph(ctx, SYMBOL.share, x + 41, menu.top, 24, line, 1.8)
      write(ctx, '共有', x + 66, menu.top, 18, NAME)
    })))
  }

  const shareSheet = (ctx: Ctx, t: number) => {
    if (t < rises || t > last + 0.8) return
    const card = sheetBox(t), list = grows ? span(t, grows + 0.16, 0.34) : clamp(opened(t) * 2.2 - 0.3)
    shade(ctx, card, 0, 34, 0.24)
    plate(ctx, card, tile)
    inside(ctx, card, () => moved(ctx, 0, card[1], () => sheet.paint(ctx, pictures, list, more ? ink : NAME, kind)))
    if (push) pull(ctx, t, add, push)
  }

  const lastScreen = (ctx: Ctx, t: number) => {
    if (t < last || t > save.press + 0.75) return
    moved(ctx, 0, (1 - glide(t, last)) * 830 + leaves(t), () => {
      shade(ctx, FULL, 0, 34, 0.24)
      naming(ctx, pictures, kind, t % 1.06 < 0.53, t < save.press + 0.05, 1 - span(t, save.from - 0.2, 0.1))
    })
  }

  return {
    phone: PHONE, cuts, touches, body: begin.body, view: begin.view,
    paint: (ctx, t) => {
      if (t < OPENING) begin.paint(ctx, t)
      if (t < save.press + 0.6 || t > end.back) {
        if (t >= OPENING || down(t) > 0) paintHome(ctx, {}, down(t))
        veil(ctx, SCREEN, 0.36 * inOut(span(t, t < done.from ? OPENING - 0.45 : end.back, 0.7)) + 0.2 * soft(span(t, rises, 0.4)) * (t < done.from ? 1 : 0))
        if (t > OPENING - 1) BARS[kind](ctx, (n) => size(t, n))
        pageMenu(ctx, t)
        shareSheet(ctx, t)
        faded(ctx, span(t, 1.15, 0.4), () => plate(ctx, [MIDDLE - 60, 12, 120, 34, 17], rim))
      }
      end.paint(ctx, t)
      lastScreen(ctx, t)
      if (t < save.press + 0.75) target(ctx, t, stops)
      else target(ctx, t, [first(self)])
    },
    over: (ctx, t) => {
      if (t < OPENING) begin.over(ctx, t)
      for (const { beat, box, name } of stops) call(ctx, t, (push && beat === add ? push.from + 1.1 : beat.from) + 0.45, beat.press, box(t), name)
      call(ctx, t, self.from + 0.45, self.press, button)
      end.over(ctx, t)
    },
  }
}
