import { EYE, FULL_RISE, along, farEnd, mix, placeOf, smooth, type Bend, type Spot } from './turnShape'

// 曲がっている紙を描く（WebGL2）。描くのは、曲がっているところ・浮いているところ・影だけで、平らなところは本物の DOM のまま。
// 紙は、軸に平行な線でできた面（turnShape.ts）なので、細い帯を並べた一枚の布で、正確に描ける。
// 重なりは、描く順で決める：右で寝ているほうは番号の大きい紙から、左へかぶさるほうは番号の小さい紙から。

/** 紙に貼る絵 */
export type Sheet = { texture: WebGLTexture; width: number; height: number }

/** 紙の片面。ink は刷りの濃さ（絵が間に合わなかったとき、白い紙から浮かびあがらせる） */
export type Face = { sheet: Sheet | null; ink: number; right: boolean }

export type AirLeaf = {
  bend: Bend
  /** 左のページをめくっている（左右が逆） */
  mirror: boolean
  /** はじめに見えている面と、その裏 */
  face: Face
  back: Face
  /** とじ目からここまでは、本物の DOM のページが見えている（0 以下 = DOM は見えていない。平らなところも、ぜんぶ描く） */
  cut: number
  /** この紙の上にのっている DOM のページが、とじ目からどこまであるか（その下は描かない。なければ 0） */
  above: number
  /** 全体の濃さ（着地したあと、下の DOM へなじませる） */
  alpha: number
}

/** 描く範囲（px。本のとじ目の上のはしが原点） */
export type Stage = {
  left: number
  top: number
  width: number
  height: number
  density: number
  pageWidth: number
  pageHeight: number
  spread: boolean
  /** 影の落ちる紙が、とじ目の左にどこまであるか */
  paperLeft: number
  /** 一枚ずつのとき、めくった紙が本の左で消えていくところ（なければ、ずっと左） */
  fadeLeft: number
}

/** 曲がりはじめる線からこの長さだけ手前で、DOM のページを切る（速く動くときは、もっと手前で） */
export const SEAM = 22
/** つなぎ目の手前で、絵の紙が濃くなっていく長さと、すっかり濃くなってから DOM を切るまでの長さ */
const FADE = 18
const SURE = 6
const LIGHT = [-0.36, -0.2, 0.91] as const
const SLICES = 52
const STOPS = SLICES + 12
const PROFILE = 40

const LEAF_VERTEX = `#version 300 es
layout(location=0) in vec4 a; // s, x, z, 傾き
layout(location=1) in float e; // 線のどちらのはしか
uniform vec4 uAxis; // cos, sin, yc, 左右（1 か -1）
uniform vec2 uAlong;
uniform vec4 uView;
uniform vec3 uEye;
out vec2 vPaper; out float vTurn; out float vS; out float vRise;
void main(){
  float t = mix(uAlong.x, uAlong.y, e); vec2 u = uAxis.xy, n = vec2(-u.y, u.x), o = vec2(0., uAxis.z);
  vPaper = a.x*u + t*n + o; vTurn = a.w; vS = a.x; vRise = a.z;
  vec2 g = a.y*u + t*n + o; g.x *= uAxis.w;
  float w = (uEye.z - a.z)/uEye.z; vec2 q = uEye.xy + (g - uEye.xy)/w;
  vec2 c = (q - uView.xy)/uView.zw*2. - 1.;
  gl_Position = vec4(c.x*w, -c.y*w, 0., w);
}`

const LEAF_PIXEL = `#version 300 es
precision highp float;
in vec2 vPaper; in float vTurn; in float vS; in float vRise; out vec4 color;
uniform sampler2D uMain, uThrough, uBlank;
uniform vec2 uPage, uUnit; // ページの大きさ, 紙の 1px が絵の中でどれだけか
uniform vec4 uInk; // この面の刷りの濃さ, 裏の刷りの濃さ, 透ける強さ, 裏の面か
uniform vec2 uSide; // この面・裏の面が、右のページなら 1
uniform vec3 uLight, uTone;
uniform float uMirror, uRound;
uniform vec2 uFade; // DOM のページとのつなぎ：とじ目からここまでで濃くする
uniform vec4 uRim; // 紙の見えなくなる線：向き x, 向き y, 位置, 使うか
uniform float uAbove; // 上にのっている DOM のページのはし
uniform vec3 uScale; // 1px あたりの画素, 紙が浮いたとみなす高さ, 全体の濃さ
uniform vec3 uLeft; // 描く範囲の左のはし, 紙が消えていくところ, 消えるまでの幅
float hash(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
void main(){
  vec2 q = vPaper*uUnit; float wide = uPage.x*uUnit.x;
  vec2 m = vec2(uSide.x > .5 ? q.x : wide - q.x, q.y), r = vec2(uSide.y > .5 ? q.x : wide - q.x, q.y);
  vec4 c = texture(uMain, m);
  float s = sin(vTurn), k = cos(vTurn), lift = clamp(vRise/uScale.y, 0., 1.);
  // 真横から見えるところ（いちばんふくらんだ線のきわ）の字は、点になってちらつくので、消しておく。要るところだけ、白い紙も読む
  vec2 mx = dFdx(m), my = dFdy(m), rx = dFdx(r)*2.3*uScale.x, ry = dFdy(r)*2.3*uScale.x;
  float ink = uInk.x*smoothstep(.09, .3, abs(k));
  if(ink < .999) c = mix(textureGrad(uBlank, m, mx, my), c, ink);
  // 裏の刷りが、光に透けて、ぼんやり見える（寝ているあいだは見えない。傷んだ紙の穴は、透けるものがない）
  float thin = uInk.y*uInk.z*lift*(.6 + .4*s);
  if(thin > .002){ vec4 far = textureGrad(uThrough, r, rx, ry); c.rgb *= mix(vec3(1.), clamp(far.rgb/(uTone*max(far.a, .05)), 0., 1.), thin*smoothstep(.4, 1., far.a)); }
  // 曲がりの光：傾きだけで決まるので、とちゅうで段がつかない
  vec3 n = vec3(-s*uMirror, 0., k)*(uInk.w > .5 ? -1. : 1.);
  float shade = (.62 + .38*max(0., dot(n, uLight)))/(.62 + .38*uLight.z);
  shade *= 1. - .05*s*uInk.w;
  c.rgb *= mix(vec3(.80,.70,.52), vec3(1.), clamp((shade - .55)/.45, 0., 1.))*max(1., min(shade, 1.055));
  // 紙のふち：角をほんの少し丸め、画素の途中で切れないようにする
  vec2 px = max(vec2(length(vec2(dFdx(vPaper.x), dFdy(vPaper.x))), length(vec2(dFdx(vPaper.y), dFdy(vPaper.y)))), vec2(1e-4));
  vec2 d = abs(vPaper - uPage*.5) - uPage*.5 + uRound;
  float edge = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - uRound;
  float cover = clamp(.5 - edge/(d.x > d.y ? px.x : px.y), 0., 1.);
  c.rgb += (1. - smoothstep(0., 1.1, -edge))*lift*.035*c.a;
  if(uRim.w > .5) cover *= clamp(.5 + (uRim.z - dot(vec2(gl_FragCoord.x, -gl_FragCoord.y), uRim.xy)), 0., 1.);
  if(uFade.y > uFade.x) cover *= smoothstep(uFade.x, uFade.y, vPaper.x);
  if(uLeft.y > -9e4) cover *= smoothstep(uLeft.y - uLeft.z, uLeft.y, gl_FragCoord.x/uScale.x + uLeft.x);
  if(uAbove > 0.) cover *= clamp((vPaper.x - uAbove)*uScale.x + .5, 0., 1.);
  c.rgb += (hash(gl_FragCoord.xy) - .5)/255.*step(.002, s);
  color = c*cover*uScale.z;
}`

const SHADE_VERTEX = `#version 300 es
layout(location=0) in vec2 g;
uniform vec3 uProfile[${PROFILE}]; // s, x, z
uniform vec4 uAxis; uniform vec2 uAlong, uPage, uSpan; uniform vec4 uView; uniform vec3 uEye;
uniform float uOn; // 0 = 下のページや、寝ているところに落ちる影、1 = 立ちあがっていくところに落ちる影
uniform float uSoft; // 影が、折り目からこの長さで濃くなる（0 = はじめから）
out float vShade; out vec2 vPlace, vSheet;
// 空の光（やわらかい）と、左上からの光（向きがある）を、紙がどれだけさえぎるか。a は紙の面からの角度、b は床からの角度
float sky(float a, float b){ return .5 - .5*cos(a) + .55*smoothstep(1.05, 2.75, uAxis.w > 0. ? b : 3.14159 - b)*(uAxis.w > 0. ? 1. : -1.); }
void main(){
  vec2 u = uAxis.xy, n = vec2(-u.y, u.x); float t = mix(uAlong.x, uAlong.y, g.y), q = mix(uSpan.x, uSpan.y, uOn > .5 ? g.x : g.x*g.x);
  // この高さで切った断面に、紙がどこからどこまであるか
  float low = t*u.y/u.x, high = (uPage.x + t*u.y)/u.x;
  if(abs(u.y) > 1e-4){ float a = (-uAxis.z - t*u.x)/u.y, b = (uPage.y - uAxis.z - t*u.x)/u.y; low = max(low, min(a, b)); high = min(high, max(a, b)); }
  // 影を受けるところ：床の上の点か、紙の上の点（そこでの紙の傾きも）
  vec3 spot = vec3(q, q, 0.); float lean = 0.;
  if(uOn > .5) for(int i = 1; i < ${PROFILE}; i++) if(uProfile[i].x >= q || i == ${PROFILE - 1}){
    vec3 a = uProfile[i - 1], b = uProfile[i]; vec2 e = b.yz - a.yz; spot = mix(a, b, clamp((q - a.x)/max(b.x - a.x, 1e-4), 0., 1.)); if(dot(e, e) > 1e-8) lean = atan(e.y, e.x); break;
  }
  float from = 9., to = -9., top = 0., k = cos(lean), l = sin(lean); vec3 before = uProfile[0];
  if(high > low) for(int i = 0; i < ${PROFILE}; i++){
    vec3 p = uProfile[i]; bool last = p.x > high;
    if(last) p = mix(before, p, clamp((high - before.x)/max(p.x - before.x, 1e-4), 0., 1.));
    if(p.x >= low - 1.){
      top = max(top, p.z); vec2 d = p.yz - spot.yz;
      // とじ目の上では、紙の点と影を受ける点が重なる。同じ点どうしの向きは決まらず（atan(0, 0)）、Safari では縦に黒い点線が出るので、見ない
      if(uOn > .5 ? p.x > q && dot(d, d) > .25 : dot(d, d) > 1e-6){ float a = atan(max(d.y*k - d.x*l, 0.), d.x*k + d.y*l); from = min(from, a); to = max(to, a); }
    }
    before = uProfile[i]; if(last) break;
  }
  // 紙が寝るにつれて、影も消える
  vShade = to > from ? (sky(to, to + lean) - sky(from, from + lean))/1.55*smoothstep(0., 22., top) : 0.;
  if(uSoft > 0.) vShade *= smoothstep(0., uSoft, q - uSpan.x);
  vec2 o = vec2(0., uAxis.z), w = spot.y*u + t*n + o; vSheet = q*u + t*n + o; w.x *= uAxis.w; vPlace = w;
  float far = (uEye.z - spot.z)/uEye.z; w = uEye.xy + (w - uEye.xy)/far;
  vec2 c = (w - uView.xy)/uView.zw*2. - 1.; gl_Position = vec4(c.x*far, -c.y*far, 0., far);
}`

const SHADE_PIXEL = `#version 300 es
precision highp float;
in float vShade; in vec2 vPlace, vSheet; out vec4 color;
uniform float uPower, uOn; uniform vec4 uBook; uniform vec2 uPage; // 影の落ちるところ（本の紙の範囲か、その紙の上だけ）
void main(){
  float a = clamp(vShade, 0., 1.); a = a*a*(1.6 - .6*a)*uPower;
  if(uOn > .5){ vec2 d = abs(vSheet - uPage*.5) - uPage*.5; a *= clamp(.5 - max(d.x, d.y), 0., 1.); }
  else { vec2 d = max(uBook.xy - vPlace, vPlace - uBook.zw); a *= 1. - smoothstep(0., 9., max(d.x, d.y)); }
  a += (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5)/255.*step(.003, a);
  color = vec4(vec3(.17,.105,.03)*a, a);
}`

type Cut = { count: number; peak: number; rim: number; from: number; to: number }

export class LeafPainter {
  readonly canvas: HTMLCanvasElement
  /** 紙に、破れ目や穴がある */
  torn = false
  private gl: WebGL2RenderingContext
  private leaf: WebGLProgram
  private shade: WebGLProgram
  private at: Record<string, WebGLUniformLocation | null> = {}
  private under: Record<string, WebGLUniformLocation | null> = {}
  private strip: WebGLBuffer
  private stripShape: WebGLVertexArrayObject
  private gridShape: WebGLVertexArrayObject
  private gridCount: number
  private stage: Stage | null = null
  private blanks: { left: Sheet; right: Sheet } | null = null
  private sharpen: { name: number; most: number } | null
  // 一コマごとに作りなおさない入れもの
  private line = Array.from({ length: 12 }, () => ({ s: new Float32Array(STOPS), x: new Float32Array(STOPS), z: new Float32Array(STOPS), a: new Float32Array(STOPS) }))
  private corner = new Float32Array(STOPS * 8 + 16)
  private profile = new Float32Array(PROFILE * 3)
  private spot: Spot = { x: 0, z: 0, a: 0 }

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    if (!gl) throw new Error('WebGL2 がない')
    this.canvas = canvas
    this.gl = gl
    this.leaf = this.build(LEAF_VERTEX, LEAF_PIXEL)
    this.shade = this.build(SHADE_VERTEX, SHADE_PIXEL)
    for (const name of ['uAxis', 'uAlong', 'uView', 'uEye', 'uMain', 'uThrough', 'uBlank', 'uPage', 'uUnit', 'uInk', 'uSide', 'uLight', 'uTone', 'uMirror', 'uRound', 'uFade', 'uRim', 'uAbove', 'uScale', 'uLeft']) this.at[name] = gl.getUniformLocation(this.leaf, name)
    for (const name of ['uProfile', 'uAxis', 'uAlong', 'uPage', 'uSpan', 'uView', 'uEye', 'uOn', 'uSoft', 'uPower', 'uBook']) this.under[name] = gl.getUniformLocation(this.shade, name)
    const buffer = (data: Float32Array | Uint16Array | number, target: number, use: number) => {
      const made = gl.createBuffer()
      gl.bindBuffer(target, made)
      if (typeof data === 'number') gl.bufferData(target, data, use)
      else gl.bufferData(target, data, use)
      return made
    }
    this.stripShape = gl.createVertexArray()
    gl.bindVertexArray(this.stripShape)
    this.strip = buffer(this.corner.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
    buffer(Float32Array.from({ length: STOPS * 2 + 4 }, (_, i) => i % 2), gl.ARRAY_BUFFER, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0)
    const across = 90
    const down = 14
    const points: number[] = []
    const order: number[] = []
    for (let j = 0; j <= down; j += 1) for (let i = 0; i <= across; i += 1) points.push(i / across, j / down)
    for (let j = 0; j < down; j += 1) for (let i = 0; i < across; i += 1) { const p = j * (across + 1) + i; order.push(p, p + 1, p + across + 1, p + 1, p + across + 2, p + across + 1) }
    this.gridCount = order.length
    this.gridShape = gl.createVertexArray()
    gl.bindVertexArray(this.gridShape)
    buffer(new Float32Array(points), gl.ARRAY_BUFFER, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    buffer(new Uint16Array(order), gl.ELEMENT_ARRAY_BUFFER, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const wide = gl.getExtension('EXT_texture_filter_anisotropic')
    this.sharpen = wide ? { name: wide.TEXTURE_MAX_ANISOTROPY_EXT, most: Math.min(4, gl.getParameter(wide.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null
  }

  private build(vertex: string, pixel: string): WebGLProgram {
    const { gl } = this
    const program = gl.createProgram()
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]] as const) {
      const shader = gl.createShader(kind)
      if (!shader) throw new Error('シェーダーを作れない')
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const notes = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader)).join('\n')
      throw new Error(`シェーダーが通らない: ${notes ?? ''} ${gl.getProgramInfoLog(program) ?? ''}`)
    }
    return program
  }

  get lost() { return this.gl.isContextLost() }

  setStage(stage: Stage) {
    this.stage = stage
    const width = Math.max(1, Math.round(stage.width * stage.density))
    const height = Math.max(1, Math.round(stage.height * stage.density))
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
  }

  /** 絵を GPU に渡す */
  upload(source: HTMLCanvasElement): Sheet {
    const { gl } = this
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (this.sharpen) gl.texParameterf(gl.TEXTURE_2D, this.sharpen.name, this.sharpen.most)
    return { texture, width: source.width, height: source.height }
  }

  free(sheet: Sheet | null) { if (sheet) this.gl.deleteTexture(sheet.texture) }

  /** 何も刷っていない紙（左のページ用・右のページ用） */
  setBlanks(left: Sheet, right: Sheet) { this.blanks = { left, right } }

  /** はじめの一枚で引っかからないように、ごく小さな紙で、描く道具をひととおり使っておく（はじめて描くときに、機械が道具を組み立てるため） */
  warm() {
    const dot = document.createElement('canvas')
    dot.width = dot.height = 4
    const sheet = this.upload(dot)
    const W = 48
    const H = 64
    this.blanks = { left: sheet, right: sheet }
    this.setStage({ left: 0, top: 0, width: W, height: H, density: 1, pageWidth: W, pageHeight: H, spread: false, paperLeft: 0, fadeLeft: -1e5 })
    const face: Face = { sheet: null, ink: 0, right: true }
    const bend: Bend = { T: W * 0.4, L: W * 0.56, phi: 0.2, yc: H * 0.8, W, H }
    this.draw([{ bend, mirror: false, face, back: { ...face, right: false }, cut: 0, above: 0, alpha: 1 }], [1, 1, 1])
    this.clear()
    this.gl.flush()
    this.free(sheet)
    this.blanks = null
    this.stage = null
  }

  clear() {
    const { gl } = this
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  /** 断面を、曲がりの細かさに合わせて区切る */
  private cut(leaf: AirLeaf, into: (typeof this.line)[number], stage: Stage): Cut {
    const { bend } = leaf
    const end = farEnd(bend) + 1.5
    const start = Math.max(bend.T, 0)
    const last = Math.min(end, bend.T + bend.L)
    const c = Math.cos(bend.phi)
    const s = Math.sin(bend.phi)
    const eyeX = stage.spread ? 0 : stage.pageWidth / 2
    const middle = eyeX * (leaf.mirror ? -1 : 1) * c + (stage.pageHeight / 2 - bend.yc) * s
    let count = 0
    let peak = 0
    let rim = -1e9
    const add = (at: number) => {
      placeOf(bend, at, this.spot)
      into.s[count] = at
      into.x[count] = this.spot.x
      into.z[count] = this.spot.z
      into.a[count] = this.spot.a
      const seen = middle + ((this.spot.x - middle) * EYE) / (EYE - this.spot.z)
      if (seen > rim) { rim = seen; peak = count }
      count += 1
    }
    if (last > start) for (let i = 0; i <= SLICES; i += 1) add(start + ((last - start) * i) / SLICES)
    else add(start)
    if (end > last) for (let i = 1; i <= 4; i += 1) add(Math.max(last, start) + ((end - Math.max(last, start)) * i) / 4)
    const [from, to] = along(bend)
    return { count, peak, rim, from: from - 2, to: to + 2 }
  }

  private useLeaf(leaf: AirLeaf, cut: Cut, stage: Stage, reverse: boolean) {
    const { gl, at } = this
    const { bend } = leaf
    const main = reverse ? leaf.back : leaf.face
    const other = reverse ? leaf.face : leaf.back
    const blanks = this.blanks!
    gl.uniform4f(at.uAxis, Math.cos(bend.phi), Math.sin(bend.phi), bend.yc, leaf.mirror ? -1 : 1)
    gl.uniform2f(at.uAlong, cut.from, cut.to)
    gl.uniform1f(at.uMirror, leaf.mirror ? -1 : 1)
    gl.uniform4f(at.uInk, main.sheet ? main.ink : 0, other.sheet ? other.ink : 0, reverse ? 0.2 : 0.12, reverse ? 1 : 0)
    gl.uniform2f(at.uSide, main.right ? 1 : 0, other.right ? 1 : 0)
    gl.uniform3f(at.uScale, stage.density, bend.L * FULL_RISE * 0.4, leaf.alpha)
    // とじ目の向こうへ寝ていくにつれて、本の左のはしで、すっぱり終わる（着いたあとに、本の外へうすい紙が残らないように）
    gl.uniform3f(at.uLeft, stage.left, stage.fadeLeft, mix(64, 1, smooth((-bend.T / bend.L - 0.05) / 0.6)))
    const blank = main.right ? blanks.right : blanks.left
    gl.uniform2f(at.uUnit, stage.density / blank.width, stage.density / blank.height)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, (main.sheet ?? blank).texture)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, (other.sheet ?? blank).texture)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, blank.texture)
  }

  /** 帯を並べて描く */
  private drawStrip(count: number) {
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strip)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.corner, 0, count * 8)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2)
  }

  private put(slot: number, s: number, x: number, z: number, a: number) {
    const { corner } = this
    for (let k = slot * 8; k <= slot * 8 + 4; k += 4) { corner[k] = s; corner[k + 1] = x; corner[k + 2] = z; corner[k + 3] = a }
  }

  /** 平らに寝ているところ */
  private drawFlat(leaf: AirLeaf, cut: Cut, stage: Stage) {
    const { gl, at } = this
    const { bend } = leaf
    if (bend.T <= 0.5) return
    this.useLeaf(leaf, cut, stage, false)
    const s = Math.sin(bend.phi)
    const sure = leaf.cut - SURE
    const from = sure > FADE ? sure - FADE : 0
    const start = from * Math.cos(bend.phi) + Math.min(-bend.yc * s, (bend.H - bend.yc) * s) - 2
    gl.uniform2f(at.uFade, from, from ? sure : 0)
    gl.uniform4f(at.uRim, 0, 0, 0, 0)
    gl.uniform1f(at.uAbove, Math.max(0, leaf.above - SURE / 2))
    this.put(0, start, start, 0, 0)
    // 曲がったところの下へ 1px もぐらせる（つなぎ目に、画素のすきまができないように）
    this.put(1, bend.T + 1, bend.T + 1, 0, 0)
    this.drawStrip(2)
    gl.uniform1f(at.uAbove, 0)
  }

  /** 立ちあがっていくところ（reverse = false）と、かぶさっているところ（reverse = true） */
  private drawBent(leaf: AirLeaf, cut: Cut, stage: Stage, line: (typeof this.line)[number], reverse: boolean) {
    const first = reverse ? cut.peak : 0
    const last = reverse ? cut.count - 1 : cut.peak
    if (last <= first) return
    const { gl, at } = this
    this.useLeaf(leaf, cut, stage, reverse)
    gl.uniform2f(at.uFade, 0, 0)
    // 見えなくなる線（いちばん右へふくらんだところ）を、なめらかに切る
    const { density } = stage
    const c = Math.cos(leaf.bend.phi)
    const s = Math.sin(leaf.bend.phi)
    const side = leaf.mirror ? -1 : 1
    const shiftX = -stage.left * density
    const shiftY = -stage.top * density - this.canvas.height
    gl.uniform4f(at.uRim, c * side, s, (cut.rim + leaf.bend.yc * s) * density + shiftX * c * side + shiftY * s, 1)
    let n = 0
    const outside = 1.2 / density
    if (reverse) { this.put(n, line.s[first], line.x[first] + outside, line.z[first], line.a[first]); n += 1 }
    for (let i = first; i <= last; i += 1) { this.put(n, line.s[i], line.x[i], line.z[i], line.a[i]); n += 1 }
    if (!reverse && cut.peak < cut.count - 1) { this.put(n, line.s[last], line.x[last] + outside, line.z[last], line.a[last]); n += 1 }
    this.drawStrip(n)
  }

  /** 影。1 = 折り目から先（下のページ）、-1 = 折り目の手前（寝ているところ）、0 = その紙の、立ちあがっていくところ */
  private drawShade(leaf: AirLeaf, cut: Cut, line: (typeof this.line)[number], side: 1 | 0 | -1, power: number) {
    const { gl, under, profile } = this
    const { bend } = leaf
    const m = cut.count - 1
    if (m < 1 || leaf.alpha < 1) return
    for (let i = 0; i < PROFILE; i += 1) {
      const place = (i / (PROFILE - 1)) * m
      const j = Math.min(m - 1, Math.floor(place))
      const r = place - j
      profile[i * 3] = line.s[j] + (line.s[j + 1] - line.s[j]) * r
      profile[i * 3 + 1] = line.x[j] + (line.x[j + 1] - line.x[j]) * r
      profile[i * 3 + 2] = line.z[j] + (line.z[j + 1] - line.z[j]) * r
    }
    const fold = Math.max(bend.T, 0)
    const reach = side > 0 ? Math.max(bend.L * 2.2, 260) : side < 0 ? -(bend.W * 2 + bend.L) : line.s[cut.peak] - fold
    if (!reach) return
    gl.useProgram(this.shade)
    gl.bindVertexArray(this.gridShape)
    gl.uniform3fv(under.uProfile, profile)
    gl.uniform4f(under.uAxis, Math.cos(bend.phi), Math.sin(bend.phi), bend.yc, leaf.mirror ? -1 : 1)
    gl.uniform2f(under.uAlong, cut.from, cut.to)
    gl.uniform2f(under.uSpan, fold, fold + reach)
    gl.uniform1f(under.uPower, power)
    gl.uniform1f(under.uOn, side ? 0 : 1)
    // 折り目のすぐ先は、いつもはその紙の下にかくれている。穴のある紙では、そこが見えるので、影をだんだんに始める
    gl.uniform1f(under.uSoft, side > 0 && this.torn ? Math.max(1, (line.x[cut.peak] - fold) * 0.6) : 0)
    gl.drawElements(gl.TRIANGLES, this.gridCount, gl.UNSIGNED_SHORT, 0)
    gl.useProgram(this.leaf)
    gl.bindVertexArray(this.stripShape)
  }

  /** 空中の紙を、番号の小さい順に受けとって描く。tone は紙の色（裏の刷りの透けかたを決める） */
  draw(leaves: readonly AirLeaf[], tone: readonly [number, number, number]) {
    const { gl, stage } = this
    if (!stage || !this.blanks || gl.isContextLost()) return
    const view = [stage.left, stage.top, this.canvas.width / stage.density, this.canvas.height / stage.density] as const
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    this.clear()
    if (!leaves.length) return
    const many = Math.min(leaves.length, this.line.length)
    gl.useProgram(this.shade)
    gl.uniform4f(this.under.uView, ...view)
    gl.uniform2f(this.under.uPage, stage.pageWidth, stage.pageHeight)
    gl.uniform3f(this.under.uEye, stage.spread ? 0 : stage.pageWidth / 2, stage.pageHeight / 2, EYE)
    gl.uniform4f(this.under.uBook, stage.paperLeft, 0, stage.pageWidth, stage.pageHeight)
    gl.useProgram(this.leaf)
    gl.bindVertexArray(this.stripShape)
    const { at } = this
    gl.uniform4f(at.uView, ...view)
    gl.uniform3f(at.uEye, stage.spread ? 0 : stage.pageWidth / 2, stage.pageHeight / 2, EYE)
    gl.uniform2f(at.uPage, stage.pageWidth, stage.pageHeight)
    gl.uniform3f(at.uLight, ...LIGHT)
    gl.uniform3f(at.uTone, ...tone)
    gl.uniform1f(at.uRound, 2.5)
    gl.uniform1i(at.uMain, 0)
    gl.uniform1i(at.uThrough, 1)
    gl.uniform1i(at.uBlank, 2)
    const cuts: Cut[] = []
    for (let i = 0; i < many; i += 1) cuts.push(this.cut(leaves[i], this.line[i], stage))
    const power = 0.56 / (1 + Math.max(0, many - 1) * 0.18)
    // 寝ているほう：右のページは番号の大きい紙が下、左のページは小さい紙が下
    for (let step = 0; step < many * 2; step += 1) {
      const i = step < many ? many - 1 - step : step - many
      if (leaves[i].mirror !== step >= many) continue
      this.drawFlat(leaves[i], cuts[i], stage)
      this.drawShade(leaves[i], cuts[i], this.line[i], 1, power)
      this.drawBent(leaves[i], cuts[i], stage, this.line[i], false)
      this.drawShade(leaves[i], cuts[i], this.line[i], 0, power)
    }
    // かぶさるほう：右からめくった紙は番号の大きいほうが上、左からの紙は小さいほうが上
    for (let step = 0; step < many * 2; step += 1) {
      const i = step < many ? step : many * 2 - 1 - step
      if (leaves[i].mirror !== step >= many) continue
      this.drawShade(leaves[i], cuts[i], this.line[i], -1, power)
      this.drawBent(leaves[i], cuts[i], stage, this.line[i], true)
    }
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
