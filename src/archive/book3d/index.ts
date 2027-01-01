import {
  AmbientLight, BackSide, BoxGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping,
  PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, SRGBColorSpace, Color, Vector3, WebGLRenderer,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import { reachDust } from '../bookDust'
import type { BookDust, CoverTouch } from '../bookDust'
import { bookBuild, FULL_THICKNESS } from '../bookHeft'
import { H, HINGE, W, loadRelief, loadSkin, paint } from './art'
import type { Field, Relief, Skin } from './art'
import { ridgeArt, ridgeRelief, ridgeSkin } from './ridge'
import { blockShape, boardShape, looseSheet, outline, PAGE_SWELL, ribbonShape, spineShape, stackSheets, threadShape } from './shape'
import type { Bend } from './shape'
import { createDust } from './dust'
import type { DustPart } from './dust'
import { bandCloth, colophonPage, endpaper, loose, pageEdges, softShadow, tornSheet } from './paper'
import type { Colophon, InkBand } from './paper'

// 立体の学びの書（WebGL）。金具・紋章・羽根・鱗は本当に盛り上がり、金具はまわりの明かりを映す。丸い背・ページの束・花布・しおりも形で作る。
// 手に取る・回す・ひらくの動きと、ボタンや奥付の画面は BookTurntable.tsx が受けもち、ここは「この姿勢で描く」だけを受けもつ。
// 本の厚みは、獲得したページの数で変わる（寸法は ../bookHeft.ts。薄い冊子から、厚い本まで）。
// ひらく演出（2 枚の絵の本）へ渡すときは、flat を 0→1 にすると、厚みが消えて元の表紙の絵にぴったり重なる。
// このファイルは three.js ごと別のファイル（dist/meguru/book3d-*.js）にして、学びの書の画面でだけ読みこむ（vite.config.ts の solidBook）。

export type SolidPose = { turn: number; tilt: number; open: number; x: number; y: number; scale: number; flat: number; /** 1＝光でできた本・0＝いつもの本。光は下から上へぬけていく */ glow?: number }
export type SolidFrame = { width: number; height: number; x: number; y: number; roomWidth: number; roomHeight: number }
export type SolidBookOptions = {
  canvas: HTMLCanvasElement
  cover: string
  back: string
  spine: string
  frontRelief: string
  backRelief: string
  spineRelief: string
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
  colophon: Colophon
  /** 表紙に積もったほこりの量（0〜1。../bookDust.ts の dustAmount）。0 なら、きれいな本 */
  dust?: number
  onLost: () => void
}
export type SolidBook = {
  resize: (frame: SolidFrame) => void
  draw: (pose: SolidPose) => void
  /** いちばん後ろのページ（奥付）の、画面の中の場所（canvas の左上から） */
  page: () => { x: number; y: number; width: number; height: number }
  /** 描くのが重い端末で、細かさを下げる */
  ease: () => void
  /** 表紙のほこりを、指でぬぐう（場所は canvas の左上からの px。積もっていない本では null） */
  dust: BookDust | null
  dispose: () => void
}

const INNER = 10           // 小口で、ページの束が表紙の絵の右はしから引っこんでいるぶん（深く引っこめると、置いた向きで表紙側の色が隠れて、4 色の割合が読めなくなる）
const USUAL_SHEETS = 128   // 紙の数をわたされないときの、いつもの本の紙の筋
const RIBBON_FROM = 10     // しおりは、紙がこの枚数になってから付く（数枚の冊子には、はさむところがない）
const LIFT = [0, 1.3, 3.3]  // 傷んだ本の表紙が、ふくらんだページに押されて浮く角度
const RAD = Math.PI / 180
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

/** 金具に映りこむ、まわりの明かり：夜の藍の部屋に、大きな窓あかりと、細いあかり */
function surroundings(renderer: WebGLRenderer): Texture {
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
  add(new PlaneGeometry(10, 1.4), lamp(2.6, 2.9, 3.6), [2, -9, 7])       // 下からの、青い照り返し
  add(new BoxGeometry(0.6, 0.6, 0.6), lamp(40, 36, 28), [3, 7.5, 10])    // 小さな、強い光（きらめき）
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0.03)
  generator.dispose()
  for (const item of made) item.dispose()
  return target.texture
}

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
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true })
  const gl = renderer.getContext()
  const chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(chip)) {
    renderer.dispose()
    renderer.forceContextLoss()
    throw new Error(`no GPU: ${chip}`)
  }
  const made: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(item: T): T => { made.push(item); return item }
  const sealImage = new Image()
  sealImage.src = options.colophon.seal
  let skins: [Skin, Skin, Skin]
  let reliefs: [Relief, Relief, Relief]
  let seal: HTMLImageElement | null
  try {
    const [cover, back, spine, front, rear, bent, stamp] = await Promise.all([
      loadSkin(options.cover), loadSkin(options.back, W - HINGE), loadSkin(options.spine, ridgePlan.width, (art) => ridgeSkin(art, ridgePlan)),
      loadRelief(options.frontRelief, worn, scars?.[0]), loadRelief(options.backRelief, worn, scars?.[1]), loadRelief(options.spineRelief, worn, scars?.[2], (art, clear) => ridgeRelief(art, ridgePlan, clear)),
      sealImage.decode().then(() => sealImage, () => null),
    ])
    skins = [cover, back, spine]
    reliefs = [front, rear, bent]
    seal = stamp
  } catch (error) {
    renderer.dispose()
    throw error
  }
  const [cover, back, spine] = skins
  for (const skin of skins) keep(skin.map)
  for (const relief of reliefs) { keep(relief.normal); keep(relief.surface) }

  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const environment = keep(surroundings(renderer))
  scene.environment = environment
  scene.environmentIntensity = worn ? 0.5 : 0.62
  const key = new DirectionalLight(0xfff5e6, worn ? 1.35 : 1.5)
  key.position.set(-620, 900, 1500)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -720, right: 720, top: 720, bottom: -720, near: 200, far: 3200 })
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

  const add = (parent: Group, geometry: BufferGeometry, material: Material, cast = true, receive = true) => {
    const mesh = new Mesh(keep(geometry), material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    parent.add(mesh)
    return mesh
  }
  // 金具の色は、絵に描かれた「かげの入った金」なので、映りこみのぶんだけ明るく持ち上げる
  // どの面も、glow のあいだは光の色になる（相棒が光って本に変わった、そのつづき）
  const shine = { glow: { value: 0 }, span: { value: 1 }, crisp: { value: 0 }, faint: { value: 0 } }
  const dust = options.dust ? createDust(options.dust, reliefs[0].height, worn) : null
  if (dust) keep(dust)
  const surface = <T extends MeshStandardMaterial>(material: T, kind: 'plain' | 'metal' | 'edge' = 'plain', part?: DustPart): T => {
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
        shader.uniforms.uCrisp = shine.crisp
        shader.uniforms.uFaint = shine.faint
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
      if (kind === 'metal') code = code.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(0.86)) * ${worn ? '1.1' : '1.25'}, metalnessFactor);`)
      shader.fragmentShader = code
      if (part) dust?.mix(shader, part)
    }
    material.customProgramCacheKey = () => (dust && part ? `${kind} ${part}` : kind)
    return material
  }
  const polish = <T extends MeshStandardMaterial>(material: T, part?: DustPart): T => surface(material, 'metal', part)
  const hide = (skin: Skin, relief: Relief, part?: DustPart) => polish(keep(new MeshPhysicalMaterial({
    map: skin.map, normalMap: relief.normal, metalnessMap: relief.surface, roughnessMap: relief.surface, metalness: 1, roughness: 1,
    clearcoat: worn ? 0 : 0.16, clearcoatRoughness: 0.42,
  })), part)
  const trim = (part?: DustPart) => polish(keep(new MeshStandardMaterial({ vertexColors: true, metalness: worn ? 0.45 : 0.7, roughness: worn ? 0.55 : 0.3 })), part)

  // 板の内側と、しおりの色：背の葉の色から
  const tone = spine.colour(ridgePlan.leaf.x, 470 - 110 * ridgePlan.leaf.tall).map((value) => Math.round(value * 255))
  const leather = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace).multiplyScalar(0.5)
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
  const { frontBoard, backBoard } = (() => {
    const front = new Group()
    const [count, rings] = options.fine ? [760, 140] : [580, 108]
    const edge = outline(cover.alpha, W, HINGE + 3, count)
    const shape = boardShape(edge, W, low(reliefs[0].height), cover.colour, BOARD, rings, warp(W, (x) => x - HINGE, 'bottom'))
    add(front, shape.face, hide(cover, reliefs[0], 'cover'))
    add(front, shape.rim, trim('rim'))
    add(front, shape.inside, surface(keep(new MeshStandardMaterial({ color: leather, roughness: 0.85 }))))
    // とじ目を軸に、少し浮かせられるように
    front.position.x = -HINGE
    const raised = new Group()
    raised.add(front)
    raised.position.set(HINGE, 0, DEEP / 2)
    // 裏表紙：裏から見て左が小口なので、背の側（右）の角を丸くする。形は左右を返して拾い、もどす
    const wide = W - HINGE
    const mirrored = { ...back.alpha, at: (x: number, y: number) => back.alpha.at(wide - x, y) }
    const traced = outline(mirrored, wide, 3, count).map((p) => ({ x: wide - p.x, y: p.y })).reverse()
    const rear = boardShape(traced, wide, low(reliefs[1].height), back.colour, BOARD, rings, warp(W, (x) => wide - x, 'top'))
    const flip = new Group()
    add(flip, rear.face, hide(back, reliefs[1]))
    add(flip, rear.rim, trim())
    add(flip, rear.inside, surface(keep(new MeshStandardMaterial({ color: leather, roughness: 0.85 }))))
    // 見返しの紙
    const paper = surface(keep(new MeshStandardMaterial({ map: keep(paint(endpaper(worn))), roughness: 0.92, side: DoubleSide })))
    const sheet = new PlaneGeometry(wide - 22, H - 38, 20, 24)
    const bent = warp(W, (x) => wide - x, 'top')
    if (bent) {
      // 裏返して置くので、左右と前後を返して、板の反りにそわせる
      const place = sheet.attributes.position
      for (let i = 0; i < place.count; i += 1) place.setZ(i, -bent(wide / 2 + 4 - place.getX(i), H / 2 - place.getY(i)))
      sheet.computeVertexNormals()
    }
    const lining = add(flip, sheet, paper, false)
    lining.position.set(wide / 2 + 4, H / 2, -BOARD - 0.8)
    lining.rotation.y = Math.PI
    // 絵の右はし（背の側）を、とじ目に合わせて裏返す
    flip.rotation.y = Math.PI
    flip.position.set(wide, 0, 0)
    const hinged = new Group()
    hinged.add(flip)
    hinged.position.set(HINGE, 0, -DEEP / 2)
    return { frontBoard: raised, backBoard: hinged }
  })()
  solid.add(frontBoard, backBoard)

  // 背
  const spineGroup = new Group()
  // ひどく傷んだ背は、上下のはしがちぎれて、中の花布がのぞく
  const ragged = (k: number, end: 0 | 1) => Math.max(0, (end ? 13 : 22) * Math.exp(-(((k - (end ? 0.3 : 0.62)) / 0.17) ** 2)) + 4 * Math.sin(k * 37 + end * 2) * Math.sin(k * 11) + 2.4 * Math.sin(k * 83))
  const leatherBack = spineShape(ridge, reliefs[2].height, ridgePlan.width, build.rise, wear > 1 ? ragged : undefined)
  add(spineGroup, leatherBack.shell, hide(spine, reliefs[2], 'spine'))
  add(spineGroup, leatherBack.lining, surface(keep(new MeshStandardMaterial({ map: spine.map, metalness: 0.5, roughness: 0.5, side: DoubleSide }))))
  spineGroup.position.x = HINGE + 2
  solid.add(spineGroup)

  // ページの束：紙 1 枚が、獲得したページ 1 枚
  const blockHalf = build.half * W
  const blockRight = W - INNER - HINGE
  const count = options.sheets ?? USUAL_SHEETS
  const stack = stackSheets(count, blockHalf * 2)
  const block = blockShape({ strip: ridge.strip, bulge: ridge.bulge * 0.72, half: blockHalf }, blockRight, 5 * slim, INSET, wear, stack)
  const edges = keep(paint(pageEdges(options.inks, stack, wear, blockHalf * 2)))
  const edgeMaterial = surface(keep(new MeshStandardMaterial({ map: edges, bumpMap: edges, bumpScale: [3, 5, 8][wear], roughness: 0.74 })), 'edge', 'head')
  const pages = new Group()
  add(pages, block.fore, edgeMaterial)
  add(pages, block.top, edgeMaterial)
  add(pages, block.bottom, edgeMaterial)
  const gold = worn ? '#8c6f3f' : '#d9ab54'
  const cloth = keep(paint(bandCloth(`rgb(${tone.map((value) => Math.round(value * 0.82)).join()})`, gold)))
  cloth.wrapS = 1000
  const clothMaterial = surface(keep(new MeshStandardMaterial({ map: cloth, roughness: 0.8 })))
  for (const band of [block.bandTop, block.bandBottom]) if (band) add(pages, band, clothMaterial, false)
  await document.fonts?.ready
  const colophon = keep(paint(colophonPage(options.colophon, worn, seal)))
  add(pages, block.back, surface(keep(new MeshStandardMaterial({ map: colophon, roughness: 0.95 }))), false)
  pages.position.x = HINGE
  solid.add(pages)
  // とじ目がゆるんで、束からはみ出したページ。[厚みの中の場所（0＝裏・1＝表）, 右へ, 上へ, かたむき, めくれ, 紙が何枚になったらはみ出すか]
  const slipped = new Group()
  const slips = [[], [[0.9, 8, 7, 0.7, 9, 6], [0.22, 13, -5, -0.7, -6, 20]], [[0.97, 11, 14, 1.5, 30, 3], [0.72, 15, -8, -1.9, 16, 15], [0.5, 9, 18, 2.6, 10, 25], [0.24, 26, -11, -2.3, -20, 8], [0.07, 22, 9, 1.5, -12, 40]]][wear].filter(([, , , , , from]) => count >= from)
  const sheets = slips.length ? [3, 8].map((seed) => surface(keep(new MeshStandardMaterial({ map: keep(paint(tornSheet(seed, wear))), alphaTest: 0.5, roughness: 0.92, side: DoubleSide })))) : []
  slips.forEach(([place, right, up, lean, curl], i) => {
    // 束の中の、その紙の線のところから出す（線の数は、ページの数のまま）
    const line = stack[Math.round((1 - place) * (count - 1))]
    const at = 1 - (line.from + line.to) / 2
    const page = add(slipped, looseSheet(blockRight - 6, H - INSET * 2 - 6, curl * thinner(0.35), i), sheets[i % sheets.length])
    page.position.set(right, INSET + 3 + up, -blockHalf + 2 * blockHalf * at * (1 + PAGE_SWELL[wear] * 0.5))
    // 小口に向かって束がふくらむぶん、紙も手前へ開く
    page.rotation.set(0, -Math.atan((2 * blockHalf * at * PAGE_SWELL[wear] * 0.5) / blockRight), lean * RAD)
  })
  slipped.position.x = HINGE
  solid.add(slipped)

  // しおり
  const ribbonColour = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace)
  const hsl = ribbonColour.getHSL({ h: 0, s: 0, l: 0 })
  ribbonColour.setHSL(hsl.h, Math.min(0.8, hsl.s * 1.25 + 0.05), Math.min(0.42, Math.max(0.16, hsl.l * 0.72)))
  const ribbon = add(solid, ribbonShape([20, 19, 15][wear] * thinner(0.45), [100, 84, 58][wear] * thinner(0.6), wear > 1 ? 1 : 0), surface(keep(new MeshPhysicalMaterial({ color: ribbonColour, roughness: 0.46, sheen: worn ? 0 : 0.7, sheenRoughness: 0.4, sheenColor: new Color(0xfff0dc), side: DoubleSide }))))
  ribbon.position.set(HINGE + 168, INSET + 1, -8 * slim)
  const marked = count >= RIBBON_FROM
  // ほつれた糸：しおりの先と、背の下のとじ糸
  const threads = new Group()
  if (wear) {
    const yarn = surface(keep(new MeshStandardMaterial({ color: ribbonColour.clone().lerp(new Color(0xb89a6a), 0.35), roughness: 0.9 })))
    const twine = surface(keep(new MeshStandardMaterial({ color: 0xc9b083, roughness: 0.95 })))
    const strands: [number, number, number, number, number, Material][] = wear > 1
      ? [[HINGE + 163, -36, -8, 44, -9, yarn], [HINGE + 169, -40, -7, 58, 12, yarn], [HINGE + 174, -34, -9, 36, 17, yarn], [HINGE - 34, 12, 12, 74, -16, twine], [HINGE - 26, 12, -6, 52, 9, twine], [HINGE - 40, 14, 30, 38, -7, twine]]
      : [[HINGE + 164, -60, -8, 26, -5, yarn], [HINGE + 172, -62, -7, 20, 7, yarn]]
    strands.filter(([, , , , , material]) => marked || material !== yarn).forEach(([x, y, z, long, lean, material], i) => add(threads, threadShape(long * thinner(0.6), lean, i + 1), material).position.set(x, y * (y < 0 ? thinner(0.6) : 1), z * slim))
    solid.add(threads)
  }

  // 元の表紙の絵（ひらく演出へ渡すときに、立体の上へ重ねる）
  const art = keep(await flatCover(options.cover))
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
  let ratio = Math.min(2, window.devicePixelRatio || 1)
  if (dust) world.add(dust.points)
  let last: SolidPose | null = null
  const lost = (event: Event) => { event.preventDefault(); options.onLost() }
  canvas.addEventListener('webglcontextlost', lost)

  const aim = (pose: SolidPose) => {
    // 本の絵の面（z=0）では、画面の 1px がそのまま 1px。遠近は、本の幅の 4 倍はなれたところから見た強さ
    const far = frame.width * 4
    const near = far * 0.4
    const k = near / far / pose.scale
    const cx = frame.x + pose.x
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

  const draw = (pose: SolidPose) => {
    last = { ...pose }
    aim(pose)
    const size = frame.width / W
    shine.glow.value = pose.glow ?? 0
    shine.span.value = frame.height * pose.scale * 1.12
    shine.crisp.value = smooth(1.3, 2.2, ((blockHalf * 2) / Math.max(1, count)) * size * pose.scale * ratio)
    shine.faint.value = [0.75, 0.4, 0.28][wear] * loose(count) ** 2 * (1 - shine.crisp.value)
    const press = 1 - 0.97 * smooth(0.55, 1, pose.flat)
    world.scale.setScalar(size)
    body.rotation.set(-pose.tilt * RAD, pose.turn * RAD, 0)
    body.scale.set(1, 1, press)
    // 本は、表紙の面が z=0 に来るように置く（正面を向いたとき、表紙の絵が画面の大きさのまま見える）
    body.position.z = (-DEEP / 2) * press
    // 傷んだ本の表紙は、少し浮いている。ひらく演出へ渡すときは、元の絵に重なるように閉じる。
    // ふくらんだページと、はみ出してめくれた紙は、表紙を突きぬけないように、いっしょにしまう
    const calm = 1 - smooth(0, 0.6, pose.flat)
    frontBoard.rotation.y = -lift * calm * RAD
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
    ground.position.set(0, -H / 2 - 98, -DEEP / 2)
    ground.rotation.set(-Math.PI / 2, pose.turn * RAD, 0)
    shadowMaterial.opacity = 0.9 * (1 - 0.5 * Math.min(1, Math.abs(pose.tilt) / 46)) * (1 - pose.flat) * (1 - 0.8 * (pose.glow ?? 0))
    ground.visible = pose.flat < 0.999
    if (dust) {
      world.updateMatrixWorld()
      dust.settle(board.matrixWorld, world.matrixWorld, size * pose.scale, ratio, pose.flat)
    }
    renderer.render(scene, camera)
  }

  // 大きさや細かさを変えると、描いた絵は消えるので、すぐに描き直す
  const fit = () => {
    renderer.setPixelRatio(ratio)
    renderer.setSize(frame.roomWidth, frame.roomHeight, false)
    if (last) draw(last)
  }

  // はじめの 1 枚で引っかからないように、描く準備を済ませてから渡す
  try { await renderer.compileAsync(scene, camera) } catch { /* 準備できなくても、描くときに用意される */ }

  return {
    resize: (next) => {
      frame = next
      fit()
    },
    draw,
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
      if (ratio <= 1) return
      ratio = Math.max(1, ratio * 0.72)
      key.shadow.mapSize.set(1024, 1024)
      key.shadow.map?.dispose()
      key.shadow.map = null
      fit()
    },
    dust: dust && reachDust(dust, touch),
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', lost)
      for (const item of made) item.dispose()
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

async function flatCover(url: string): Promise<Texture> {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d')?.drawImage(image, 0, 0)
  const texture = paint(canvas)
  texture.premultiplyAlpha = true
  return texture
}
