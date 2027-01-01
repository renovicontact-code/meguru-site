import shape from './emblem.webp?inline'

/** 本の扉と奥付に刷る紋章の型（scene3/assets/emblem-gold.png の形だけを取り出したもの。色は CSS で付ける）。
    サーバーに置くと、返事を待つあいだ Safari が描かないので、アプリの中に入れてある（3 kB） */
export const EMBLEM = `url("${shape}")`
