// トップページの庭の絵（背景と、記念日の飾り）は2つの大きさを用意し、画面の細かさに合うほうをブラウザーに選ばせる。
// - 幅2048（◯◯-2048.webp）：スマホ・ふつうの画面
// - 幅3072（◯◯-3072.webp）：パソコンの高精細な画面・タブレット
// 絵は画面いっぱいに cover で置く（縦横比 2:3）ので、表示の幅は「画面の幅」か「画面の高さの3分の2」の大きいほう。
// index.html の先読み（imagesrcset・imagesizes）も、これと同じ組み合わせにしておく。
// 物語のシーンは、絵の大きさ（1024×1536）をもとに物の位置を計算しているので、もとの morning-garden.webp のまま使う。
const GARDEN_IMAGE_SIZES = 'max(100vw, 66.67vh)'

/** 絵の <img> に付ける属性。2つの大きさがある絵なら srcSet も付ける */
export function gardenImageProps(src: string) {
  if (!src.includes('-2048.webp')) return { src }
  return { src, srcSet: `${src} 2048w, ${src.replace('-2048.webp', '-3072.webp')} 3072w`, sizes: GARDEN_IMAGE_SIZES }
}
