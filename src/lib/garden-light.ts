import lawn from './garden-light.json'

// 庭の芝生の、場所ごとの日当たり。庭の絵から tools/garden-turtle/lightmap.py が読み取ったもの（庭の絵を描きなおしたら、読み取りなおす）。
// 8画素で1ます、1ますを1文字（0〜9、a〜z の36段）で書いてある。

const cell = (row: number, column: number) => {
  const line = lawn.light[Math.max(0, Math.min(lawn.rows - 1, row))]
  return parseInt(line[Math.max(0, Math.min(lawn.cols - 1, column))], 36) / lawn.max
}

/** 庭の絵（1024×1536）の上の (x, y) の日当たり（0 … 日かげ、1 … 日なた）。ますのあいだは、なめらかにつなぐ */
export function gardenLight(x: number, y: number): number {
  const across = x / lawn.cell - 0.5
  const down = (y - lawn.top) / lawn.cell - 0.5
  const column = Math.floor(across)
  const row = Math.floor(down)
  const right = across - column
  const lower = down - row
  const line = (at: number) => cell(at, column) * (1 - right) + cell(at, column + 1) * right
  return line(row) * (1 - lower) + line(row + 1) * lower
}
