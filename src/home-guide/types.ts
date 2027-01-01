// 「ホーム画面に追加する方法」の動画（film.ts）と、それを見せる画面（components/HomeScreenGuide.tsx）の約束。
// 動画は「時刻 t を渡すと、その瞬間の 1 枚を描く」だけのもの。時計・再生・一時停止・字幕は、見せる側がもつ。
// だから、どの瞬間へ飛んでも、止めても、mp4 に書き出しても、同じ絵になる。

/**
 * はじめに押すボタンごとに 1 本（共有ボタンが下のまんなかにある人だけは、そのあとの画面が iOS でちがうので 2 本）。
 * ・iphone-lines … 下の「≡」（iOS 27 の Safari）
 * ・iphone-dots … 右下の「•••」（iOS 26 の Safari）
 * ・iphone-share-26 … 下のまんなかの共有ボタン（iOS 26 からの Safari で、タブを「下」「上」にした人）
 * ・iphone-share … 下のまんなかの共有ボタン（iOS 18 までの Safari）
 * ・iphone-share-top … 右上の共有ボタン（iPhone の Chrome、iPad）
 * ・android-top … 右上の「⋮」（Chrome）
 * ・android-bottom … 右下の「⋮」（ボタンが下に移った Chrome）
 */
export type FilmName = 'iphone-lines' | 'iphone-dots' | 'iphone-share-26' | 'iphone-share' | 'iphone-share-top' | 'android-top' | 'android-bottom'

export type FilmPictures = {
  /** すみか（トップページ）。エコーは描いていない */
  page: CanvasImageSource
  /** ホーム画面に並ぶアイコン（四角。角は、動画のほうで丸める） */
  icon: CanvasImageSource
  /** その人のエコー（まわりは透明） */
  echo?: CanvasImageSource
}

/** 描く場所。長さはどれも CSS の px（canvas は、幅も高さも scale 倍の大きさ） */
export type FilmView = {
  width: number
  height: number
  scale: number
  /** 字幕やボタンに隠れないところ。押すところは、かならずこの中に収める */
  stage: { x: number; y: number; width: number; height: number }
}

export type FilmStep = {
  /** 始まる時刻（秒） */
  from: number
  /** 押すところが見えて、手も届いている時刻。動きを減らす設定のときは、この 1 枚を見せる */
  still: number
}

export type Film = {
  /** 秒。最後の瞬間は、自分で押すところの絵で、そのまま止まっていられる */
  duration: number
  /** steps.ts の同じ名前の手順と、同じ数・同じ順 */
  steps: FilmStep[]
  /** 前に何を描いたかによらず、その瞬間の 1 枚を、全面に描く */
  draw: (ctx: CanvasRenderingContext2D, t: number, view: FilmView) => void
}
