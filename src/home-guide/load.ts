import { loadHomeFilm } from 'virtual:home-film'
import { siteUrl } from '../lib/site-root'
import type { createFilm } from './film'
import type { FilmPictures } from './types'

export type FilmParts = { createFilm: typeof createFilm; pictures: FilmPictures }

const picture = async (src: string) => {
  const image = new Image()
  image.src = src
  await image.decode().catch((error: unknown) => { if (!image.naturalWidth) throw error })
  return image
}

/** 字幕と動画の文字。届かなくても、端末の文字で見られる */
async function loadLetters() {
  const face = new FontFace('Meguru Guide', `url(${siteUrl('meguru/home-guide/guide.woff2?v=3')}) format('woff2')`, { weight: '700' })
  document.fonts.add(await face.load())
}
let letters: Promise<void> | null = null
export const filmLetters = () => (letters ??= loadLetters().catch(() => { letters = null }))

/** 動画と、その中の絵。again … 何度めの読みなおしか */
export async function loadFilm(companion: string | null, again: number): Promise<FilmParts> {
  const [{ createFilm }, page, icon, echo] = await Promise.all([
    loadHomeFilm(again),
    picture(siteUrl('meguru/home-guide/page.webp?v=1')),
    picture(siteUrl('app-icon-512.png')),
    // 相棒の絵だけは、届かなくても、いないままで始める
    companion ? picture(companion).catch(() => undefined) : undefined,
  ])
  return { createFilm, pictures: { page, icon, echo } }
}
