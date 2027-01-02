// 絵を 1 回だけ読み、手もとに置いておく。
// Safari は、同じ絵でも、使うたび（<img>・CSS の背景・型抜き）にサーバーへ「変わっていないか」を聞き、答えが来るまで何も描かない。
// 電波が弱いと、その間、絵が消えて見える。手もとに置いた絵の URL（blob:）なら聞きに行かないので、すぐ描ける。

export type HeldPicture = {
  /** 手もとの絵の URL。<img>・CSS の背景・立体の本の、どこでも使える */
  url: string
  /**
   * 同じ絵を、型抜き（mask）にも使うときの、もう一つの URL。Safari は、型抜きの絵だけ、ほかの絵と別の読みかたをする。
   * 一つの URL を背景と型抜きの両方に使うと、手もとの控えが入れかわりつづけ、見た目を計算しなおすたびに読みなおして、そのあいだ、型抜きした紙が丸ごと消える
   */
  cut: string
  /** 読みおわって、描ける形になっている絵 */
  image: HTMLImageElement
}

/** 何も届かないまま、これだけたったら、読みなおす（少しずつでも届いているあいだは、遅い回線でも待つ） */
const PATIENCE = 12000
/** うまく読めなかったとき、もう一度読むまでの間（ぜんぶで 30 秒ほど、あきらめない） */
const AGAIN = [500, 1500, 3000, 5000, 8000, 12000]

const held = new Map<string, Promise<HeldPicture>>()
const ready = new Map<string, string>()

/** もう手もとにある絵の URL（まだなら undefined）。置きなおした <img> にも、はじめのコマから絵が出るように */
export const heldUrl = (src: string) => ready.get(src)

/** 置いていない絵（404 など）は、読みなおしても同じ */
class Missing extends Error {}

/** 少し待つ。切れていた電波がもどったら、すぐに続ける */
const pause = (length: number) => new Promise<void>((done) => {
  const go = () => {
    window.clearTimeout(timer)
    window.removeEventListener('online', go)
    done()
  }
  const timer = window.setTimeout(go, length)
  window.addEventListener('online', go)
})

async function read(src: string, priority: 'high' | 'low' | 'auto'): Promise<Blob> {
  for (let turn = 0; ; turn += 1) {
    const stop = new AbortController()
    let timer = 0
    const wait = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => stop.abort(), PATIENCE)
    }
    wait()
    try {
      const response = await fetch(src, { signal: stop.signal, priority } as RequestInit)
      if (response.status >= 400 && response.status < 500) throw new Missing(`${response.status} ${src}`)
      if (!response.ok || !response.body) throw new Error(`${response.status} ${src}`)
      const parts: BlobPart[] = []
      const reader = response.body.getReader()
      for (;;) {
        wait()
        const { done, value } = await reader.read()
        if (done) return new Blob(parts, { type: response.headers.get('content-type') ?? '' })
        parts.push(value as BlobPart)
      }
    } catch (error) {
      if (error instanceof Missing || turn >= AGAIN.length) throw error
    } finally {
      window.clearTimeout(timer)
    }
    await pause(AGAIN[turn])
  }
}

/** 絵を読んで、手もとに置く。2 回目からは、置いてあるものをそのまま返す（読めなかったときだけ、次に頼まれたら読みなおす） */
export function holdPicture(src: string, priority: 'high' | 'low' | 'auto' = 'auto'): Promise<HeldPicture> {
  const kept = held.get(src)
  if (kept) return kept
  const picture = read(src, priority).then(async (blob) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch (error) {
      // 読めてはいるのに、先に描いておくことだけ断られたときは、そのまま使う
      if (!image.complete || !image.naturalWidth) {
        URL.revokeObjectURL(url)
        throw error
      }
    }
    ready.set(src, url)
    return { url, cut: URL.createObjectURL(blob), image }
  })
  held.set(src, picture)
  picture.catch(() => { held.delete(src) })
  return picture
}
