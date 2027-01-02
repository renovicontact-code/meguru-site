// 立体の本を描ける端末かどうか。描く部品（GPU）がなく、計算だけで描く端末では、なめらかに動かないので使わない（呼ぶ側が、軽い本に代える）。
// 立体の本のプログラム（three.js）や絵を読むまえに、これだけで確かめられるように、分けてある。
import { isWebKit } from '../../lib/webkit'

/** 描けるなら、その canvas の描くところ（three.js も、これをそのまま使う）。描けないなら null */
export function solidContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false,
    powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
  })
  if (!gl || gl.isContextLost()) return null
  const chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  if (!/swiftshader|llvmpipe|softpipe|software|basic render/i.test(chip)) return gl
  leaveContext(gl)
  return null
}

/** 使わないことにした描くところを、すぐに返す（同時に持てる数に、かぎりがある） */
export function leaveContext(gl: WebGL2RenderingContext) {
  if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
}

/** canvas を画面からはずす。Safari で、描くところを失ったとき（絵の本に代わるとき）だけは、3 コマおくれてはずす。
 *  Safari は、はずした canvas をすぐに消し、いま置いた絵の本は少しあとから出すので、すぐにはずすと、本のない絵がはさまる。
 *  Chrome は、描くところを失った canvas を白い板にして見せるので、残しておかない */
export function clearCanvas(canvas: HTMLCanvasElement) {
  if (!isWebKit() || !canvas.isConnected || !canvas.getContext('webgl2')?.isContextLost()) { canvas.remove(); return }
  let left = 3
  const wait = () => { if (left-- > 0) window.requestAnimationFrame(wait); else canvas.remove() }
  wait()
}
