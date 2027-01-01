import type { LeafPainter, Sheet } from './turnGl'
import { paperGrain } from './turnPaper'
import { takePicture } from './turnPicture'
import type { PaperLayers } from './wornPaper'

// めくる紙に貼る絵の棚。めくりそうなページの絵を、手のすいているときに一枚ずつ用意しておき、使わない古いものから片づける。

type Kept = { sheet: Sheet; /** 撮ったときのページの版 */ stamp: number; used: number; bytes: number }

/** paper … 傷んだ本の、紙の絵（ページの写しには入っていないので、ここで下に敷く） */
export type ShelfPage = { key: string; source: HTMLElement; stamp: number; paper: PaperLayers | null }

export class PictureShelf {
  private kept = new Map<string, Kept>()
  private wanted: string[] = []
  /** 紙が動いているあいだでも、すぐに要るもの */
  private urgent: ReadonlySet<string> = new Set()
  private working = ''
  private count = 0
  private timer = 0
  private stopped = false
  private failures = 0
  private desk: HTMLCanvasElement | null = null
  private painter: LeafPainter
  private size: { width: number; height: number; density: number }
  private find: (key: string) => ShelfPage | null
  private quiet: () => boolean
  private arrived: () => void
  private broken: () => void

  constructor(painter: LeafPainter, size: { width: number; height: number; density: number }, more: {
    /** いま組んであるページ */
    find: (key: string) => ShelfPage | null
    /** 紙が動いていないか（動いているあいだは、急ぎのものだけ） */
    quiet: () => boolean
    arrived: () => void
    /** 絵がどうしても撮れない */
    broken: () => void
  }) {
    this.painter = painter
    this.size = size
    this.find = more.find
    this.quiet = more.quiet
    this.arrived = more.arrived
    this.broken = more.broken
  }

  /** 棚に置いてよい量（画面の大きさによらず、数枚ぶんは置く。画素の細かい画面では、枚数を少なめに） */
  private get room() {
    const { width, height, density } = this.size
    return Math.max(64e6, width * height * density * density * 5.4 * (density > 2 ? 5 : 7))
  }

  /** 棚に置ける枚数 */
  get fits() { const { width, height, density } = this.size; return Math.floor(this.room / Math.max(1, width * height * density * density * 5.4)) }

  get(key: string): Sheet | null {
    const kept = this.kept.get(key)
    if (!kept) return null
    this.count += 1
    kept.used = this.count
    return kept.sheet
  }

  isFresh(key: string): boolean {
    const kept = this.kept.get(key)
    return kept !== undefined && kept.stamp === this.find(key)?.stamp
  }

  has(key: string): boolean { return this.kept.has(key) }

  /** 用意してほしいページ（大事な順）。urgent は、紙が動いているあいだでも取りかかる */
  want(keys: readonly string[], urgent: ReadonlySet<string> = new Set()) {
    this.wanted = [...keys]
    this.urgent = urgent
    this.trim()
    if (keys.some((key) => urgent.has(key) && !this.isFresh(key))) { window.clearTimeout(this.timer); this.timer = 0; void this.work() } else this.plan(110)
  }

  private plan(wait: number) {
    if (this.stopped || this.timer) return
    this.timer = window.setTimeout(() => { this.timer = 0; void this.work() }, wait)
  }

  private async work(): Promise<void> {
    if (this.stopped || this.working) return
    const quiet = this.quiet()
    const stale = this.wanted.filter((item) => !this.isFresh(item) && this.find(item))
    if (!stale.length) return
    const key = stale.find((item) => quiet || this.urgent.has(item))
    const page = key === undefined ? null : this.find(key)
    if (key === undefined || !page) { this.plan(160); return }
    this.working = key
    const { width, height, density } = this.size
    const image = await takePicture(page.source, width, height, density)
    // GPU に渡すところは少し重いので、急ぎでなければ、紙が止まるのを待つ
    for (let i = 0; !this.stopped && image && !this.quiet() && !this.urgent.has(key) && i < 40; i += 1) await new Promise((ok) => window.setTimeout(ok, 60))
    if (this.stopped) return
    // 紙が動いているあいだは、描くのと GPU に渡すのを、別のコマに分ける
    let sheet: Sheet | null = null
    if (image && this.draw(image, page.paper)) {
      if (!this.quiet()) await new Promise((ok) => window.setTimeout(ok, 20))
      if (this.stopped) return
      sheet = this.send()
    }
    this.working = ''
    if (this.quiet()) this.rest()
    if (sheet) {
      this.painter.free(this.kept.get(key)?.sheet ?? null)
      this.count += 1
      this.kept.set(key, { sheet, stamp: page.stamp, used: this.count, bytes: sheet.width * sheet.height * 5.4 })
      this.failures = 0
      this.arrived()
    } else {
      this.failures += 1
      if (this.failures > 2) { this.broken(); return }
    }
    this.plan(this.urgent.has(key) ? 0 : 40)
  }

  /** 画像を、紙の目を重ねて GPU に渡す */
  upload(image: CanvasImageSource, paper: PaperLayers | null): Sheet | null { return this.draw(image, paper) ? this.send() : null }
  private send(): Sheet | null { try { return this.desk && this.painter.upload(this.desk) } catch { return null } }

  /** 画像を机に描いて、紙の目を重ねる。傷んだ本では、紙・しみ・刷ったもの・型抜きの順（page-turn.css の [data-ruin] と同じ） */
  private draw(image: CanvasImageSource, paper: PaperLayers | null): boolean {
    try {
      const { width, height, density } = this.size
      this.desk ??= document.createElement('canvas')
      const { desk } = this
      desk.width = Math.ceil(width * density)
      desk.height = Math.ceil(height * density)
      const ctx = desk.getContext('2d')
      if (!ctx) return false
      if (paper) {
        ctx.drawImage(paper.paper, 0, 0, desk.width, desk.height)
        if (paper.flip) ctx.setTransform(-1, 0, 0, 1, desk.width, 0)
        ctx.drawImage(paper.stain, 0, 0, desk.width, desk.height)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
      ctx.drawImage(image, 0, 0)
      if (paper) {
        // 紙の目は、紙の絵のほうに入っている
        ctx.globalCompositeOperation = 'destination-in'
        ctx.drawImage(paper.paper, 0, 0, desk.width, desk.height)
        return true
      }
      const grain = paperGrain()
      const pattern = grain && ctx.createPattern(grain.image, 'repeat')
      if (grain && pattern) {
        const scale = (density * grain.size) / grain.image.width
        ctx.globalCompositeOperation = 'source-atop'
        ctx.scale(scale, scale)
        ctx.fillStyle = pattern
        ctx.fillRect(0, 0, desk.width / scale, desk.height / scale)
      }
      return true
    } catch { return false }
  }

  /** 絵のもとの大きさの机を片づける（使っていないあいだ、場所をとらないように） */
  rest() { if (this.desk && !this.working) { this.desk.width = 1; this.desk.height = 1 } }

  private trim() {
    let bytes = 0
    for (const kept of this.kept.values()) bytes += kept.bytes
    const old = [...this.kept.entries()].filter(([key]) => !this.wanted.includes(key)).sort((a, b) => a[1].used - b[1].used)
    for (const [key, kept] of old) {
      if (bytes <= this.room) break
      this.painter.free(kept.sheet)
      this.kept.delete(key)
      bytes -= kept.bytes
    }
  }

  dispose() {
    this.stopped = true
    this.working = ''
    window.clearTimeout(this.timer)
    for (const kept of this.kept.values()) this.painter.free(kept.sheet)
    this.kept.clear()
    this.rest()
    this.desk = null
  }
}
