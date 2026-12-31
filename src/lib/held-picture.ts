// 絵を 1 回だけ読み、手もとに置いておく。
// Safari は、同じ絵でも、使うたび（<img>・CSS の背景・型抜き）にサーバーへ「変わっていないか」を聞き、答えが来るまで何も描かない。
// 電波が弱いと、その間、絵が消えて見える。手もとに置いた絵の URL（blob:）なら聞きに行かないので、すぐ描ける。

export type HeldPicture = {
  /** 手もとの絵の URL。<img>・CSS の背景・立体の本の、どこでも使える */
  url: string
  /** 読みおわって、描ける形になっている絵 */
  image: HTMLImageElement
}

/** 返事が来ないときに、読みなおすまでの長さ */
const PATIENCE = 12000
/** うまく読めなかったとき、もう一度読むまでの間（ぜんぶで 30 秒ほど、あきらめない） */
const AGAIN = [500, 1500, 3000, 5000, 8000, 12000]

const held = new Map<string, Promise<HeldPicture>>()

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
    const timer = window.setTimeout(() => stop.abort(), PATIENCE)
    try {
      const response = await fetch(src, { signal: stop.signal, priority } as RequestInit)
      if (response.status >= 400 && response.status < 500) throw new Missing(`${response.status} ${src}`)
      if (!response.ok) throw new Error(`${response.status} ${src}`)
      return await response.blob()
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
      URL.revokeObjectURL(url)
      throw error
    }
    return { url, image }
  })
  held.set(src, picture)
  picture.catch(() => { held.delete(src) })
  return picture
}
