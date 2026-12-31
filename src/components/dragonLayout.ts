// 弱ったドラゴン（エコー）の画像は、ボタンの枠いっぱいではなく、周りに透明な余白がある。
// しかも生命力の段階ごとに絵が変わり（伏せている・座っている・翼を広げている）、見えている範囲も変わる。
// セリフや生命力のカードをエコーの「すぐ横・すぐ上」に置けるよう、画像の不透明な部分を行ごとに測って使う。

export type Rect = { left: number; top: number; right: number; bottom: number }

type Silhouette = { rows: Float32Array; height: number; firstRow: number }
const silhouettes = new Map<string, Silhouette | null>()
const SAMPLE_WIDTH = 160
const ALPHA_THRESHOLD = 40

// 画像を測れないとき（読み込み前など）の見積もり（dragon-vitality-26-50.webp の実測値）
const FALLBACK = { top: 0.15, left: 0.32, right: 0.78 }

function silhouetteOf(image: HTMLImageElement): Silhouette | null {
  const key = image.currentSrc || image.src
  if (silhouettes.has(key)) return silhouettes.get(key) ?? null
  if (!image.complete || !image.naturalWidth) return null
  let result: Silhouette | null = null
  try {
    const width = SAMPLE_WIDTH
    const height = Math.max(1, Math.round((width * image.naturalHeight) / image.naturalWidth))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context) {
      context.drawImage(image, 0, 0, width, height)
      const data = context.getImageData(0, 0, width, height).data
      const rows = new Float32Array(height * 2).fill(-1)
      let firstRow = -1
      for (let y = 0; y < height; y += 1) {
        let minX = -1
        let maxX = -1
        for (let x = 0; x < width; x += 1) {
          if (data[(y * width + x) * 4 + 3] > ALPHA_THRESHOLD) {
            if (minX < 0) minX = x
            maxX = x
          }
        }
        if (minX >= 0) {
          rows[y * 2] = minX / width
          rows[y * 2 + 1] = (maxX + 1) / width
          if (firstRow < 0) firstRow = y
        }
      }
      result = firstRow >= 0 ? { rows, height, firstRow } : null
    }
  } catch {
    result = null
  }
  silhouettes.set(key, result)
  return result
}

// 弱ったドラゴンがいないとき（卵・孵化したあとのエコー）は、すみかに立っているエコーの絵を測る。
// 次の絵へ入れかわるところなら、次の絵で測る（前の絵で置いたカードや吹き出しが、すぐあとに動かないように）。
export function dragonImage(): HTMLImageElement | null {
  const coming = document.querySelector<HTMLImageElement>('.habitat-echo-stage button > img[data-coming]')
  if (coming?.complete && coming.naturalWidth) return coming
  const dragonImages = [...document.querySelectorAll<HTMLImageElement>('.habitat-weak-dragon > img:not(.is-behind)')]
  const images = dragonImages.length ? dragonImages : [...document.querySelectorAll<HTMLImageElement>('.habitat-echo-button .habitat-echo-image:not(.is-behind)')]
  return images.find((image) => {
    const style = getComputedStyle(image)
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0'
  }) ?? images[0] ?? null
}

export type DragonGeometry = {
  frame: DOMRect
  /** 見えている絵のいちばん上 */
  top: number
  centerX: number
  /** 画面上の y0〜y1 の高さで、絵が見えている左右の端（その高さに絵がなければ null） */
  extent: (y0: number, y1: number) => { left: number; right: number } | null
}

export function dragonGeometry(): DragonGeometry | null {
  const button = document.querySelector<HTMLElement>('.habitat-weak-dragon') ?? document.querySelector<HTMLElement>('.habitat-echo-button')
  const frame = button?.getBoundingClientRect()
  if (!frame || frame.width === 0) return null
  const image = dragonImage()
  const silhouette = image ? silhouetteOf(image) : null
  if (!image || !silhouette) {
    const top = frame.top + frame.height * FALLBACK.top
    return {
      frame,
      top,
      centerX: frame.left + frame.width / 2,
      extent: (y0, y1) => (y1 < top || y0 > frame.bottom ? null : { left: frame.left + frame.width * FALLBACK.left, right: frame.left + frame.width * FALLBACK.right }),
    }
  }
  // object-fit / object-position を反映して、画像の行を画面の座標に置き換える。
  const box = image.getBoundingClientRect()
  const style = getComputedStyle(image)
  const [positionX, positionY] = style.objectPosition.split(' ').map((value) => (value.endsWith('%') ? parseFloat(value) / 100 : 0.5))
  const fit = style.objectFit
  const scaleX = box.width / image.naturalWidth
  const scaleY = box.height / image.naturalHeight
  const scale = fit === 'cover' ? Math.max(scaleX, scaleY) : fit === 'contain' || fit === 'scale-down' ? Math.min(scaleX, scaleY) : NaN
  const drawnWidth = Number.isNaN(scale) ? box.width : image.naturalWidth * scale
  const drawnHeight = Number.isNaN(scale) ? box.height : image.naturalHeight * scale
  const originX = box.left + (box.width - drawnWidth) * (positionX ?? 0.5)
  const originY = box.top + (box.height - drawnHeight) * (positionY ?? 0.5)
  const rowHeight = drawnHeight / silhouette.height
  const top = Math.max(box.top, originY + silhouette.firstRow * rowHeight)
  return {
    frame,
    top,
    centerX: frame.left + frame.width / 2,
    extent: (y0, y1) => {
      const start = Math.max(0, Math.floor((Math.max(y0, box.top) - originY) / rowHeight))
      const end = Math.min(silhouette.height - 1, Math.ceil((Math.min(y1, box.bottom) - originY) / rowHeight))
      let left = Infinity
      let right = -Infinity
      for (let row = start; row <= end; row += 1) {
        const minX = silhouette.rows[row * 2]
        if (minX < 0) continue
        left = Math.min(left, originX + minX * drawnWidth)
        right = Math.max(right, originX + silhouette.rows[row * 2 + 1] * drawnWidth)
      }
      if (!Number.isFinite(left)) return null
      return { left: Math.max(box.left, left), right: Math.min(box.right, right) }
    },
  }
}

/** 相棒の絵が表に出て、描かれたとき（CompanionPicture.tsx が window に知らせる） */
export const COMPANION_SHOWN_EVENT = 'meguru:companion-shown'

// 絵がまだ読み込まれていないとき・表情の絵に入れかわるところなら、絵が出たあとに、もう一度置き直す。
export function whenDragonImageReady(callback: () => void): () => void {
  const image = dragonImage()
  const coming = document.querySelector('.habitat-echo-stage button > img[data-coming]')
  if (!coming && (!image || (image.complete && image.naturalWidth))) return () => {}
  window.addEventListener(COMPANION_SHOWN_EVENT, callback, { once: true })
  return () => window.removeEventListener(COMPANION_SHOWN_EVENT, callback)
}

const toRect = (rect: DOMRect): Rect => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom })

// 重ねてはいけないもの：「次の一歩」（表示中のとき）、「＋」ボタン、開いているメニューの項目
export function layoutObstacles(): Rect[] {
  const rects: Rect[] = []
  const dock = document.querySelector<HTMLElement>('.habitat-next-step-dock')
  if (dock && !dock.classList.contains('is-hidden')) rects.push(toRect(dock.getBoundingClientRect()))
  const plus = document.querySelector<HTMLElement>('.habitat-place-trigger')
  if (plus) rects.push(toRect(plus.getBoundingClientRect()))
  if (document.querySelector('.habitat-place-launcher.is-open')) {
    document.querySelectorAll<HTMLElement>('.habitat-place-pill').forEach((pill) => rects.push(toRect(pill.getBoundingClientRect())))
  }
  return rects
}

export const overlapArea = (a: Rect, b: Rect, pad = 0) =>
  Math.max(0, Math.min(a.right, b.right + pad) - Math.max(a.left, b.left - pad)) * Math.max(0, Math.min(a.bottom, b.bottom + pad) - Math.max(a.top, b.top - pad))
