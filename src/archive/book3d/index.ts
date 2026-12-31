import {
  AmbientLight, BackSide, BoxGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping,
  PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Color, Vector3, WebGLRenderer,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import { H, HINGE, W, loadRelief, loadSkin, paint } from './art'
import type { Relief, Skin } from './art'
import { blockShape, boardShape, outline, ribbonShape, spineShape } from './shape'
import { bandCloth, colophonPage, endpaper, pageEdges, softShadow } from './paper'
import type { Colophon, InkBand } from './paper'

// 立体の学びの書（WebGL）。金具・紋章・羽根・鱗は本当に盛り上がり、金具はまわりの明かりを映す。丸い背・ページの束・花布・しおりも形で作る。
// 手に取る・回す・ひらくの動きと、ボタンや奥付の画面は BookTurntable.tsx が受けもち、ここは「この姿勢で描く」だけを受けもつ。
// ひらく演出（2 枚の絵の本）へ渡すときは、flat を 0→1 にすると、厚みが消えて元の表紙の絵にぴったり重なる。
// このファイルは three.js ごと別のファイル（dist/meguru/book3d-*.js）にして、学びの書の画面でだけ読みこむ（vite.config.ts の solidBook）。

export type SolidPose = { turn: number; tilt: number; open: number; x: number; y: number; scale: number; flat: number }
export type SolidFrame = { width: number; height: number; x: number; y: number; roomWidth: number; roomHeight: number }
export type SolidBookOptions = {
  canvas: HTMLCanvasElement
  cover: string
  back: string
  spine: string
  frontRelief: string
  backRelief: string
  spineRelief: string
  worn: boolean
  /** 形を細かくする（大きく見える画面） */
  fine: boolean
  inks: InkBand[]
  colophon: Colophon
  onLost: () => void
}
export type SolidBook = {
  resize: (frame: SolidFrame) => void
  draw: (pose: SolidPose) => void
  /** いちばん後ろのページ（奥付）の、画面の中の場所（canvas の左上から） */
  page: () => { x: number; y: number; width: number; height: number }
  /** 描くのが重い端末で、細かさを下げる */
  ease: () => void
  dispose: () => void
}

const DEEP = 0.23 * W      // 本の厚み
const BOARD = 17           // 表紙の板の厚み
const INSET = 18           // 板から、ページの束が引っこんでいるぶん（天・地）
const INNER = 10           // 同じく小口（深く引っこめると、置いた向きで表紙側の色が隠れて、4 色の割合が読めなくなる）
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
  const { canvas, worn } = options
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
    const [cover, back, spine, front, rear, ridge, stamp] = await Promise.all([
      loadSkin(options.cover), loadSkin(options.back, W - HINGE), loadSkin(options.spine, 258),
      loadRelief(options.frontRelief, worn), loadRelief(options.backRelief, worn), loadRelief(options.spineRelief, worn),
      sealImage.decode().then(() => sealImage, () => null),
    ])
    skins = [cover, back, spine]
    reliefs = [front, rear, ridge]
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
  const polish = <T extends MeshStandardMaterial>(material: T): T => {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(0.86)) * ${worn ? '1.1' : '1.25'}, metalnessFactor);`)
    }
    return material
  }
  const hide = (skin: Skin, relief: Relief) => polish(keep(new MeshPhysicalMaterial({
    map: skin.map, normalMap: relief.normal, metalnessMap: relief.surface, roughnessMap: relief.surface, metalness: 1, roughness: 1,
    clearcoat: worn ? 0 : 0.16, clearcoatRoughness: 0.42,
  })))
  const trim = polish(keep(new MeshStandardMaterial({ vertexColors: true, metalness: worn ? 0.45 : 0.7, roughness: worn ? 0.55 : 0.3 })))

  // 板の内側と、しおりの色：背の地の色から
  const tone = spine.colour(129, 360).map((value) => Math.round(value * 255))
  const leather = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace).multiplyScalar(0.5)
  // 表紙・裏表紙
  const { frontBoard, backBoard } = (() => {
    const front = new Group()
    const [count, rings] = options.fine ? [760, 140] : [580, 108]
    const edge = outline(cover.alpha, W, HINGE + 3, count)
    const shape = boardShape(edge, W, reliefs[0].height, cover.colour, BOARD, rings)
    add(front, shape.face, hide(cover, reliefs[0]))
    add(front, shape.rim, trim)
    add(front, shape.inside, keep(new MeshStandardMaterial({ color: leather, roughness: 0.85 })))
    front.position.z = DEEP / 2
    // 裏表紙：裏から見て左が小口なので、背の側（右）の角を丸くする。形は左右を返して拾い、もどす
    const wide = W - HINGE
    const mirrored = { ...back.alpha, at: (x: number, y: number) => back.alpha.at(wide - x, y) }
    const traced = outline(mirrored, wide, 3, count).map((p) => ({ x: wide - p.x, y: p.y })).reverse()
    const rear = boardShape(traced, wide, reliefs[1].height, back.colour, BOARD, rings)
    const flip = new Group()
    add(flip, rear.face, hide(back, reliefs[1]))
    add(flip, rear.rim, trim)
    add(flip, rear.inside, keep(new MeshStandardMaterial({ color: leather, roughness: 0.85 })))
    // 見返しの紙
    const paper = keep(new MeshStandardMaterial({ map: keep(paint(endpaper(worn))), roughness: 0.92, side: DoubleSide }))
    const lining = add(flip, new PlaneGeometry(wide - 22, H - 38), paper, false)
    lining.position.set(wide / 2 + 4, H / 2, -BOARD - 0.8)
    lining.rotation.y = Math.PI
    // 絵の右はし（背の側）を、とじ目に合わせて裏返す
    flip.rotation.y = Math.PI
    flip.position.set(wide, 0, 0)
    const hinged = new Group()
    hinged.add(flip)
    hinged.position.set(HINGE, 0, -DEEP / 2)
    return { frontBoard: front, backBoard: hinged }
  })()
  solid.add(frontBoard, backBoard)

  // 背
  const spineGroup = new Group()
  const bulge = HINGE - 9
  const half = DEEP / 2 - 3
  const ridge = spineShape(bulge, half, reliefs[2].height, 258)
  add(spineGroup, ridge.shell, hide(spine, reliefs[2]))
  add(spineGroup, ridge.lining, keep(new MeshStandardMaterial({ map: spine.map, metalness: 0.5, roughness: 0.5, side: DoubleSide })))
  spineGroup.position.x = HINGE + 2
  solid.add(spineGroup)

  // ページの束
  const blockHalf = DEEP / 2 - BOARD - 0.6
  const blockRight = W - INNER - HINGE
  const block = blockShape(bulge * 0.72, blockHalf, blockRight, 5, INSET)
  const edges = keep(paint(pageEdges(options.inks, worn)))
  const edgeMaterial = keep(new MeshStandardMaterial({ map: edges, bumpMap: edges, bumpScale: worn ? 5 : 3, roughness: 0.74 }))
  const pages = new Group()
  add(pages, block.fore, edgeMaterial)
  add(pages, block.top, edgeMaterial)
  add(pages, block.bottom, edgeMaterial)
  const gold = worn ? '#8c6f3f' : '#d9ab54'
  const cloth = keep(paint(bandCloth(`rgb(${tone.map((value) => Math.round(value * 0.82)).join()})`, gold)))
  cloth.wrapS = 1000
  const clothMaterial = keep(new MeshStandardMaterial({ map: cloth, roughness: 0.8 }))
  add(pages, block.bandTop, clothMaterial, false)
  add(pages, block.bandBottom, clothMaterial, false)
  await document.fonts?.ready
  const colophon = keep(paint(colophonPage(options.colophon, worn, seal)))
  add(pages, block.back, keep(new MeshStandardMaterial({ map: colophon, roughness: 0.95 })), false)
  pages.position.x = HINGE
  solid.add(pages)

  // しおり
  const ribbonColour = new Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, SRGBColorSpace)
  const hsl = ribbonColour.getHSL({ h: 0, s: 0, l: 0 })
  ribbonColour.setHSL(hsl.h, Math.min(0.8, hsl.s * 1.25 + 0.05), Math.min(0.42, Math.max(0.16, hsl.l * 0.72)))
  const ribbon = add(solid, ribbonShape(20, 100), keep(new MeshPhysicalMaterial({ color: ribbonColour, roughness: 0.46, sheen: worn ? 0 : 0.7, sheenRoughness: 0.4, sheenColor: new Color(0xfff0dc), side: DoubleSide })))
  ribbon.position.set(HINGE + 168, INSET + 1, -8)

  // 元の表紙の絵（ひらく演出へ渡すときに、立体の上へ重ねる）
  const art = keep(await flatCover(options.cover))
  const flatMaterial = keep(new MeshBasicMaterial({ map: art, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }))
  const picture = add(body, new PlaneGeometry(W, H), flatMaterial, false, false)
  picture.position.z = DEEP / 2
  picture.renderOrder = 10

  // 本の下の影
  const shade = keep(paint(softShadow(0.72, 0.36)))
  const shadowMaterial = keep(new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 }))
  const ground = add(world, new PlaneGeometry(W * 1.24, DEEP * 2.5), shadowMaterial, false, false)
  ground.rotation.order = 'YXZ'
  ground.renderOrder = -1

  const camera = new PerspectiveCamera()
  camera.matrixAutoUpdate = false
  let frame: SolidFrame = { width: 1, height: 1, x: 0, y: 0, roomWidth: 1, roomHeight: 1 }
  let ratio = Math.min(2, window.devicePixelRatio || 1)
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
  const draw = (pose: SolidPose) => {
    last = { ...pose }
    aim(pose)
    const size = frame.width / W
    const press = 1 - 0.97 * smooth(0.55, 1, pose.flat)
    world.scale.setScalar(size)
    body.rotation.set(-pose.tilt * RAD, pose.turn * RAD, 0)
    body.scale.set(1, 1, press)
    // 本は、表紙の面が z=0 に来るように置く（正面を向いたとき、表紙の絵が画面の大きさのまま見える）
    body.position.z = (-DEEP / 2) * press
    backBoard.rotation.y = pose.open * 168 * RAD
    // 裏表紙が真横をこえてひらくと、背は板のかげに隠れる
    const cover3d = pose.flat < 0.999
    solid.visible = cover3d
    flatMaterial.opacity = smooth(0.72, 0.98, pose.flat)
    picture.visible = pose.flat > 0.7
    ribbon.scale.y = 1 - smooth(0, 0.6, pose.flat)
    ribbon.visible = pose.flat < 0.6
    ground.position.set(0, -H / 2 - 98, -DEEP / 2)
    ground.rotation.set(-Math.PI / 2, pose.turn * RAD, 0)
    shadowMaterial.opacity = 0.9 * (1 - 0.5 * Math.min(1, Math.abs(pose.tilt) / 46)) * (1 - pose.flat)
    ground.visible = pose.flat < 0.999
    renderer.render(scene, camera)
  }

  // はじめの 1 枚で引っかからないように、描く準備を済ませてから渡す
  try { await renderer.compileAsync(scene, camera) } catch { /* 準備できなくても、描くときに用意される */ }

  return {
    resize: (next) => {
      frame = next
      renderer.setPixelRatio(ratio)
      renderer.setSize(next.roomWidth, next.roomHeight, false)
      if (last) draw(last)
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
      renderer.setPixelRatio(ratio)
      renderer.setSize(frame.roomWidth, frame.roomHeight, false)
    },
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
