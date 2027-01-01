import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, FrontSide, Group, Matrix3, Mesh, ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three'
import type { Material, MeshStandardMaterial, Side, Texture } from 'three'
import { H } from './art'
import { CORNER, printed } from './open-art'
import type { OpenArt, PageArt } from './open-art'
import { createBody, MOST_LEAVES } from './open-body'
import type { Body, Build, Grid } from './open-body'
import { BOX, COLUMNS, ROWS } from './open-shape'

// ひらいていく本：板の内側・左右のページ・角の金具・めくれる紙（形は open-body.ts、貼る絵は open-art.ts）。
// 絵のとおりの姿のときに、点が絵のどこに重なるかを、そのまま貼る場所にしてあるので、settle＝1 では、ひらいた本の絵と 1 点もちがわない。
// 明るさは「いまの光 ÷ 絵のときの光」。絵に描かれたかげは、そのまま生きて、動いているあいだの光とかげだけが、上に重なる。

export type SpreadPose = {
  /** 表紙の角度：0＝とじている … 180＝左へひらいて寝ている（はね返りでは、180 より少し小さくなる） */
  cover: number
  /** 左の束が、どれだけ来たか：0＝まだない … 1＝絵のとおり。左のページは、いつも表紙の上にのって、いっしょに動く */
  left: number
  /** 空中の紙：1 枚ずつ、0＝右に寝ている … 1＝左に寝ている */
  leaves: number[]
  /** はじめの 1 枚の小口が、離れていく表紙の風で、ふわりと浮いているぶん（0〜1。なければ 0） */
  wake?: number
  /** 0＝ふつうの立体 … 1＝ひらいた本の絵のながめ */
  settle: number
  /** ページのあいだからあふれる光（0〜1） */
  light: number
  /** 目の遠さ（いつもの何倍か。なければ 1）。遠いほど、立った板や紙が大きく張り出さず、束の厚みがよく見える。settle＝1 では 1 */
  lens?: number
}

/** 絵の四すみ：絵のまん中から、縦と横にこれだけ離れたところの外（絵の大きさを 1 とした割合） */
const OUTER = [0.5 - CORNER.wide / BOX.width, 0.5 - CORNER.tall / BOX.height] as const
const vec2 = (x: number, y: number) => `vec2(${x.toFixed(6)}, ${y.toFixed(6)})`
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
/** 紙ごとの、しなり方のちがい：外側がどれだけ遅れるか・天と地のどちらが先に行くか */
const BENDS = (i: number) => ({ lag: 0.64 + 0.1 * Math.sin(i * 2.3 + 2.2), twist: 0.07 * Math.sin(i * 1.7 + 0.4) })
/** ページの長さ（おおよそ）と、紙がはね返す光の割合 */
const REACH = 690
const PAPER = 0.86
/** 紙の角が寝にくるあいだ、金具が手前へ来る長さ（まだ浮いている紙の角より、手前になる） */
const RAISE = 420
/** 絵のこまかさを、ブラウザが縮めて見せる絵とそろえる */
const SHARP = '-0.5'

// 絵の四すみの中の場所：まん中の側が 0・外のはしが 1
const OUTWARD = /* glsl */ `
const vec2 OUTER = ${vec2(...OUTER)};
vec2 outward(vec2 at) { return (abs(at - 0.5) - OUTER) / (0.5 - OUTER); }`
// 光の来る向き（index.ts の key と同じ）
const SUN = 'const vec3 SUN = vec3(-0.334, 0.485, 0.808);'
// place：絵の中の場所 × 目からの遠さ・目からの遠さ／still：絵のとおりの姿のときの、面の向き
const VERTEX = /* glsl */ `
uniform mat3 uTurn;
attribute vec3 place;
attribute vec3 still;
varying vec3 vPlace;
varying vec3 vStill;
varying vec3 vFacing;
${SUN}`
const FRAGMENT = /* glsl */ `
varying vec3 vPlace;
varying vec3 vStill;
varying vec3 vFacing;
${SUN}
/** 面に当たる光。open：日なた（1）か、かげ（0）か・walled：向かいのページに囲まれて、空の見えない割合 */
float lightOn(vec3 facing, float open, float walled) {
  float sun = 0.72 * max(0.0, dot(normalize(facing), SUN));
  return (0.42 + 0.28 * sun) * (1.0 - walled) + 0.72 * sun * open;
}
/** いまの光 ÷ 絵のときの光を、画面の数字の割合に直したもの。絵より明るくなるところは、白くとばないように、ゆるくおさえる */
vec3 against(vec3 now, vec3 still) {
  vec3 k = now / lightOn(still, 1.0, 0.0);
  return pow(mix(k, 1.15 - 0.15 * exp((1.0 - k) / 0.15), step(1.0, k)), vec3(0.4545));
}`

/**
 * ひらいた本の絵を貼る面。BOARD は、板の内側：ページが来るまでは、見返しの絵（uv の場所）を貼る。METAL は、その上に重ねる角の金具（METAL 番めの点からは、ページの上）。
 * SHEET は、めくれる紙：表に右のページ・裏に左のページの絵を貼り、うしろからの光が、うすく透ける
 */
const PAINTED = {
  vertex: /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
${VERTEX}
uniform float uNear;
uniform vec4 uNook;
uniform vec2 uFold;
varying float vWalled;
#ifdef SHEET
attribute vec3 placeBack;
attribute vec3 stillBack;
attribute float slot;
uniform vec2 uLast;
uniform float uAloft[${MOST_LEAVES}];
varying vec3 vPlaceBack;
varying vec3 vStillBack;
varying float vLast;
varying float vAloft;
#endif
#ifdef BOARD
varying vec2 vBare;
#endif
#ifdef METAL
uniform float uHeld;
uniform float uPull;
varying float vBoard;
varying float vFront;
${OUTWARD}
#endif
void main() {
  #ifdef BOARD
  vBare = uv;
  #endif
  #ifdef METAL
  vBoard = gl_VertexID < METAL ? 1.0 : 0.0;
  #endif
  vPlace = place;
  vStill = still;
  #ifdef SHEET
  vPlaceBack = placeBack;
  vStillBack = stillBack;
  vLast = abs(slot - uLast.x) < 0.5 ? 1.0 : 0.0;
  vAloft = uAloft[int(slot + 0.5)];
  #endif
  vec3 transformedNormal = uTurn * normal;
  vFacing = transformedNormal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 sight = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * sight;
  // 角の金具は、厚みのぶん手前に、ページののどと同じ高さの板は、少し奥にあることにする。刷られた紙は、左へたおれたら、ほかの紙より手前
  float thick = uNear * length(modelMatrix[0].xyz);
  #if defined(SHEET)
  thick *= 1.0 + vLast * uLast.y;
  #elif defined(METAL)
  thick *= gl_VertexID < METAL ? 0.0 : uHeld;
  #endif
  vec4 near = projectionMatrix * (sight + vec4(0.0, 0.0, thick, 0.0));
  #ifdef METAL
  // 紙が寝にくるあいだは、金具のほうが、先から順に手前へ来る。紙の角は、金具のふちのとおりに、下へもぐりこむ
  vec2 tip = outward(place.xy / place.z);
  vFront = clamp(3.0 * uPull - 2.0 + tip.x + tip.y, 0.0, 1.0);
  vec4 raised = projectionMatrix * (sight + vec4(0.0, 0.0, ${RAISE}.0 * length(modelMatrix[0].xyz), 0.0));
  near = mix(near / near.w, raised / raised.w, vFront);
  #endif
  gl_Position.z = near.z / near.w * gl_Position.w;
  // かげの線のこまかいしま模様（自分で自分に落とすかげ）が出ないように、調べる点を、いつも光の来るほうへ寄せる
  if (dot(transformedNormal, SUN) < 0.0) transformedNormal = -transformedNormal;
  worldPosition.xyz += transformedNormal * max(0.0, thick);
  #include <shadowmap_vertex>
  // 向かいのページ（のどの線から、はしの線まで）が、この点の空をどれだけふさぐか
  vec2 along = vec2(normal.z, -normal.x);
  vec2 gutter = uNook.xy - position.xz;
  vec2 brim = uNook.zw - position.xz;
  vWalled = uFold.x * min(1.0, 0.5 * abs(dot(gutter / max(1.0, length(gutter)) - brim / max(1.0, length(brim)), along)));
  #ifdef BOARD
  // 束より外に出ている、天と地のふちには、横からも光が来る
  if (min(position.y, ${H}.0 - position.y) < 16.0) vWalled *= 0.5;
  #endif
}`,
  fragment: /* glsl */ `
uniform sampler2D map;
uniform sampler2D over;
uniform float uOver;
uniform vec2 uSoft;
uniform float uShade;
uniform vec2 uFold;
uniform float uGlow;
uniform float uThere;
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${FRAGMENT}
varying float vWalled;
/** 日なた（1）か、かげ（0）か。かげのふちは、落としているものが遠いほど、やわらかくぼける（uSoft：ぼけのひろがりと、その上限） */
float sunny() {
  float lit = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  vec3 spot = vDirectionalShadowCoord[0].xyz + vec3(0.0, 0.0, directionalLightShadows[0].shadowBias);
  vec2 found = vec2(0.0);
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 2.39996;
    float gap = spot.z - unpackRGBAToDepth(texture2D(directionalShadowMap[0], spot.xy + uSoft.y * sqrt((float(i) + 0.2) / 9.0) * vec2(cos(a), sin(a))));
    if (gap > 0.0) found += vec2(gap, 1.0);
  }
  if (found.y > 0.0) {
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float wide = clamp(found.x / found.y * uSoft.x, 1.5 / directionalLightShadows[0].shadowMapSize.x, uSoft.y);
    lit = 0.0;
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 2.39996 + turn;
      lit += texture2DCompare(directionalShadowMap[0], spot.xy + wide * sqrt((float(i) + 0.5) / 16.0) * vec2(cos(a), sin(a)), spot.z) / 16.0;
    }
  }
  #endif
  return lit;
}
#ifdef SHEET
varying vec3 vPlaceBack;
varying vec3 vStillBack;
varying float vLast;
varying float vAloft;
#endif
#ifdef BOARD
varying vec2 vBare;
#endif
#ifdef METAL
uniform float uHeld;
varying float vBoard;
varying float vFront;
${OUTWARD}
/** 左の板の金具の、ページの束にかくれているところか（天の角では、束の下のかどから上のかどへ、ななめの線がある） */
bool buried(vec2 at, vec2 tip) { return at.y > 0.5 ? tip.x < 0.7 && tip.y < 0.655 && 0.915 * tip.x + tip.y < 1.145 : tip.x < 0.785 && tip.y < 0.7; }
/** 角の金具：絵の四すみだけを寄せた絵から読む */
vec4 cornerAt(sampler2D art, vec2 at) {
  return any(lessThan(abs(at - 0.5), OUTER)) ? vec4(0.0) : texture2D(art, (at - step(0.5, at) * ${vec2(2 * OUTER[0], 2 * OUTER[1])}) * ${vec2(BOX.width / CORNER.wide / 2, BOX.height / CORNER.tall / 2)}, ${SHARP});
}
#endif
void main() {
  vec3 place = vPlace;
  vec3 still = vStill;
  vec3 facing = vFacing;
  float over1 = uOver;
  float walled = vWalled;
  float open = mix(1.0, sunny(), uShade);
  #ifdef SHEET
  if (!gl_FrontFacing) {
    place = vPlaceBack;
    still = vStillBack;
    facing = -facing;
    over1 = max(over1, vLast);
    walled = 0.0;
  }
  #endif
  // 向かいのページからの照り返しは、紙の色をしている。ページから光があふれているあいだは、金色の光も
  vec3 more = (vec3(1.02, 0.98, 0.9) * uFold.y + vec3(1.15, 0.86, 0.5) * uGlow) * walled;
  #ifdef SHEET
  more += vec3(0.30, 0.26, 0.20) * vAloft * (lightOn(-facing, open, 0.0) - 0.42 + uGlow);
  #endif
  vec2 at = place.xy / place.z;
  #if defined(METAL)
  // ページの角には、外のほうからかぶさる。手前へ来ているあいだ、板の金具は、ページの束の外に見えているところだけ
  vec2 tip = outward(at);
  float shown = smoothstep(0.0, 0.16, 0.5 * (tip.x + tip.y) - 1.0 + 1.16 * uHeld);
  if (vBoard > 0.5) shown = vFront > 0.0 && buried(at, tip) ? 0.0 : 1.0;
  vec4 art = mix(cornerAt(map, at), cornerAt(over, at), over1) * shown;
  // 紙より手前に来ているところには、紙のかげは落ちない
  open = max(open, vFront);
  #elif defined(BOARD)
  vec4 art = mix(texture2D(map, vBare, ${SHARP}), texture2D(over, at, ${SHARP}), vBare.x < 0.0 ? 1.0 : over1);      // 背の革（uv がマイナス）は、いつも絵のまま
  #else
  vec4 art = mix(texture2D(map, at, ${SHARP}), texture2D(over, at, ${SHARP}), over1);
  #endif
  art *= uThere;
  if (art.a < 0.004) discard;
  gl_FragColor = vec4(art.rgb * against(lightOn(facing, open, walled) + more, still), art.a);
  // のどの奥からあふれる光
  vec3 flood = uGlow * walled * vec3(1.0, 0.84, 0.52) * (0.25 + 0.95 * exp(-9.0 * abs(at.x - 0.496)));
  gl_FragColor.rgb = gl_FragColor.a - (gl_FragColor.a - min(gl_FragColor.rgb, gl_FragColor.a)) * (1.0 - min(flood, 1.0));
}`,
}

/** ページの束の横：とじた本と同じ紙の線から、絵に描かれた小口へ、少しずつ変わる */
function drawnEdges<T extends MeshStandardMaterial>(material: T, open: { value: Texture }, turn: { value: Matrix3 }, drawn: { value: number }): T {
  const before = material.onBeforeCompile
  const name = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { uOpen: open, uTurn: turn, uDrawn: drawn })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place;\nvStill = still;\nvFacing = uTurn * normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uOpen;\nuniform float uDrawn;${FRAGMENT}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      if (uDrawn > 0.0) {
        vec3 art = texture2D(uOpen, vPlace.xy / vPlace.z, ${SHARP}).rgb * against(vec3(lightOn(vFacing, 1.0, 0.0)), vStill);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, art, uDrawn);
      }`)
  }
  material.customProgramCacheKey = () => `${name}-drawn`
  return material
}

/** 格子を面でつなぐ。some：使う点（四すみのどれかが当たる升だけをつなぐ） */
function weave(grids: Grid[], some?: (n: number) => boolean): number[] {
  const index: number[] = []
  for (const { start, wide, tall, flip } of grids) for (let r = 0; r < tall; r += 1) for (let c = 0; c < wide; c += 1) {
    const a = start + r * (wide + 1) + c
    const d = a + wide + 1
    if (some && ![a, a + 1, d, d + 1].some(some)) continue
    if (flip) index.push(a, d, a + 1, a + 1, d, d + 1)
    else index.push(a, a + 1, d, a + 1, d + 1, d)
  }
  return index
}

export type Spread = {
  group: Group
  hinge: Body['hinge']
  /** 貼る絵（はじめの 1 枚のまえに、GPU へ送っておく） */
  maps: Texture[]
  /** ページに刷る絵をかえる（index.ts の print）。戻り値は、GPU へ送る絵 */
  print: (picture: CanvasImageSource | null, where: 'last' | 'all') => Texture[]
  /** この姿勢の形にする。turn：表紙の角度（傷んだ本では、浮いているぶんも入れて）・there：板の内側の絵の濃さ・facing：本ぜんたいの向き・soft：かげのぼけ（ひろがりと、その上限。かげの絵を 1 とした割合） */
  pose: (pose: SpreadPose, turn: number, there: number, facing: Matrix3, soft: readonly [number, number]) => void
}

export function createSpread(art: OpenArt, build: Build, edges: MeshStandardMaterial, keep: <T extends { dispose: () => void }>(item: T) => T): Spread {
  const body = createBody(build)
  for (const texture of [art.whole, art.corners, art.bare]) keep(texture)
  const group = new Group()
  const around = new Sphere(new Vector3(), 2000)
  const moving = (from: Float32Array) => { const attribute = new BufferAttribute(from, 3); attribute.setUsage(DynamicDrawUsage); return attribute }
  const position = moving(body.position)
  const normal = moving(body.normal)
  const place = new BufferAttribute(body.place, 3)
  const still = new BufferAttribute(body.still, 3)
  const edge = new BufferAttribute(body.edge, 2)
  edge.setUsage(DynamicDrawUsage)

  const lights = UniformsUtils.clone(UniformsLib.lights)
  const shared = { uTurn: { value: new Matrix3() }, uShade: { value: 1 }, uSoft: { value: new Vector2() }, uGlow: { value: 0 }, uHeld: { value: 1 } }
  // 左右それぞれの、向かいのページ：その両はしの線（x・z）と、囲みと照り返しの強さ
  const facings = [0, 1].map(() => ({ uNook: { value: new Vector4() }, uFold: { value: new Vector2() } }))
  const [right, left] = facings
  const whole = { value: art.whole }
  // ページに刷られた絵（なければ、白い紙のまま）
  const print = { whole: { value: art.whole }, corners: { value: art.corners } }
  let ink: PageArt | null = null
  const wipe = () => { ink?.whole.dispose(); ink?.corners.dispose(); ink = null }
  keep({ dispose: () => { wipe(); art.blank.width = 0 } })
  const painted = (map: Texture, side: typeof right, { near = 0, over = print.whole, ...look }: Partial<{ near: number; over: typeof whole; transparent: boolean; side: Side; defines: Record<string, string> }> = {}) => keep(new ShaderMaterial({
    lights: true, vertexShader: PAINTED.vertex, fragmentShader: PAINTED.fragment, premultipliedAlpha: true, toneMapped: false, side: FrontSide, ...look,
    uniforms: { ...lights, ...shared, ...side, map: { value: map }, over, uOver: { value: 0 }, uThere: { value: 1 }, uNear: { value: near }, uPull: { value: 0 } },
  }))
  const add = (attributes: Record<string, BufferAttribute>, index: number[], material: Material, cast: boolean, order = 0) => {
    const geometry = keep(new BufferGeometry())
    for (const name in attributes) geometry.setAttribute(name, attributes[name])
    geometry.setIndex(index)
    geometry.boundingSphere = around
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.renderOrder = order
    group.add(mesh)
    return mesh
  }
  const points = { position, normal, place, still, uv: edge }
  const [rightBoard, leftBoard] = facings.map((side) => painted(art.bare, side, { over: whole, near: -Math.min(2, build.board * 0.25), transparent: true, defines: { BOARD: '' } }))
  const [rightPage, leftPage] = facings.map((side) => painted(art.whole, side, { near: Math.min(1, build.board * 0.12) }))
  const drawn = { value: 0 }
  const sides = drawnEdges(edges, whole, shared.uTurn, drawn)
  add(points, weave([body.tail, body.plates[0]]), rightBoard, false, 1)
  add(points, weave([body.plates[1]]), leftBoard, false, 1)
  // いちばん上のページも、かげを落とす（その上の紙が持ち上がるたびに、束のわきのかげが変わらないように）
  rightPage.shadowSide = DoubleSide
  add(points, weave([body.sides[0].top]), rightPage, true)
  add(points, weave(body.sides[0].walls), sides, true)
  // 左の束は、1 枚めの紙が来てから
  const arrived = [add(points, weave([body.sides[1].top]), leftPage, true), add(points, weave(body.sides[1].walls), sides, true)]
  // 角の金具は、板と、その上のページの束の角に、絵のとおりに巻きつける
  const corner = (n: number) => [0, 1].every((a) => Math.abs(body.place[n * 3 + a] / body.place[n * 3 + 2] - 0.5) > OUTER[a])
  const metals = body.sides.map(({ top, walls }, i) => {
    const plate = weave([body.plates[i]], corner)
    const material = painted(art.corners, facings[i], { over: print.corners, transparent: true, near: 14, defines: { METAL: String(body.sides[0].top.start) } })
    return { mesh: add(points, [...plate, ...weave([top, ...walls], corner)], material, false, 2), material, plate: plate.length }
  })

  // めくれる紙
  const row = (COLUMNS + 1) * (ROWS + 1)
  const repeat = (from: Float32Array, { start }: Grid) => {
    const all = new Float32Array(MOST_LEAVES * row * 3)
    for (let i = 0; i < MOST_LEAVES; i += 1) all.set(from.subarray(start * 3, (start + row) * 3), i * row * 3)
    return new BufferAttribute(all, 3)
  }
  const [rightTop, leftTop] = body.sides.map(({ top }) => top)
  const flown = { position: moving(body.leaf.position), normal: moving(body.leaf.normal) }
  const sheet = painted(art.whole, right, { near: 2, side: DoubleSide, defines: { SHEET: '' } })
  /** 紙ごとに、宙にある（うしろからの光が透ける）割合 */
  const aloft = new Float32Array(MOST_LEAVES)
  /** 刷られた紙の番号（なければ -1）と、左へたおれた割合 */
  const inked = new Vector2(-1, 0)
  Object.assign(sheet.uniforms, { uAloft: { value: aloft }, uLast: { value: inked } })
  const sheets = add({
    ...flown, place: repeat(body.place, rightTop), still: repeat(body.still, rightTop), placeBack: repeat(body.place, leftTop), stillBack: repeat(body.still, leftTop),
    slot: new BufferAttribute(Float32Array.from({ length: MOST_LEAVES * row }, (_, n) => Math.floor(n / row)), 1),
  }, weave(Array.from({ length: MOST_LEAVES }, (_, i) => ({ start: i * row, wide: COLUMNS, tall: ROWS, flip: false }))), sheet, true)

  /** 左右のページは、たがいの空をふさぎ、たがいに照り返す。とじるほど、あいだは暗くなる */
  const enclose = (turn: number) => {
    const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
    const gutter = (rightTop.start + (ROWS / 2) * (COLUMNS + 1)) * 3
    const [x, z] = [body.position[gutter], body.position[gutter + 2]]
    right.uNook.value.set(x, z, x + REACH * cos, z + REACH * sin)
    left.uNook.value.set(x, z, x + REACH, z)
    const shut = 1 - Math.sin((turn * Math.PI) / 360)
    const air = 0.42 * (1 - shut)
    // 右のページに落ちる表紙のかげは、表紙の先から、光の向きへのびる
    const [onRight, onLeft] = [0.58 * (1 - Math.min(1, Math.max(0, cos + 0.413 * sin))), 0.72 * Math.max(0, -0.334 * sin - 0.808 * cos)]
    const back = PAPER * shut
    const there = smooth(0, 30, 180 - turn)
    right.uFold.value.set(there, (PAPER * (air + onLeft + back * (air + onRight))) / (1 - back * back))
    left.uFold.value.set(there, (PAPER * (air + onRight + back * (air + onLeft))) / (1 - back * back))
  }

  let parted = 1
  let on: 'last' | 'all' | null = null
  return {
    group,
    hinge: body.hinge,
    maps: [art.whole, art.corners, art.bare],
    print: (picture, where) => {
      wipe()
      ink = picture && printed(picture, art.blank)
      print.whole.value = (ink ?? art).whole
      print.corners.value = (ink ?? art).corners
      on = picture && where
      return ink ? [ink.whole, ink.corners] : []
    },
    pose: ({ left: part, leaves, wake, settle, light }, turn, there, facing, soft) => {
      body.pose(turn, part, settle)
      position.needsUpdate = true
      normal.needsUpdate = true
      if (part !== parted) {
        body.lines()
        edge.needsUpdate = true
        parted = part
      }
      for (const mesh of arrived) mesh.visible = part > 0
      metals[1].mesh.geometry.setDrawRange(0, part > 0 ? Infinity : metals[1].plate)
      for (const board of [rightBoard, leftBoard]) board.uniforms.uThere.value = there
      for (const { material } of metals) material.uniforms.uThere.value = smooth(6, 40, turn)
      // 角の金具は板のもの。ページの角にかぶさるのは、絵のながめになるとき
      const held = smooth(0.4, 0.92, settle)
      shared.uHeld.value = held
      // さいごの 1 枚が持ち上がると、その下の右のページに、寝おわると、左のページに、刷られた絵が出ている
      const last = leaves.length ? leaves[leaves.length - 1] : 1
      rightPage.uniforms.uOver.value = on === 'all' || (on === 'last' && last > 0) ? 1 : 0
      leftPage.uniforms.uOver.value = on === 'all' || (on === 'last' && last >= 1) ? 1 : 0
      metals[0].material.uniforms.uOver.value = on === 'all' ? 1 : on === 'last' ? smooth(0, 0.15, last) : 0
      metals[1].material.uniforms.uOver.value = on === 'all' ? 1 : on === 'last' ? smooth(0.85, 1, last) : 0
      const flying = body.fly(leaves, BENDS, wake)
      // 左へ寝にきた紙の角が、金具の下へもぐりこむあいだ。金具がページの角にかぶさりはじめてから（右の金具は、紙が持ち上がるときには、まだかぶさっていない）
      let landing = 0
      flying.forEach((i, slot) => {
        const flight = leaves[i]
        aloft[slot] = smooth(0, 0.25, flight) * smooth(0, 0.25, 1 - flight)
        landing = Math.max(landing, smooth(0.68, 0.92, flight) * smooth(0.001, 0.006, 1 - flight))
      })
      metals[1].material.uniforms.uPull.value = landing * smooth(0.36, 0.5, held)
      sheets.visible = flying.length > 0
      if (flying.length) {
        sheet.uniforms.uOver.value = on === 'all' ? 1 : 0
        inked.set(on === 'last' ? flying.indexOf(leaves.length - 1) : -1, smooth(0.3, 0.5, last))
        sheets.geometry.setDrawRange(0, flying.length * COLUMNS * ROWS * 6)
        flown.position.needsUpdate = true
        flown.normal.needsUpdate = true
      }
      shared.uTurn.value.copy(facing)
      shared.uSoft.value.fromArray(soft)
      shared.uGlow.value = light
      // 絵には、絵のかげが描いてあるので、動くものがなくなるにつれて、光のかげは消していく
      shared.uShade.value = leaves.reduce((most, flight) => Math.max(most, smooth(0, 0.12, flight) * smooth(0, 0.12, 1 - flight)), smooth(0, 12, 180 - turn))
      enclose(turn)
      leftBoard.uniforms.uOver.value = smooth(0, 0.3, part)
      rightBoard.uniforms.uOver.value = smooth(0.25, 0.75, settle)
      drawn.value = smooth(0.15, 0.95, settle)
    },
  }
}
