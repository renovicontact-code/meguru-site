import { chase } from './bookHeft'

// 立体の学びの書に、目を近づけて見る（2 本の指をひらく。パソコンではホイール）。
// 小口の線は、獲得したページの数とちょうど同じ本数ある。近づくと、1 本ずつ見分けて数えられる。
// 近づくのは見る人の目なので、本の重さは関係ない。

type Spot = { x: number; y: number }
/** now＝いまの近さ（1＝いつもの大きさ）・goal＝目あて・speed＝近づく速さ・x と y＝本のずれ・at＝見つめているところ（どちらも、本のまん中から画面の px） */
export type Near = { now: number; goal: number; speed: number; x: number; y: number; at: Spot }

export const farAway = (): Near => ({ now: 1, goal: 1, speed: 0, x: 0, y: 0, at: { x: 0, y: 0 } })

/** いちばん近づいたときの大きさ。表紙の絵が、ぼやけて見えないところまで */
const nearest = (width: number) => Math.max(1, Math.min(3.4, 1800 / (width * Math.min(2, window.devicePixelRatio || 1))))

/** at を見つめて、近さ goal をめざす。2 本の指を動かしているあいだは（follow）、本もいっしょに動く */
export function lookAt(near: Near, goal: number, at: Spot, width: number, follow = false) {
  near.goal = Math.min(nearest(width), Math.max(1, goal))
  if (follow) {
    near.x += at.x - near.at.x
    near.y += at.y - near.at.y
  }
  near.at = at
}

/** seconds だけ進める。見つめているところは、画面の上で動かない。離れるにつれて、本はもとの場所へもどる */
export function stepNear(near: Near, book: { width: number; height: number }, seconds: number, direct: boolean) {
  const before = near.now
  if (direct || Math.abs(near.goal - near.now) < 0.002) {
    near.now = near.goal
    near.speed = 0
  } else [near.now, near.speed] = chase(near.now, near.speed, near.goal, 11, seconds)
  const k = near.now / before
  const hold = (value: number, far: number) => Math.min(far, Math.max(-far, value))
  near.x = hold(near.at.x + (near.x - near.at.x) * k, ((near.now - 1) * book.width) / 2)
  near.y = hold(near.at.y + (near.y - near.at.y) * k, ((near.now - 1) * book.height) / 2)
}
