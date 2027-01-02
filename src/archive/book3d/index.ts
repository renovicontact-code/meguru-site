import {
  AmbientLight, BackSide, BoxGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping,
  Matrix3, Matrix4, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderChunk, ShaderMaterial, Sphere, SphereGeometry, SRGBColorSpace, Color, Euler, Vector2, Vector3, WebGLRenderer,
} from 'three'
import type { BufferGeometry, Material, Object3D, Texture } from 'three'
import { reachDust } from '../bookDust'
import type { BookDust, CoverTouch } from '../bookDust'
import { bookBuild, FULL_THICKNESS } from '../bookHeft'
import { H, HINGE, W, loadRelief, loadSkin, paint } from './art'
import type { Field, Relief, Rest, Skin, Source } from './art'
import { solidContext } from './gpu'
import { ridgeArt, ridgeRelief, ridgeSkin } from './ridge'
import { litGap, litLeaves, seepRays } from './seep'
import { blockShape, boardShape, looseSheet, outline, PAGE_SWELL, ribbonShape, spineShape, stackSheets, threadShape } from './shape'
import type { Bend } from './shape'
import { createDust } from './dust'
import type { DustPart } from './dust'
import { openArt } from './open-art'
import type { OpenArt } from './open-art'
import { CLOSED_X, COVER, paintedView } from './open-shape'
import { bandCloth, colophonPage, endpaper, loose, pageEdges, softShadow, tornSheet } from './paper'
import type { Colophon, InkBand } from './paper'
import { createSpread } from './spread'
import type { Spread, SpreadPose } from './spread'

// 立体の学びの書（WebGL）。金具・紋章・羽根・鱗は本当に盛り上がり、金具はまわりの明かりを映す。丸い背・ページの束・花布・しおりも形で作る。
// 手に取る・回す・ひらくの動きと、ボタンや奥付の画面は BookTurntable.tsx が受けもち、ここは「この姿勢で描く」だけを受けもつ。
// 本の厚みは、獲得したページの数で変わる（寸法は ../bookHeft.ts。薄い冊子から、厚い本まで）。
// ひらく演出（2 枚の絵の本）へ渡すときは、flat を 0→1 にすると、厚みが消えて元の表紙の絵にぴったり重なる。
// ひらいた本の絵（spread。あとから addSpread でもよい）をわたした本は、立体のままひらく：表紙が厚みのまま起きて、左へたおれ、紙がめくれて、さいごは、ひらいた本の絵とぴったり重なる（spread.ts）。
// このファイルは three.js ごと別のファイル（dist/meguru/book3d-*.js）にして、学びの書の画面と、物語のはじめとおわり（src/lib/opening-book3d.ts）でだけ読みこむ（vite.config.ts の separateFiles）。

export type { SpreadPose } from './spread'
export type SolidPose = { turn: number; tilt: number; open: number; x: number; y: number; scale: number; flat: number; /** 1＝光でできた本・0＝いつもの本。光は下から上へぬけていく */ glow?: number } & SolidExtra
/** 降りてくる・光がもれる・ひらいていく本だけが使う姿勢。わたさなければ、手に取って回すだけの、とじた本 */
export type SolidExtra = {
  /** 床からの高さ（表紙の絵の px）。本の影は、床に残る */
  rise?: number
  /** 画面の中での、横のかたむき（度・時計回りが正） */
  lean?: number
  /** しおりの振れ（度） */
  ribbon?: number
  /** 表紙が浮く角度（度） */
  ajar?: number
  /** ページのあいだからもれる光（0〜1。lit の本だけ）と、そのゆらぎの時計（秒） */
  seep?: number
  seepAt?: number
  /** ひらいていく本の姿（spread の絵をわたした本だけ）。なければ、とじた本 */
  spread?: SpreadPose
}
export type OpenPictures = { open: Source; inside: Source }
export type SolidFrame = { width: number; height: number; x: number; y: number; roomWidth: number; roomHeight: number }
export type SolidBookOptions = {
  canvas: HTMLCanvasElement
  cover: Source
  back: Source
  spine: Source
  frontRelief: Source
  backRelief: Source
  spineRelief: Source
  /** 傷み：0＝きれい・1＝生命力 50％以下・2＝25％以下 */
  wear: 0 | 1 | 2
  /** 傷の凹凸（表紙・裏表紙・背）。きれいな本では使わない */
  scars?: [string, string, string]
  /** 形を細かくする（大きく見える画面） */
  fine: boolean
  /** 本の厚み（表紙の幅を 1 とした長さ。../bookHeft.ts の bookThickness）。なければ、いつもの本の厚み */
  thickness?: number
  /** ページの束の紙の数。小口の線が、この数だけ見える。なければ、いつもの本の紙の筋（0 なら、まだ紙のない本） */
  sheets?: number
  /** 資産ごとの色と、割合（または枚数）。表紙側から順に並ぶ */
  inks: InkBand[]
  /** 奥付。null なら作らない（うしろを見せない本） */
  colophon: Colophon | null
  /** 表紙に積もったほこりの量（0〜1。../bookDust.ts の dustAmount）。0 なら、きれいな本 */
  dust?: number
  onLost: () => void
  /** 画面の 1px を、いちばん細かくて何倍で描くか（なければ 2） */
  maxRatio?: number
  /** 描く絵の広さの上限（実際の点の数）。大きな画面では、これに収まるまで細かさを下げる */
  maxPixels?: number
  /** ページのあいだから光がもれる本にする（SolidPose の seep） */
  lit?: boolean
  /** ひらいた本の絵と、見返しの刷られた左ページの絵。わたすと、立体のままひらける本になる（SolidPose の spread） */
  spread?: OpenPictures
  /** 用意の区切りごとに呼ぶ。返した約束を待ってから続け、断られたら、作りかけを片づけてやめる。なければ、続けて一気に用意する */
  rest?: Rest
}
export type SolidBook = {
  /** 本の置き場所と、画面の大きさ。画面の大きさがそのままなら、置き場所だけが、次に描くときから変わる */
  resize: (frame: SolidFrame) => void
  draw: (pose: SolidPose) => void
  /** spread の絵をわたさずに作った本を、あとから、立体のままひらける本にする（はじめにあらわれるのを、遅らせないように）。1 コマに少しずつ進むように、区切りごとに rest を待つ */
  addSpread: (pictures: OpenPictures, rest: Rest) => Promise<void>
  /** いちばん後ろのページ（奥付）の、画面の中の場所（canvas の左上から） */
  page: () => { x: number; y: number; width: number; height: number }
  /** 本の厚み（表紙の幅を 1 とした長さ） */
  deep: number
  /** 描くのが重い端末で、細かさを下げる */
  ease: () => void
  /**
   * ひらいた本のページに刷る絵（spread の絵をわたした本だけ）。picture：見開きぜんたいの絵（ひらいた本の絵に、刷るものを重ねた 1492×1138）。null なら、白い紙にもどす。
   * where：last＝さいごの 1 枚（SpreadPose の leaves のいちばん後ろ）の裏と、その下・all＝はじめから左右のページに（とじるとき）。
   * 絵を 1 枚作って GPU へ送るので、動いているあいだには呼ばない
   */
  print: (picture: CanvasImageSource | null, where: 'last' | 'all') => void
  /** 表紙のほこりを、指でぬぐう（場所は canvas の左上からの px。積もっていない本では null） */
  dust: BookDust | null
  dispose: () => void
  /** 区切りながら片づける（動いている絵を止めないように） */
  release: (rest: Rest) => Promise<void>
}

const INNER = 10           // 小口で、ページの束が表紙の絵の右はしから引っこんでいるぶん（深く引っこめると、置いた向きで表紙側の色が隠れて、4 色の割合が読めなくなる）
const USUAL_SHEETS = 128   // 紙の数をわたされないときの、いつもの本の紙の筋
const RIBBON_FROM = 10     // しおりは、紙がこの枚数になってから付く（数枚の冊子には、はさむところがない）
const SHADE = 720          // 影の絵に入る広さの半分（画面の px）
const LIFT = [0, 1.3, 3.3]  // 傷んだ本の表紙が、ふくらんだページに押されて浮く角度
const RAD = Math.PI / 180
// 用意のしあげに描いてみる、ひらきかけの姿（ひらいていく本の部品が、ぜんぶ出る）
const HALF_OPEN: SpreadPose = { cover: 60, left: 0.5, leaves: [0.5], settle: 0.5, light: 1 }
// 表紙の革の色を、元の絵とそろえるための数（13 冊を正面から描いて、絵とくらべて測った）：
// 正面の革に当たる明かり（赤・緑・青）で 1 を割ったもの・つやで白く浮く明るさ
const BALANCE: Record<'clean' | 'worn', [number, number, number]> = { clean: [0.677, 0.733, 0.833], worn: [0.79, 0.866, 0.995] }
const VEIL = { clean: 0.047, worn: 0.033 }
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

/** 金具に映りこむ、まわりの明かり：夜の藍の部屋に、大きな窓あかりと、細いあかり */
function surroundings(renderer: WebGLRenderer, worn: boolean): Texture {
  const scene = new Scene()
  const made: { dispose: () => void }[] = []
  const add = (geometry: BufferGeometry, material: Material, place: [number, number, number], look = true) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(...place)
    if (look) mesh.lookAt(0, 0, 0)
    scene.add(mesh)
    made.push(geometry, material)
  }
  add(new SphereGeometry(20, 32, 20), new ShaderMaterial({
    side: BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); float up = d.y * 0.5 + 0.5; float front = d.z * 0.5 + 0.5; vec3 c = mix(vec3(0.14, 0.12, 0.12), vec3(0.62, 0.62, 0.66), smoothstep(0.1, 1.0, up)); c += vec3(0.86, 0.79, 0.66) * front * front; gl_FragColor = vec4(c, 1.0); }',
  }), [0, 0, 0], false)
  const lamp = (r: number, g: number, b: number) => new MeshBasicMaterial({ color: new Color(r, g, b), side: DoubleSide })
  add(new PlaneGeometry(8, 6), lamp(7, 6.4, 5.4), [-6, 10, 9])          // 左上の、大きな窓あかり
  add(new PlaneGeometry(7, 13), lamp(4.2, 3.9, 3.3), [-13, -4, 2.8])     // 左の壁あかり（手に取った向きの、表紙の金具に映る）
  add(new PlaneGeometry(7, 13), lamp(4.2, 3.9, 3.3), [13, -4, 2.8])       // 右の壁あかり（裏表紙の金具に映る）
  add(new PlaneGeometry(1.1, 12), lamp(9, 8.2, 6.8), [-7.5, 2, 11])      // 正面の左右の、細いあかり（回すと、金具の上を光の筋が走る）
  add(new PlaneGeometry(1.1, 12), lamp(9, 8.2, 6.8), [6, 2, 12])
  // 下からの照り返し。古びた本では青く、きれいな本では、床に落ちた窓あかりの暖かい色（青いと、上から見たとき、金が緑がかる）
  add(new PlaneGeometry(10, 1.4), worn ? lamp(2.6, 2.9, 3.6) : lamp(3.5, 2.8, 1.8), [2, -9, 7])
  add(new BoxGeometry(0.6, 0.6, 0.6), lamp(40, 36, 28), [3, 7.5, 10])    // 小さな、強い光（きらめき）
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0.03)
  generator.dispose()
  for (const item of made) item.dispose()
  return target.texture
}

// きれいな本の金具は、どの向きでも、手に取った向きと同じように明かりを映す。面が、明かりのよく映る向きをこえて回ったら、
// こえたぶんの 4 分の 3 だけ、まわりの明かりもついて回る（ついて回らないと、上から見たときに床の暗がりを映して、金が茶色に沈む）
const FACING = new Vector3(0, 0, 1)
const [mirrored, wished, following, twist] = [new Vector3(), new Vector3(), new Quaternion(), new Euler()]
const eased = (angle: number, low: number, high: number, slide = 0.25) => { const kept = Math.min(high, Math.max(low, angle)); return kept + (angle - kept) * slide }
/** 正面から見た目が、横へ across 度・前後へ tilt 度かたむいた面ではね返って、向かう先 */
const bounce = (into: Vector3, across: number, tilt: number) => {
  const [a, t] = [across * RAD, tilt * RAD]
  into.set(Math.sin(a), Math.cos(a) * Math.sin(t), Math.cos(a) * Math.cos(t))
  return into.multiplyScalar(2 * into.z).sub(FACING)
}
function carryLight(turns: Euler[], across: number, tilt: number, wide = 40) {
  const side = Math.min(90, Math.max(-90, across))
  // 上から見ると、正面に近い面には、すぐに床の暗がりが映るので、はじめから、ほとんどついて回る。手に取った向きの面には、壁あかりが映るので、18 度まではそのまま
  const walled = smooth(18, 32, Math.abs(side))
  const lean = eased(tilt, -18 * walled, 22, 0.1 + 0.15 * walled)
  following.setFromUnitVectors(bounce(mirrored, side, tilt), bounce(wished, eased(side, -wide, wide), lean))
  twist.setFromQuaternion(following)
  for (const turn of turns) turn.set(-twist.x, -twist.y, -twist.z)
}

// 用意の残りの割合（区切りながら用意する本で、絵がそろってからの長さを 1 とした、測った目安）。rest に知らせて、呼ぶ側が、終わる時刻を見積もる
const LEFT = { pictures: 0.43, front: 0.33, back: 0.27, shapes: 0.2, shaders: 0.18, programs: 0.13, textures: 0.06, fence: 0.03 }
// 描きおえるのを待つ、さいごの長さ（ミリ秒）
const FENCE_MS = 1500
const breath = () => new Promise<void>((go) => { window.setTimeout(go, 4) })

export async function createSolidBook(options: SolidBookOptions): Promise<SolidBook> {
  const { canvas, wear, scars } = options
  const worn = wear > 0
  // その厚みの本の寸法（表紙の絵の px）。slim は、いつもの本を 1 とした厚みで、薄い本ではみ出す部品を小さくするのに使う
  const build = bookBuild(options.thickness)
  const DEEP = build.deep * W
  const BOARD = build.board * W
  const INSET = build.inset * W
  const slim = Math.min(1, build.deep / FULL_THICKNESS)
  const thinner = (least: number) => least + (1 - least) * slim      // 傷みの大きさ：いちばん薄い冊子では least 倍
  const lift = LIFT[wear] * thinner(0.3)
  const ridge = { strip: build.strip * W, bulge: build.bulge * W, half: DEEP / 2 - 3 * build.rise }
  const ridgePlan = ridgeArt(ridge)
  // 画面を描く部品（GPU）が使えず、計算だけで描く端末では、ここで失敗させる（呼ぶ側が、面を組み立てた軽い本に代える）
  const context = solidContext(canvas)
  if (!context) throw new Error('no GPU')
  const renderer = new WebGLRenderer({ canvas, context })
  const made: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(item: T): T => { made.push(item); return item }
  let dropped = false
  const drop = () => {
    if (dropped) return
    dropped = true
    for (const item of made) item.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  const pause = options.rest
  const rest = pause && (async (left?: number) => { try { await pause(left) } catch (error) { drop(); throw error } })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setClearColor(0x000000, 0)
  // シェーダーの誤りを 1 つずつ聞きかえすと、そのたびに画面が待つので、動いている絵の中へ出す本では聞かない
  renderer.debug.checkShaderErrors = !options.rest
  const sealImage = options.colophon && new Image()
  if (sealImage && options.colophon) sealImage.src = options.colophon.seal
  let read = 0
  const got = async <T>(loading: Promise<T>): Promise<T> => {
    const value = await loading
    read += 1
    if (rest) await rest(1 - (1 - LEFT.pictures) * (read / (options.spread ? 7 : 6)))
    return value
  }
  let skins: [Skin, Skin, Skin]
  let reliefs: [Relief, Relief, Relief]
  let seal: HTMLImageElement | null
  let opened: OpenArt | null
  let environment: Texture
  try {
    const pictures = Promise.all([
      got(loadSkin(options.cover, W, undefined, rest)), got(loadSkin(options.back, W - HINGE, undefined, rest)), got(loadSkin(options.spine, ridgePlan.width, (art) => ridgeSkin(art, ridgePlan), rest)),
      got(loadRelief(options.frontRelief, worn, scars?.[0], undefined, rest)), got(loadRelief(options.backRelief, worn, scars?.[1], undefined, rest)), got(loadRelief(options.spineRelief, worn, scars?.[2], (art, clear) => ridgeRelief(art, ridgePlan, clear), rest)),
      sealImage && sealImage.decode().then(() => sealImage, () => null),
      options.spread ? got(openArt(options.spread, worn, rest)) : null,
    ])
    pictures.catch(() => { /* 下で待つときに受けとめる */ })
    // 絵が届くまでのあいだに、まわりの明かりを作っておく
    if (rest) await rest()
    environment = keep(surroundings(renderer, worn))
    const [cover, back, spine, front, rear, bent, stamp, drawn] = await pictures
    skins = [cover, back, spine]
    reliefs = [front, rear, bent]
    seal = stamp
    opened = drawn
  } catch (error) {
    drop()
    throw error
  }
  const [cover, back, spine] = skins
  for (const skin of skins) keep(skin.map)
  for (const relief of reliefs) { keep(relief.normal); keep(relief.surface) }

  const scene = new Scene()
  scene.environment = environment
  scene.environmentIntensity = worn ? 0.5 : 0.62
  const key = new DirectionalLight(0xfff5e6, worn ? 1.35 : 1.5)
  key.position.set(-620, 900, 1500)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 200, far: 3200 })
  key.shadow.normalBias = 1.2
  key.shadow.bias = -0.0006
  key.shadow.radius = 4
  key.shadow.intensity = 0.72
  const rim = new DirectionalLight(0xbcd4ff, worn ? 0.35 : 0.6)
  rim.position.set(1100, 160, -260)
  scene.add(key, rim, new AmbientLight(0xffffff, 0.34))

  // 本ぜんたい（絵の px を単位に組み立てて、画面の大きさに合わせてまとめて縮める）
  const world = new Group()
  const body = new Group()
  const solid = new Group()
  world.add(body)
  body.add(solid)
  scene.add(world)
  solid.position.set(-W / 2, -H / 2, 0)
  body.rotation.order = 'XYZ'

  const around = new Sphere(new Vector3(), W * 2)
  const add = (parent: Group, geometry: BufferGeometry, material: Material, cast = true, receive = true) => {
    const mesh = new Mesh(keep(geometry), material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    // 本は、いつも画面の中にある。見えるかどうかや、部品の大きさを調べる手間をはぶく
    mesh.frustumCulled = false
    geometry.boundingSphere = around
    parent.add(mesh)
    return mesh
  }
  // その本の金具の色：表紙の絵の金具をならした、赤を 1 としたときの緑と青（光の強さで。金の本と、白金の本で、ちがう）。青は、少しひかえめに
  const metal = new Color(0, 0, 0)
  for (let y = 20; y < H; y += 12) for (let x = HINGE + 8; x < W; x += 12) {
    if (reliefs[0].metal.at(x, y) > 0.98) metal.add(new Color().setRGB(...cover.colour(x, y), SRGBColorSpace))
  }
  const tint = metal.r ? new Vector2(metal.g / metal.r, (metal.b / metal.r) * 0.8) : new Vector2(1, 1)
  // 金具の色は、絵に描かれた「かげの入った金」なので、映りこみのぶんだけ明るく持ち上げる
  // どの面も、glow のあいだは光の色になる（相棒が光って本に変わった、そのつづき）
  const shine = { glow: { value: 0 }, span: { value: 1 }, crisp: { value: 0 }, faint: { value: 0 } }
  const dust = options.dust ? createDust(options.dust, reliefs[0].height, worn) : null
  if (dust) keep(dust)
  const surface = <T extends MeshStandardMaterial>(material: T, kind: 'plain' | 'metal' | 'edge' = 'plain', part?: DustPart, lines: { crisp: { value: number }; faint: { value: number } } = shine): T => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = shine.glow
      shader.uniforms.uSpan = shine.span
      let code = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform float uSpan;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uGlow > 0.0) {
          float up = 0.5 - vViewPosition.y / uSpan;
          float line = (1.0 - uGlow) * 1.5 - 0.25;
          float lit = smoothstep(line - 0.2, line + 0.2, up);
          float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
          vec3 light = mix(vec3(1.0, 0.84, 0.52), vec3(1.0, 0.985, 0.925), smoothstep(0.25, 0.95, facing));
          float brim = exp(-pow((up - line) / 0.13, 2.0)) * min(1.0, uGlow * 6.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, light, lit) + vec3(0.62, 0.46, 0.2) * brim * (1.0 - lit) + vec3(0.10, 0.07, 0.02) * uGlow * (1.0 - lit);
        }`)
      if (kind === 'edge') {
        // 小口：紙の線が 1 本ずつ見える大きさのときは、縮めた絵のぼかしを弱くして、線とまわりの差を強める（色の明るさは変わらない）。
        // 見分けられない大きさのときは、紙の白い角やすきまと混ざって薄まった資産の色を、もとの濃さへもどす
        shader.uniforms.uCrisp = lines.crisp
        shader.uniforms.uFaint = lines.faint
        code = code
          .replace('#include <common>', `#include <common>
          uniform float uCrisp;
          uniform float uFaint;
          vec4 paperLines(sampler2D art, vec2 at) {
            vec3 line = texture2D(art, at, -1.1 * uCrisp).rgb;
            line += (line - texture2D(art, at, 2.5).rgb) * 1.2 * uCrisp + (line - dot(line, vec3(0.3, 0.5, 0.2))) * uFaint;
            return vec4(clamp(line, 0.0, 1.0), 1.0);
          }`)
          .replace('#include <map_fragment>', ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'paperLines( map, vMapUv )'))
      }
      if (kind === 'metal') {
        // 革・羽根・鱗の色を、正面から見たとき、元の表紙の絵とそろえる：明かりの色と強さのぶんを、革の色から割り引き（uBalance）、つやで白く浮くぶん（uVeil）を引く。
        // NeutralToneMapping が色を変えるぶん（明るい色をおさえて白へ寄せ、どの色からも白みを引く）も、先に逆にかけておく。
        // 金具は、映りこむ明かりの色のまま。ただ、白みを引かれすぎると、金が銅の色に寄るので、きれいな本では、3 割だけもどす。
        // 絵の金具の、白く描かれた光のところは、暗めの明かりを映すと、くすんだ黄緑に見える。白く光っていないときは、緑と青を、その本の金具の色（uTint）までおさえる
        // （背の帯には、明かりが横からしか当たらないので、そのぶん明るく）
        shader.uniforms.uBalance = { value: new Vector3(...(worn ? BALANCE.worn : BALANCE.clean)) }
        shader.uniforms.uVeil = { value: worn ? VEIL.worn : VEIL.clean }
        shader.uniforms.uGild = { value: worn ? 1.1 : part === 'spine' ? 1.5 : 1.25 }
        shader.uniforms.uTint = { value: tint }
        code = code
          .replace('#include <common>', '#include <common>\nuniform vec3 uBalance;\nuniform float uVeil;\nuniform float uGild;\nuniform vec2 uTint;')
          .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb * uBalance, pow(diffuseColor.rgb, vec3(0.86)) * uGild, metalnessFactor);`)
          .replace('#include <tonemapping_fragment>', `{
          vec3 plain = gl_FragColor.rgb - clamp(gl_FragColor.rgb - totalDiffuse, 0.0, uVeil);
          float top = max(plain.r, max(plain.g, plain.b));
          float kept = clamp(top, 0.76, 0.9);
          float full = 0.0576 / (1.0 - kept) + 0.52;
          float pale = 0.15 * (full - kept);
          plain = max(vec3(0.0), plain * (1.0 + pale) - top * pale) * full / kept;
          gl_FragColor.rgb = mix(plain, gl_FragColor.rgb, metalnessFactor);
          float least = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
          gl_FragColor.rgb += (least < 0.04 ? sqrt(max(0.0, least) / 6.25) - least : 0.04) * (1.0 - ${worn ? '1.0' : '0.7'} * metalnessFactor);
        }
        #include <tonemapping_fragment>${worn ? '' : `
        gl_FragColor.gb -= max(vec2(0.0), gl_FragColor.gb - gl_FragColor.r * mix(uTint, vec2(1.0), smoothstep(0.4, 1.0, gl_FragColor.r))) * metalnessFactor;`}`)
      }
      shader.fragmentShader = code
      if (part) dust?.mix(shader, part)
      // ほとんど真横から見ると、彫りの細い線が、画面の 1 点より細くなる。きれいな金はどの向きでも明かりを映すので、そのままでは、線が点線に見える。
      // 斜めなほど、また画面の点が粗いほど、面の向きの絵を、ならして読む（正面では、何も変わらない）。ほこりも同じ行に続けて書き足すので、そのあとで
      if (kind === 'metal' && !worn) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `{
        #ifdef USE_NORMALMAP
        vec2 size = vec2(textureSize(normalMap, 0));
        float dots = max(length(dFdx(vNormalMapUv) * size), length(dFdy(vNormalMapUv) * size));
        float soft = (1.0 - smoothstep(0.3, 0.62, abs(dot(normalize(vNormal), normalize(vViewPosition))))) * clamp(1.6 * log2(max(1.0, dots)) - 1.2, 0.0, 2.0);
        #endif
        ${ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, vNormalMapUv, soft )').replaceAll('mapN.xy *= normalScale', 'mapN.xy *= normalScale * (1.0 - 0.2 * soft)')}
        // 盛り上がりの壁は、つや消しにする。形の升目がおおまかな急な壁まで鏡のようだと、明るいところと暗いところが細かく入れかわって、ふちがほつれて見える
        #ifdef USE_NORMALMAP
        roughnessFactor = max(roughnessFactor, 0.45 * smoothstep(0.2, 0.5, length(texture2D(normalMap, vNormalMapUv, 2.0).xy * 2.0 - 1.0)));
        #endif
      }`)
    }
    material.customProgramCacheKey = () => (dust && part ? `${kind} ${part}` : kind)
    return material
  }
  // 金具のある面（表・裏・背）は、まわりの明かりの向きを、面ごとに持つ
  const bright: Record<'front' | 'back' | 'spine', Euler[]> = { front: [], back: [], spine: [] }
  const polish = <T extends MeshStandardMaterial>(material: T, side: keyof typeof bright, part?: DustPart): T => {
    if (!worn) {
      material.envMap = environment
      material.envMapIntensity = scene.environmentIntensity
      bright[side].push(material.envMapRotation)
    }
    return surface(material, 'metal', part)
  }
  const hide = (skin: Skin, relief: Relief, side: keyof typeof bright, part?: DustPart) => polish(keep(new MeshPhysicalMaterial({
    map: skin.map, normalMap: relief.normal, metalnessMap: relief.surface, roughnessMap: relief.surface, metalness: 1, roughness: 1,
    clearcoat: worn ? 0 : 0.16, clearcoatRoughness: 0.42,
  })), side, part)
  const trim = (side: keyof typeof bright, part?: DustPart) => polish(keep(new MeshStandardMaterial({ vertexColors: true, metalness: worn ? 0.45 : 0.7, roughness: worn ? 0.55 : 0.3 })), side, part)

  // ページのあいだからもれる光
  const seep = { power: { value: 0 }, at: { value: 0 } }
  // 見返しの紙：裏表紙の内側と、表紙の内側・いちばん上の紙。光がもれる本では、表紙のすきまの奥が光る
  const lining = keep(paint(endpaper(worn)))
  const lined = () => surface(keep(new MeshStandardMaterial({ map: lining, roughness: 0.92, side: DoubleSide })))
  const inner = options.lit ? litGap(lined(), seep) : lined()
  const outer = options.lit ? lined() : inner

  // 板の内側と、しおりの色：背の葉の色から
  const tone = spine.colour(ridgePlan.leaf.x, 470 - 110 * ridgePlan.leaf.tall).map((value) => Math.round(value * 255))
  const leather = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace).multiplyScalar(0.5)
  const hidden = surface(keep(new MeshStandardMaterial({ color: leather, roughness: 0.85 })))
  // 表紙・裏表紙
  // 薄い冊子ほど、浮き彫りも低い
  const low = (height: Field): Field => ({ ...height, at: (x, y) => height.at(x, y) * build.rise })
  // 板の反り。傷んだ本は、小口の側がゆるく反り、ひどくなると、下の角が折れてめくれる
  const warp = (width: number, outer: (x: number) => number, corner: 'top' | 'bottom'): Bend | undefined => {
    if (!wear) return undefined
    const bow = [0, 4, 9][wear] * thinner(0.6)
    const fold = [0, 6, 34][wear] * thinner(0.6)
    return (x, y) => {
      const u = Math.max(0, outer(x)) / (width - HINGE)
      const v = (y / H) * 2 - 1
      const down = corner === 'bottom' ? H - y : y
      const near = Math.max(0, 1 - (width - HINGE - outer(x) + down * 0.86) / 178)
      return bow * u * u * (0.35 + 0.65 * v * v) + fold * near ** 1.7
    }
  }
  const { frontBoard, backBoard, front, rear, linings, insides } = await (async () => {
    const front = new Group()
    const tall = options.fine ? 372 : 292      // 升目の、縦の数（1 升は、絵の 2.7px・3.4px）
    const shape = await boardShape(outline(cover.alpha, HINGE + 3, W, 'left', tall), W, low(reliefs[0].height), cover.colour, BOARD, warp(W, (x) => x - HINGE, 'bottom'), rest)
    add(front, shape.face, hide(cover, reliefs[0], 'front', 'cover'))
    add(front, shape.rim, trim('front', 'rim'))
    const within = add(front, shape.inside, hidden)
    // 表紙の見返し（浮いたすきまから、のぞく）
    const wide = W - HINGE
    const under = new PlaneGeometry(wide - 22, H - 38, 20, 24)
    const bow = warp(W, (x) => x - HINGE, 'bottom')
    if (bow) {
      const place = under.attributes.position
      for (let i = 0; i < place.count; i += 1) place.setZ(i, bow(HINGE + wide / 2 - 4 + place.getX(i), H / 2 - place.getY(i)))
      under.computeVertexNormals()
    }
    const facing = add(front, under, inner, false)
    facing.position.set(HINGE + wide / 2 - 4, H / 2, -BOARD - 0.8)
    // とじ目を軸に、少し浮かせられるように
    front.position.x = -HINGE
    const raised = new Group()
    raised.add(front)
    raised.position.set(HINGE, 0, DEEP / 2)
    if (rest) await rest(LEFT.front)
    // 裏表紙：裏から見て左が小口なので、背の側（右）の角を丸くする
    const rear = await boardShape(outline(back.alpha, 0, wide - 3, 'right', tall), wide, low(reliefs[1].height), back.colour, BOARD, warp(W, (x) => wide - x, 'top'), rest)
    const flip = new Group()
    add(flip, rear.face, hide(back, reliefs[1], 'back'))
    add(flip, rear.rim, trim('back'))
    const behind = add(flip, rear.inside, hidden)
    if (rest) await rest(LEFT.back)
    // 裏表紙の見返し
    const sheet = new PlaneGeometry(wide - 22, H - 38, 20, 24)
    const bent = warp(W, (x) => wide - x, 'top')
    if (bent) {
      // 裏返して置くので、左右と前後を返して、板の反りにそわせる
      const place = sheet.attributes.position
      for (let i = 0; i < place.count; i += 1) place.setZ(i, -bent(wide / 2 + 4 - place.getX(i), H / 2 - place.getY(i)))
      sheet.computeVertexNormals()
    }
    const pasted = add(flip, sheet, outer, false)
    pasted.position.set(wide / 2 + 4, H / 2, -BOARD - 0.8)
    pasted.rotation.y = Math.PI
    // 絵の右はし（背の側）を、とじ目に合わせて裏返す
    flip.rotation.y = Math.PI
    flip.position.set(wide, 0, 0)
    const hinged = new Group()
    hinged.add(flip)
    hinged.position.set(HINGE, 0, -DEEP / 2)
    return { frontBoard: raised, backBoard: hinged, front, rear: flip, linings: [facing, pasted], insides: [within, behind] }
  })()
  solid.add(frontBoard, backBoard)
  if (rest) await rest()

  // 背
  const spineGroup = new Group()
  // ひどく傷んだ背は、上下のはしがちぎれて、中の花布がのぞく
  const ragged = (k: number, end: 0 | 1) => Math.max(0, (end ? 13 : 22) * Math.exp(-(((k - (end ? 0.3 : 0.62)) / 0.17) ** 2)) + 4 * Math.sin(k * 37 + end * 2) * Math.sin(k * 11) + 2.4 * Math.sin(k * 83))
  const leatherBack = spineShape(ridge, reliefs[2].height, ridgePlan.width, build.rise, wear > 1 ? ragged : undefined)
  add(spineGroup, leatherBack.shell, hide(spine, reliefs[2], 'spine', 'spine'))
  // 背の裏は、帯の金を暗くした色
  const [red, green, blue] = spine.colour(ridgePlan.width / 2, 27)
  add(spineGroup, leatherBack.lining, surface(keep(new MeshStandardMaterial({ color: new Color().setRGB(red, green, blue, SRGBColorSpace).multiplyScalar(0.42), metalness: 0.5, roughness: 0.5, side: DoubleSide }))))
  spineGroup.position.x = HINGE + 2
  solid.add(spineGroup)
  if (rest) await rest()

  // ページの束：紙 1 枚が、獲得したページ 1 枚
  const blockHalf = build.half * W
  const blockRight = W - INNER - HINGE
  const count = options.sheets ?? USUAL_SHEETS
  const stack = stackSheets(count, blockHalf * 2)
  const block = blockShape({ strip: ridge.strip, bulge: ridge.bulge * 0.72, half: blockHalf }, blockRight, 5 * slim, INSET, wear, stack)
  const edges = keep(paint(pageEdges(options.inks, stack, wear, blockHalf * 2)))
  const leaves = (part?: DustPart, map = edges, lines = shine) => surface(keep(new MeshStandardMaterial({ map, bumpMap: map, bumpScale: [3, 5, 8][wear], roughness: 0.74 })), 'edge', part, lines)
  const edgeMaterial = leaves('head')
  if (options.lit) litLeaves(edgeMaterial, seep)
  const rays = options.lit ? seepRays(seep, { half: blockHalf, right: blockRight, spine: ridge.strip + ridge.bulge * 0.72, bottom: INSET, top: H - INSET, lip: INNER + 6, deep: DEEP / 2 }) : null
  if (rays) {
    keep(rays.geometry)
    keep(rays.material)
    rays.visible = false
    rays.renderOrder = 5
    rays.position.set(HINGE - W / 2, -H / 2, 0)   // 平らな絵に重なったあとも見えるように、立体の本（solid）の外に置く
    body.add(rays)
  }
  if (rest) await rest()
  const pages = new Group()
  const closed = [block.fore, block.top, block.bottom].map((side) => add(pages, side, edgeMaterial))
  closed.push(add(pages, block.front, inner, false))
  const gold = worn ? '#8c6f3f' : '#d9ab54'
  const cloth = keep(paint(bandCloth(`rgb(${tone.map((value) => Math.round(value * 0.82)).join()})`, gold)))
  cloth.wrapS = 1000
  const clothMaterial = surface(keep(new MeshStandardMaterial({ map: cloth, roughness: 0.8 })))
  const bands = [block.bandTop, block.bandBottom].flatMap((band) => (band ? add(pages, band, clothMaterial, false) : []))
  if (options.colophon) {
    await document.fonts?.ready
    const colophon = keep(paint(colophonPage(options.colophon, worn, seal)))
    closed.push(add(pages, block.back, surface(keep(new MeshStandardMaterial({ map: colophon, roughness: 0.95 }))), false))
  } else closed.push(add(pages, block.back, outer, false))
  pages.position.x = HINGE
  solid.add(pages)
  // とじ目がゆるんで、束からはみ出したページ。[厚みの中の場所（0＝裏・1＝表）, 右へ, 上へ, かたむき, めくれ, 紙が何枚になったらはみ出すか]
  const slipped = new Group()
  const upper = new Group()      // そのうち、表紙の側の半分にある紙
  slipped.add(upper)
  const slips = [[], [[0.9, 8, 7, 0.7, 9, 6], [0.22, 13, -5, -0.7, -6, 20]], [[0.97, 11, 14, 1.5, 30, 3], [0.72, 15, -8, -1.9, 16, 15], [0.5, 9, 18, 2.6, 10, 25], [0.24, 26, -11, -2.3, -20, 8], [0.07, 22, 9, 1.5, -12, 40]]][wear].filter(([, , , , , from]) => count >= from)
  const sheets = slips.length ? [3, 8].map((seed) => surface(keep(new MeshStandardMaterial({ map: keep(paint(tornSheet(seed, wear))), alphaTest: 0.5, roughness: 0.92, side: DoubleSide })))) : []
  const strays = slips.map(([place, right, up, lean, curl], i) => {
    // 束の中の、その紙の線のところから出す（線の数は、ページの数のまま）
    const line = stack[Math.round((1 - place) * (count - 1))]
    const at = 1 - (line.from + line.to) / 2
    const page = add(place > 0.5 ? upper : slipped, looseSheet(blockRight - 6, H - INSET * 2 - 6, curl * thinner(0.35), i), sheets[i % sheets.length])
    page.position.set(right, INSET + 3 + up, -blockHalf + 2 * blockHalf * at * (1 + PAGE_SWELL[wear] * 0.5))
    // 小口に向かって束がふくらむぶん、紙も手前へ開く
    page.rotation.set(0, -Math.atan((2 * blockHalf * at * PAGE_SWELL[wear] * 0.5) / blockRight), lean * RAD)
    return { page, right, up, lean, z: page.position.z }
  })
  slipped.position.x = HINGE
  solid.add(slipped)

  // しおり。長さは、ふつうに置いた向きで、板の下に短くのぞくだけになって色紙のくずに見えたりせず、床の影にも届かないところまで
  const ribbonColour = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace)
  const hsl = ribbonColour.getHSL({ h: 0, s: 0, l: 0 })
  ribbonColour.setHSL(hsl.h, Math.min(0.8, hsl.s * 1.25 + 0.05), Math.min(0.42, Math.max(0.16, hsl.l * 0.72)))
  const ribbon = add(solid, ribbonShape([20, 19, 15][wear] * thinner(0.45), [114, 100, 58][wear] * thinner(0.6), wear > 1 ? 1 : 0), surface(keep(new MeshPhysicalMaterial({ color: ribbonColour, roughness: 0.46, sheen: worn ? 0 : 0.7, sheenRoughness: 0.4, sheenColor: new Color(0xfff0dc), side: DoubleSide }))))
  ribbon.position.set(HINGE + 168, INSET + 1, -8 * slim)
  const marked = count >= RIBBON_FROM
  // ほつれた糸：しおりの先と、背の下のとじ糸
  const threads = new Group()
  if (wear) {
    const yarn = surface(keep(new MeshStandardMaterial({ color: ribbonColour.clone().lerp(new Color(0xb89a6a), 0.35), roughness: 0.9 })))
    const twine = surface(keep(new MeshStandardMaterial({ color: 0xc9b083, roughness: 0.95 })))
    const strands: [number, number, number, number, number, Material][] = wear > 1
      ? [[HINGE + 163, -36, -8, 44, -9, yarn], [HINGE + 169, -40, -7, 58, 12, yarn], [HINGE + 174, -34, -9, 36, 17, yarn], [HINGE - 34, 12, 12, 74, -16, twine], [HINGE - 26, 12, -6, 52, 9, twine], [HINGE - 40, 14, 30, 38, -7, twine]]
      : [[HINGE + 164, -76, -8, 26, -5, yarn], [HINGE + 172, -78, -7, 20, 7, yarn]]
    strands.filter(([, , , , , material]) => marked || material !== yarn).forEach(([x, y, z, long, lean, material], i) => add(threads, threadShape(long * thinner(0.6), lean, i + 1), material).position.set(x, y * (y < 0 ? thinner(0.6) : 1), z * slim))
    solid.add(threads)
  }
  // ひらいていく本では、しおりと糸は、縮まずに、そのままの形で、束の中へ引きこまれる（束のふちより上は、紙のあいだにかくれる）
  const hanging = [ribbon, ...threads.children as Mesh[]].map(({ geometry, position: { y } }) => {
    const at = geometry.getAttribute('position')
    return { at, hung: at.array.slice(), top: Math.max(0, INSET + 1 - y) }
  })
  let pulled = 0
  const pullIn = (up: number) => {
    if (up === pulled) return
    pulled = up
    for (const { at, hung, top } of hanging) {
      for (let i = 1; i < hung.length; i += 3) at.array[i] = Math.min(hung[i] + up, top)
      at.needsUpdate = true
    }
  }

  // ひらいていく本の中身（板の内側・左右のページ・めくれる紙）
  if (rest) await rest()
  const splay = Math.tan(0.35 * lift * RAD)
  const [bowed, bent] = [warp(W, (x) => x - HINGE, 'bottom'), warp(W, (x) => x - HINGE, 'top')]
  const fine = { value: 0 }
  // ひらいた本の束は、絵のとおりに厚い。紙の少ない冊子でも、ひらいているあいだは、いつもの本の紙の筋を見せる（数枚ぶんの太い筋を、厚い束へ引きのばさない）
  const usual = bookBuild().half * W * 2
  const sides = () => (count < 90 ? leaves(undefined, keep(paint(pageEdges(options.inks, stackSheets(USUAL_SHEETS, usual), wear, usual))), { ...shine, crisp: { value: 0 }, faint: { value: 0 } }) : leaves())
  const unfoldable = (art: OpenArt): Spread => {
    const parts = createSpread(art, {
      deep: DEEP, board: BOARD, half: blockHalf, right: blockRight, hollow: 5 * slim, inset: INSET, strip: ridge.strip, bulge: Math.min(ridge.bulge * 0.72, ridge.bulge - 4),   // ごく薄い冊子でも、束の背は、背の革の内側に
      puff: PAGE_SWELL[wear], wave: [0, 3.2, 8.5][wear], lift, bow: bowed && bent && { front: bowed, back: (x, y) => bent(x, y) + splay * (x - HINGE) },
    }, options.lit ? litLeaves(sides(), seep, fine) : sides(), keep)
    parts.group.visible = false
    solid.add(parts.group)
    return parts
  }
  let spread = opened && unfoldable(opened)

  // 元の表紙の絵（ひらく演出へ渡すときに、立体の上へ重ねる）
  if (rest) await rest()
  const art = keep(paint(cover.plain ?? document.createElement('canvas')))
  art.premultiplyAlpha = true
  for (const skin of skins) skin.plain = null      // 読んだままの絵は、もう使わない
  if (rest) await rest()
  const flatMaterial = keep(new MeshBasicMaterial({ map: art, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }))
  const picture = add(body, new PlaneGeometry(W, H), flatMaterial, false, false)
  picture.position.z = DEEP / 2
  picture.renderOrder = 10

  // 本の下の影
  const shade = keep(paint(softShadow(0.72, 0.36)))
  const shadowMaterial = keep(new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 }))
  const ground = add(world, new PlaneGeometry(W * 1.24, DEEP * 2.2 + 54), shadowMaterial, false, false)
  ground.rotation.order = 'YXZ'
  ground.renderOrder = -1

  const camera = new PerspectiveCamera()
  camera.matrixAutoUpdate = false
  let frame: SolidFrame = { width: 1, height: 1, x: 0, y: 0, roomWidth: 1, roomHeight: 1 }
  let ratio = Math.min(options.maxRatio ?? 2, window.devicePixelRatio || 1)
  const { maxPixels } = options
  const sharp = () => (maxPixels ? Math.min(ratio, Math.sqrt(maxPixels / (frame.roomWidth * frame.roomHeight))) : ratio)
  if (dust) world.add(dust.points)
  let last: SolidPose | null = null
  const lost = (event: Event) => { event.preventDefault(); options.onLost() }
  canvas.addEventListener('webglcontextlost', lost)

  const aim = (pose: SolidPose) => {
    // 本の絵の面（z=0）では、画面の 1px がそのまま 1px。遠近は、本の幅の 4 倍はなれたところから見た強さ（ひらく本は、とちゅうで遠ざかる）
    const far = frame.width * 4 * (pose.spread?.lens ?? 1)
    const near = far * 0.4
    const k = near / far / pose.scale
    // ひらく本は、目の正面を、ひらいた本のまん中から動かさない（横へのずれは、本のほうを動かす：unfold）
    const cx = frame.x + (pose.spread ? (CLOSED_X / COVER.width) * frame.width : pose.x)
    const cy = frame.y + pose.y
    camera.projectionMatrix.makePerspective(-cx * k, (frame.roomWidth - cx) * k, cy * k, -(frame.roomHeight - cy) * k, near, far * 1.8)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.matrixWorld.makeTranslation(0, 0, far)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
  }
  // 画面の場所 → 表紙の絵の中の場所（y は下向き）。いま描いている姿勢のまま、目から表紙へまっすぐたどって、浮き彫りの表面で止める
  const board = frontBoard.children[0]
  const touch: CoverTouch = (x, y) => {
    const inside = board.matrixWorld.clone().invert()
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inside)
    const way = new Vector3((x / frame.roomWidth) * 2 - 1, 1 - (y / frame.roomHeight) * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld).applyMatrix4(inside).sub(eye)
    if (way.z > -0.02 * way.length()) return null      // 裏を向いている・ほとんど真横
    const spot = new Vector3(0, 0, 0)
    for (let i = 0; i < 4; i += 1) {
      const k = (spot.z - eye.z) / way.z
      spot.set(eye.x + way.x * k, eye.y + way.y * k, 0)
      // 背の側は、丸く落ちていく
      const round = Math.min(0.92, Math.max(0, (HINGE + 2 - spot.x - ridge.strip) / ridge.bulge))
      spot.z = spot.x < HINGE + 2 ? ridge.half * (Math.sqrt(1 - round * round) - 1) : reliefs[0].height.at(spot.x, H - spot.y) * build.rise
    }
    const on = spot.x > HINGE + 2 - ridge.strip - ridge.bulge * 0.6 && cover.alpha.at(spot.x, H - spot.y) > 0.5
    const far = camera.matrixWorld.elements[14]
    return { x: spot.x, y: H - spot.y, on, px: ((far - spot.clone().applyMatrix4(board.matrixWorld).z) / far) / ((frame.width / W) * (last?.scale ?? 1)) }
  }

  // かげの絵の範囲（光から見た、本の外まで）。ひらいていく本では、本の大きさに合わせて、かげのふちを細かくする
  const sun = key.shadow.camera
  const shadeWithin = (reach: number) => {
    Object.assign(sun, { left: -reach, right: reach, top: reach, bottom: -reach })
    sun.updateProjectionMatrix()
    key.shadow.normalBias = (1.2 * reach) / SHADE
    key.shadow.bias = (-0.0006 * reach) / SHADE
  }
  const view = new Matrix4()
  const [turned, whirl, facing] = [new Matrix4(), new Matrix4(), new Matrix3()]
  /** ひらいていく本の形にする（とじた本では、いつもの部品にもどす） */
  const unfold = (pose: SolidPose, size: number) => {
    if (!spread) return
    const { cover, left, settle } = pose.spread ?? { cover: 0, left: 0, settle: 0 }
    const aside = pose.spread ? (pose.x - (CLOSED_X / COVER.width) * frame.width) / size : 0
    solid.matrixAutoUpdate = false
    solid.matrix.makeTranslation(aside - W / 2, -H / 2, -DEEP / 2)
    // 絵のながめは、表紙の面から測った場所にかける
    if (settle) solid.matrix.premultiply(view.fromArray(paintedView(settle, BOARD - DEEP)).transpose())
    solid.matrix.premultiply(view.makeTranslation(0, 0, DEEP / 2))
    solid.matrixWorldNeedsUpdate = true
    if (rays) rays.position.x = HINGE - W / 2 + aside

    // ページの束は、ひらいていくあいだ、左右に分かれた形（spread）に入れかわる。とじるときは、着く寸前に、もとの束へもどす（静かになってから入れかわると、目にとまる）。着いたあとの小さな浮きは、表紙だけ
    const raised = cover > 0
    const open = cover > (left === 1 ? 2 : 0)
    spread.group.visible = open
    for (const part of closed) part.visible = !open
    // 板の内側は、すきまがひらくあいだに、とじた本の革と見返しから、絵の革と見返し（spread）へ、かわっていく。絵の面が手前に重なるように、元の面は、板の中へ少ししずめる
    const there = smooth(1.5, 9, cover)
    fine.value = there
    const sink = Math.min(1, there * 10)
    const sunk = BOARD * 0.55 * sink
    // しずめた面は、ふちの丸みの下まで少し広げる（ふちとのあいだに、うしろがのぞかないように）
    const wider = Math.min(4, BOARD * 0.24) * sink
    for (const part of insides) {
      const middle = part.geometry.getAttribute('position')
      part.scale.set(1 + wider / 350, 1 + wider / 498, 1)
      part.position.set((-middle.getX(0) * wider) / 350, (-middle.getY(0) * wider) / 498, sunk)
    }
    for (const part of linings) {
      part.visible = there < 1
      part.position.z = sunk - BOARD - 0.8
    }
    for (const band of bands) band.visible = !open || (left === 0 && cover < 90)
    const away = smooth(8, 60, cover)
    pullIn(130 * thinner(0.6) * away)
    threads.visible &&= away < 1
    ribbon.visible &&= away < 1
    shadowMaterial.opacity *= 1 - away
    const { hinge } = spread
    // はみ出したページは、すきまがせまいうちに、束の中へもどる
    const home = smooth(2, 22, cover)
    slipped.visible = home < 1
    for (const { page, right, up, lean, z } of strays) {
      page.position.set(right * (1 - home) - 12 * home, INSET + 3 + up * (1 - home), z - 14 * home)
      page.rotation.z = lean * RAD * (1 - home)
      page.scale.z = 1 - 0.9 * home
    }
    const reach = SHADE + (760 * size - SHADE) * smooth(3, 35, cover)
    shadeWithin(reach)
    if (raised && pose.spread) {
      turned.makeRotationFromEuler(body.rotation)
      facing.setFromMatrix4(whirl.makeRotationZ(world.rotation.z).multiply(turned))
      // 光は、少し広がりのある窓あかり。落とすものから遠いかげほど、ふちがぼける
      spread.pose(pose.spread, lift + cover * (1 - lift / 180), there, facing, [(0.055 * (sun.far - sun.near)) / (2 * reach), (60 * size) / (2 * reach)])
      frontBoard.position.set(hinge.x, 0, hinge.z)
      frontBoard.rotation.y = -hinge.turn * RAD
    } else frontBoard.position.set(HINGE, 0, DEEP / 2)
    // 左の束があるときは、表紙の側の半分にある紙は、表紙といっしょに動く
    upper.matrixAutoUpdate = false
    upper.matrix.identity()
    if (raised && left > 0) upper.matrix.makeRotationY((lift - hinge.turn) * RAD).setPosition(hinge.x - HINGE, 0, hinge.z).multiply(view.makeTranslation(0, 0, -DEEP / 2))
    upper.matrixWorldNeedsUpdate = true
    // 絵のながめになるにつれて、板の外側（金具の浮き彫りとふち）と背は、絵の板のかげへしまう
    const hide = smooth(0.3, 1, settle)
    const [narrow, short, flatten, under] = [1 - 0.08 * hide, 1 - 0.18 * hide, 1 - 0.95 * hide, 3 * hide]
    const [cx, cy] = [(W - HINGE) / 2, H / 2]
    front.scale.set(narrow, short, flatten)
    front.position.set(cx - (cx + HINGE) * narrow, cy - cy * short, BOARD * (flatten - 1) + under)
    rear.scale.set(narrow, short, flatten)
    rear.position.set(cx + cx * narrow, cy - cy * short, BOARD * (1 - flatten) - under)
    // 背の革：表と裏のとじ目のあいだに渡っている
    const [pull, rise] = [raised ? (hinge.x - HINGE) / DEEP : 0, raised ? Math.max(0.06, (hinge.z + DEEP / 2) / DEEP) : 1]
    spineGroup.matrixAutoUpdate = false
    spineGroup.matrix.set(1, 0, pull, HINGE + 2 + (pull * DEEP) / 2, 0, short, 0, cy - cy * short, 0, 0, rise, (DEEP / 2) * (rise - 1), 0, 0, 0, 1)
    spineGroup.matrixWorldNeedsUpdate = true
  }

  const draw = (pose: SolidPose) => {
    // 描くところを失った知らせ（webglcontextlost）は、次のコマが画面に出てから届くことがある。描くまえにも確かめて、本のないコマを出さない
    if (context.isContextLost()) { options.onLost(); return }
    last = { ...pose }
    aim(pose)
    const size = frame.width / W
    shine.glow.value = pose.glow ?? 0
    shine.span.value = frame.height * pose.scale * 1.12
    shine.crisp.value = smooth(1.3, 2.2, ((blockHalf * 2) / Math.max(1, count)) * size * pose.scale * sharp())
    shine.faint.value = [0.75, 0.4, 0.28][wear] * loose(count) ** 2 * (1 - shine.crisp.value)
    const press = 1 - 0.97 * smooth(0.55, 1, pose.flat)
    world.scale.setScalar(size)
    world.rotation.z = -(pose.lean ?? 0) * RAD
    body.position.y = pose.rise ?? 0
    body.rotation.set(-pose.tilt * RAD, pose.turn * RAD, 0)
    body.scale.set(1, 1, press)
    // 本は、表紙の面が z=0 に来るように置く（正面を向いたとき、表紙の絵が画面の大きさのまま見える）
    body.position.z = (-DEEP / 2) * press
    // 傷んだ本の表紙は、少し浮いている。ひらく演出へ渡すときは、元の絵に重なるように閉じる。
    // ふくらんだページと、はみ出してめくれた紙は、表紙を突きぬけないように、いっしょにしまう
    const calm = 1 - smooth(0, 0.6, pose.flat)
    frontBoard.rotation.y = -(lift + (pose.ajar ?? 0)) * calm * RAD
    if (!worn) {
      const across = pose.turn - 360 * Math.round(pose.turn / 360)
      carryLight(bright.front, across - (pose.spread?.cover ?? 0), pose.tilt)
      carryLight(bright.back, across - Math.sign(across) * 180, pose.tilt)
      carryLight(bright.spine, across - 90 + (across < -90 ? 360 : 0), pose.tilt, 35)
    }
    // ひらいていく本では、束の横からもれる光も、表紙がひらくにつれて、あふれる光（light）にかわる
    seep.power.value = Math.max(pose.seep ?? 0, pose.spread ? pose.spread.light * (1 - smooth(20, 70, pose.spread.cover)) : 0)
    seep.at.value = pose.seepAt ?? 0
    if (rays) rays.visible = seep.power.value > 0.002
    const tuck = 1 / (1 + PAGE_SWELL[wear] * (1 - calm))
    pages.scale.z = tuck
    pages.position.z = -blockHalf * (1 - tuck)
    const within = 1 - 0.09 * (1 - calm)
    slipped.scale.set(within, within, 0.15 + 0.85 * calm ** 2)
    slipped.position.y = (H / 2) * (1 - within)
    threads.visible = pose.flat < 0.3
    backBoard.rotation.y = (pose.open * 168 + 0.35 * lift * (1 - pose.open) * calm) * RAD
    // 裏表紙が真横をこえてひらくと、背は板のかげに隠れる
    const cover3d = pose.flat < 0.999
    solid.visible = cover3d
    flatMaterial.opacity = smooth(0.72, 0.98, pose.flat)
    picture.visible = pose.flat > 0.7
    ribbon.scale.y = 1 - smooth(0, 0.6, pose.flat)
    ribbon.visible = marked && pose.flat < 0.6
    ribbon.rotation.z = (pose.ribbon ?? 0) * RAD
    // 高いところにあるあいだ、床の影は大きくうすい。降りてくるほど、集まって濃くなる
    const up = Math.max(0, (pose.rise ?? 0) / H)
    ground.position.set(0, -H / 2 - 98, -DEEP / 2)
    ground.rotation.set(-Math.PI / 2, pose.turn * RAD, 0)
    ground.scale.setScalar(1 + 0.6 * up)
    shadowMaterial.opacity = 0.9 * (1 - smooth(0, 0.85, up)) * (1 - 0.5 * Math.min(1, Math.abs(pose.tilt) / 46)) * (1 - pose.flat) * (1 - 0.8 * (pose.glow ?? 0))
    ground.visible = pose.flat < 0.999
    unfold(pose, size)
    if (dust) {
      world.updateMatrixWorld()
      dust.settle(board.matrixWorld, world.matrixWorld, size * pose.scale, sharp(), pose.flat)
    }
    renderer.render(scene, camera)
  }

  // 大きさや細かさを変えると、描いた絵は消えるので、すぐに描き直す（どちらもそのままなら、絵も、そのまま）
  let fitted = ''
  const fit = () => {
    const next = [frame.roomWidth, frame.roomHeight, sharp()].join()
    if (next === fitted) return
    fitted = next
    renderer.setPixelRatio(sharp())
    renderer.setSize(frame.roomWidth, frame.roomHeight, false)
    if (last) draw(last)
  }

  // はじめの 1 枚で引っかからないように、描く準備を済ませてから渡す
  const prepare = async (part: Object3D) => {
    try { await renderer.compileAsync(part, camera, scene) } catch { /* 準備できなくても、描くときに用意される */ }
  }
  if (rest) {
    // 動いている絵の中へ出す本は、少しずつ用意する。頼んだ仕事を GPU が終えるまえに次へ進むと、たまっていた仕事のぶん画面が止まるので、
    // 節目ごとに、終わるのを、画面を止めずに待つ
    const settled = async (left: number) => {
      const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
      context.flush()
      const limit = performance.now() + FENCE_MS
      while (fence && context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED && performance.now() < limit) { await rest(left); await breath() }
      context.deleteSync(fence)
    }
    // 部品ごとに用意を頼み、できあがりは 1 つずつ確かめる（いちどに確かめると、画面が 0.3 秒ほど止まる）
    const parts: Mesh[] = []
    scene.traverse((item) => { if ((item as Mesh).isMesh) parts.push(item as Mesh) })
    for (const [i, part] of parts.entries()) {
      await rest(LEFT.shapes + (LEFT.shaders - LEFT.shapes) * (i / parts.length))
      try { renderer.compile(part, camera, scene) } catch { /* 準備できなくても、描くときに用意される */ }
    }
    await settled(LEFT.shaders)
    const programs = renderer.info.programs ?? []
    for (const [i, program] of programs.entries()) {
      // GPU の側で進んでいるあいだは、画面を止めずに待つ
      const { isReady } = program as unknown as { isReady?: () => boolean }
      while (isReady && !isReady()) { await rest(); await breath() }
      await rest(LEFT.shaders + (LEFT.programs - LEFT.shaders) * (i / programs.length))
      program.getUniforms()
    }
    // 絵を 1 枚ずつ GPU へ送り、とても小さな絵を描いておく（用意を頼むだけでは、はじめの 1 枚で画面が 0.5 秒ほど止まる）
    const maps = new Set<Texture>()
    scene.traverse((item) => {
      const material = (item as Mesh).material as MeshPhysicalMaterial | undefined
      for (const map of [material?.map, material?.normalMap, material?.roughnessMap, material?.bumpMap]) if (map) maps.add(map)
    })
    for (const map of spread?.maps ?? []) maps.add(map)
    let sent = 0
    for (const map of maps) {
      await rest(LEFT.programs + (LEFT.textures - LEFT.programs) * (sent / maps.size))
      renderer.initTexture(map)
      sent += 1
    }
    renderer.setPixelRatio(1)
    renderer.setSize(16, 16, false)
    frame = { width: 8, height: 10, x: 8, y: 8, roomWidth: 16, roomHeight: 16 }
    // はじめは部品を 1 つだけ（影を描くしくみが、ここで用意される）、次に、ぜんぶ
    for (const shown of [1, parts.length]) {
      await rest(LEFT.textures)
      for (const [i, part] of parts.entries()) part.layers.set(i < shown ? 0 : 1)
      draw({ turn: 0, tilt: 0, open: 0, x: 0, y: 0, scale: 1, flat: 0.8, seep: 1 })
    }
    if (spread) {
      await rest(LEFT.textures)
      draw({ turn: 0, tilt: 0, open: 0, x: 0, y: 0, scale: 1, flat: 0, spread: HALF_OPEN })
    }
    last = null
    await settled(LEFT.fence)
  } else {
    await prepare(scene)
    // ひらきはじめる 1 枚で引っかからないように、ひらいた本の絵も送っておく
    for (const map of spread?.maps ?? []) renderer.initTexture(map)
  }

  return {
    resize: (next) => {
      frame = next
      fit()
    },
    draw,
    addSpread: async (pictures, wait) => {
      const art = await openArt(pictures, worn, wait)
      await wait()
      const parts = unfoldable(art)
      await wait()
      await prepare(parts.group)
      for (const map of parts.maps) {
        await wait()
        renderer.initTexture(map)
      }
      await wait()
      spread = parts
      // ひらきはじめる 1 枚で引っかからないように、一度ひらいた姿に描いてから、いまの姿に描き直す（画面に出るのは、いまの姿だけ）
      if (!last) return
      const now = last
      draw({ ...now, flat: 0, spread: HALF_OPEN })
      draw(now)
    },
    page: () => {
      const corners = [[HINGE, INSET], [HINGE + blockRight, INSET], [HINGE, H - INSET], [HINGE + blockRight, H - INSET]].map(([x, y]) => {
        const point = body.localToWorld(new Vector3(x - W / 2, y - H / 2, -blockHalf)).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
        return { x: ((point.x + 1) / 2) * frame.roomWidth, y: ((1 - point.y) / 2) * frame.roomHeight }
      })
      const xs = corners.map((p) => p.x)
      const ys = corners.map((p) => p.y)
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
    },
    ease: () => {
      if (sharp() <= 1) return
      ratio = Math.max(1, sharp() * 0.72)
      key.shadow.mapSize.set(1024, 1024)
      key.shadow.map?.dispose()
      key.shadow.map = null
      fit()
    },
    print: (picture, where) => {
      for (const map of spread?.print(picture, where) ?? []) renderer.initTexture(map)
    },
    deep: build.deep,
    dust: dust && reachDust(dust, touch),
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', lost)
      key.shadow.map?.dispose()
      drop()
    },
    release: async (wait) => {
      canvas.removeEventListener('webglcontextlost', lost)
      for (const item of made) { await wait(); item.dispose() }
      await wait()
      key.shadow.map?.dispose()
      renderer.dispose()
      await wait()
      renderer.forceContextLoss()
    },
  }
}
