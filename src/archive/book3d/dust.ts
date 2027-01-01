import { BufferAttribute, BufferGeometry, Color, DataTexture, LinearFilter, MirroredRepeatWrapping, Points, RedFormat, ShaderMaterial, SRGBColorSpace, UnsignedByteType, Vector2, Vector3 } from 'three'
import type { Matrix4, Texture } from 'three'
import { DUST_COLUMNS, DUST_ROWS, DUST_UNIT, dustDice, dustLint, layDust, mottle } from '../bookDust'
import type { DustCoat } from '../bookDust'
import { H, HINGE, W, paint } from './art'
import type { Field } from './art'

// 立体の学びの書のほこり。表紙の厚みの絵（../bookDust.ts）を、革と金具の光の計算にまぜる：
// 絵の色は灰みのベージュへ近づき、金具のつやは消え、くぼみには厚く残る。指でなぞると、下の色とつやがそのまま出てくる。
// 舞い落ちる粒と、本をひらくときにふわりと飛ぶほこりも、ここで描く。

/** ほこりの積もるところ：表紙の面・表紙のふち・背（表から見える側だけ）・ページの束の天 */
export type DustPart = 'cover' | 'rim' | 'spine' | 'head'

const GREY = new Color().setRGB(0.59, 0.572, 0.535, SRGBColorSpace)
// 傷んだ本の、くすんだ茶色の革の上では、明るめに（同じくらいの明るさだと、色あせた本にしか見えず、なぞった跡もわからない）
const GREY_ON_WORN = new Color().setRGB(0.69, 0.672, 0.632, SRGBColorSpace)
const PALE = new Color().setRGB(0.86, 0.845, 0.81, SRGBColorSpace)
const DARK = new Color().setRGB(0.34, 0.32, 0.3, SRGBColorSpace)

/** 表紙の絵の中の場所（0〜1。y は下向き）と、ほこりが積もる向きかどうか */
const PLACE: Record<DustPart, string> = {
  cover: `vec3(position.x / ${W}.0, 1.0 - position.y / ${H}.0, 1.0)`,
  rim: `vec3(position.x / ${W}.0, 1.0 - position.y / ${H}.0, min(1.0, smoothstep(0.05, 0.9, normal.z) + 0.3 * smoothstep(0.2, 0.9, normal.y)))`,
  spine: `vec3((position.x + ${HINGE + 2}.0) / ${W}.0, 1.0 - position.y / ${H}.0, smoothstep(0.12, 0.92, normal.z))`,
  head: `vec3((position.x + ${HINGE}.0) / ${W}.0, 0.5 + position.z / ${H}.0, 0.42 * smoothstep(0.4, 0.9, normal.y))`,
}

type Shader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }
type Mote = { x: number; y: number; z: number; vx: number; vy: number; vz: number; /** 飛びたつまで（秒） */ wait: number; age: number; life: number; size: number; grow: number; alpha: number; drag: number; fall: number; phase: number; soft: number }

const MOST = 460      // いちどに飛ぶ粒の数

/** 飛んでいる粒：1 つずつの点（soft 0）と、ぼんやりした小さな雲（soft 1） */
function flyingMotes() {
  const geometry = new BufferGeometry()
  const place = new BufferAttribute(new Float32Array(MOST * 3), 3)
  const look = new BufferAttribute(new Float32Array(MOST * 4), 4)
  geometry.setAttribute('position', place)
  geometry.setAttribute('look', look)
  const cloud = document.createElement('canvas')
  cloud.width = 64
  cloud.height = 64
  const context = cloud.getContext('2d')
  if (!context) throw new Error('canvas')
  const sheet = context.createImageData(64, 64)
  const [big, small] = [mottle(61), mottle(62)]
  for (let n = 0; n < 4096; n += 1) sheet.data.set([0, 0, 0].map(() => 255 * (0.62 * big((n % 64) / 16, Math.floor(n / 64) / 16) + 0.38 * small((n % 64) / 6.4, Math.floor(n / 64) / 6.4))).concat(255), n * 4)
  context.putImageData(sheet, 0, 0)
  const smoke = paint(cloud, false)
  // 1 つずつの雲で、ちがうところを切りとって使う
  smoke.wrapS = MirroredRepeatWrapping
  smoke.wrapT = MirroredRepeatWrapping
  const uniforms = { uPixel: { value: 1 }, uShow: { value: 1 }, uSmoke: { value: smoke }, uColour: { value: new Vector3(0.80, 0.775, 0.73) } }
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: `attribute vec4 look; uniform float uPixel; varying vec4 vLook;
      void main() {
        vLook = look;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // 雲は、まっすぐ前を向いた 1 枚の絵なので、ななめの表紙にめりこんで、まっすぐな切れ目が見えてしまう。いつも本の手前に描く
        if (look.w > 0.5) gl_Position.z = -0.99 * gl_Position.w;
        gl_PointSize = max(1.0, look.x * uPixel);
      }`,
    fragmentShader: `uniform sampler2D uSmoke; uniform vec3 uColour; uniform float uShow; varying vec4 vLook;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float off = length(p);
        float c = cos(vLook.z), s = sin(vLook.z);
        float wisp = texture2D(uSmoke, (mat2(c, s, -s, c) * p) * 0.24 + vLook.z).r;
        float body = vLook.w > 0.5 ? smoothstep(1.0, 0.1, off) * smoothstep(0.24, 0.72, wisp) : smoothstep(1.0, 0.5, off);
        gl_FragColor = vec4(uColour * (vLook.w > 0.5 ? 0.92 : 1.06), body * vLook.y * uShow);
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 8
  // まだ 1 粒もないけれど、本のはじめの 1 枚といっしょに描いておく（描く用意は、はじめて描くときに行われ、なぞりはじめた指が引っかかる）
  geometry.setDrawRange(0, 0)
  let motes: Mote[] = []
  return {
    points, uniforms,
    flying: () => motes.length > 0,
    add: (mote: Mote) => { if (motes.length < MOST) motes.push(mote) },
    step: (seconds: number) => {
      let shown = 0
      motes = motes.filter((mote) => mote.age < mote.life)
      for (const mote of motes) {
        if (mote.wait > 0) { mote.wait -= seconds; continue }
        mote.age += seconds
        const slow = Math.exp(-mote.drag * seconds)
        mote.vx *= slow
        mote.vz *= slow
        // 落ちる速さは、すぐに一定になる（空気に支えられて、ゆっくり落ちる）
        mote.vy = -mote.fall + (mote.vy + mote.fall) * slow
        mote.x += (mote.vx + mote.fall * 0.34 * Math.sin(mote.age * 3.1 + mote.phase)) * seconds
        mote.y += mote.vy * seconds
        mote.z += mote.vz * seconds
        const k = Math.min(1, mote.age / mote.life)
        place.setXYZ(shown, mote.x, mote.y, mote.z)
        look.setXYZW(shown, mote.size * (1 + mote.grow * (1 - (1 - k) ** 2)), mote.alpha * Math.min(1, mote.age / 0.06) * (1 - k) ** (mote.soft ? 1.5 : 0.8), mote.phase, mote.soft)
        shown += 1
      }
      geometry.setDrawRange(0, shown)
      place.needsUpdate = true
      look.needsUpdate = true
      points.visible = shown > 0
    },
    dispose: () => { geometry.dispose(); material.dispose(); smoke.dispose() },
  }
}

export type DustLayer = DustCoat & {
  /** 面の光の計算に、ほこりをまぜる */
  mix: (shader: Shader, part: DustPart) => void
  points: Points
  /** 描く前に：表紙の板の向き・表紙の絵の 1px が画面の何 px か・画面の細かさ・渡しぐあい（1 で、ほこりは何も残らない） */
  settle: (board: Matrix4, world: Matrix4, pixel: number, ratio: number, flat: number) => void
  dispose: () => void
}

export function createDust(amount: number, relief: Field, worn: boolean): DustLayer {
  const bed = layDust((x, y) => relief.at(x, y))
  const depth: Texture = new DataTexture(bed.depth, DUST_COLUMNS, DUST_ROWS, RedFormat, UnsignedByteType)
  depth.minFilter = LinearFilter
  depth.magFilter = LinearFilter
  depth.needsUpdate = true
  const lint = paint(dustLint(amount, bed.snag), false)
  lint.flipY = false
  const motes = flyingMotes()
  const random = dustDice(91)
  const between = (low: number, high: number) => low + (high - low) * random()
  const uniforms = {
    uDust: { value: depth }, uLint: { value: lint }, uDustAmount: { value: amount }, uDustGrey: { value: worn ? GREY_ON_WORN : GREY }, uDustPale: { value: PALE }, uDustDark: { value: DARK },
    uDustCell: { value: new Vector2(1 / DUST_COLUMNS, 1 / DUST_ROWS) },
    // 払われたところ：まん中（表紙の絵の中の場所）と、ひろがった大きさ（表紙の高さを 1 として）
    uPuff: { value: new Vector3(0.5, 0.5, 0) },
    // 残っている濃さ（1＝そのまま・0＝ない）
    uDustKeep: { value: 1 },
  }
  const mix: DustLayer['mix'] = (shader, part) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDust;\nvarying vec3 vDustRight;\nvarying vec3 vDustDown;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vDust = ${PLACE[part]};
      vDustRight = normalMatrix * vec3(1.0, 0.0, 0.0);
      vDustDown = normalMatrix * vec3(0.0, -1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform sampler2D uDust;
      uniform sampler2D uLint;
      uniform float uDustAmount;
      uniform vec3 uDustGrey;
      uniform vec3 uDustPale;
      uniform vec3 uDustDark;
      uniform vec2 uDustCell;
      uniform vec3 uPuff;
      uniform float uDustKeep;
      varying vec3 vDust;
      varying vec3 vDustRight;
      varying vec3 vDustDown;
      float dustDepth(vec2 at) { return ${part === 'head' ? '0.8' : `texture2D(uDust, at).r * ${(255 / DUST_UNIT).toFixed(3)}`}; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float dusty = 0.0;
      {
        vec2 at = vDust.xy;
        float lay = dustDepth(at);
        vec2 slope = vec2(dustDepth(at + vec2(uDustCell.x, 0.0)), dustDepth(at + vec2(0.0, uDustCell.y))) - lay;
        vec3 lint = texture2D(uLint, at).rgb;
        float here = vDust.z * uDustKeep;
        if (uPuff.z > 0.0) {
          // 払われた輪のふちでは、ほこりが吹きよせられて、いったん厚くなる
          float far = length((at - uPuff.xy) * vec2(${(W / H).toFixed(4)}, 1.0)) + 0.07 * lay * lint.r - uPuff.z;
          here *= smoothstep(-0.2, 0.0, far) * (1.0 + 0.9 * exp(-far * far / 0.012));
        }
        lay *= here;
        float facing = abs(dot(nonPerturbedNormal, normalize(vViewPosition)));
        // 飾りの急なへりからは、すべり落ちる（金のふちだけが、うっすら光って残る）
        float level = smoothstep(0.4, 0.86, dot(normal, nonPerturbedNormal));
        float thin = lay * uDustAmount * (0.3 + 0.7 * level);
        // うすいところは、細かい粒がまばらに残って見える
        float grain = mix(1.0, mix(smoothstep(0.34, 0.74, lint.r) * 1.9, 0.45 + 1.1 * lint.r, smoothstep(0.05, 0.42, thin)), level);
        // ななめから見るほど、ほこりの層は厚く見える
        float veil = 1.0 - exp(-thin / (0.42 + 0.58 * facing) * grain * 0.92);
        // 糸くずと、大きめの粒：明るいものと、暗いもの。すぐ下に、かすかなかげ
        float held = smoothstep(0.05, 0.16, lay);
        float thread = lint.g * held;
        vec3 fluff = mix(uDustDark, uDustPale, lint.b / max(lint.g, 0.004));
        float below = texture2D(uLint, at - vec2(${(1.3 / W).toFixed(6)}, ${(1.7 / H).toFixed(6)})).g * held;
        vec3 grey = uDustGrey * (0.87 + 0.26 * lint.r + 0.36 * smoothstep(1.25, 2.1, lay)) * (1.0 - 0.3 * below);
        dusty = max(veil, max(thread * 0.8, below * 0.3));
        // 粒は、下の革に小さなかげも落とす。それが目に入るのは、明るい革の上だけなので、白っぽい表紙ほど、くすんで見える
        float bright = smoothstep(0.1, 0.5, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
        diffuseColor.rgb *= 1.0 - 0.56 * dusty * bright * (1.0 - metalnessFactor);
        // 金具の絵は、映りこみのぶんだけ明るく持ち上げてある。つやが消えると、その色だけが残って、だいだい色に見えるので、しずんだ金にする。ほこりも、少し濃く見せる
        float matte = min(1.0, dusty * 1.6) * metalnessFactor;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), 0.5 * matte) * (1.0 - 0.42 * matte);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(grey, fluff, thread * 0.85), mix(dusty, 1.0 - pow(1.0 - dusty, 1.8), metalnessFactor));
        // つやは、色よりも先に消える
        metalnessFactor *= 1.0 - min(1.0, dusty * 1.15);
        roughnessFactor = mix(roughnessFactor, 1.0, min(1.0, dusty * 2.2));
        // 厚いところは、下の凹凸をなだらかにうめる。指のわきに寄せられた山には、光とかげがつく
        normal = normalize(mix(normal, nonPerturbedNormal, 0.45 * veil) - (vDustRight * slope.x + vDustDown * slope.y) * uDustAmount * here * smoothstep(1.2, 1.9, lay) * 0.42);
      }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1.0 - min(1.0, dusty * 1.5);
      #endif`)
  }

  let board: Matrix4 | null = null
  let inverse: Matrix4 | null = null
  let owed = 0                 // まだ粒にしていない、取れたほこり
  let puffing: { speed: number; end: number } | null = null
  let fading = 0               // 薄れる速さ（1 秒あたり）
  let faded = 1
  const spot = new Vector3()
  /** 表紙の絵の中の場所 → 本ぜんたいの座標（粒は、本が回っても、いっしょには回らない） */
  const lift = (x: number, y: number, above: number) => {
    spot.set(x, H - y, relief.at(x, y) + above)
    if (board && inverse) spot.applyMatrix4(board).applyMatrix4(inverse)
    return spot
  }
  const outward = new Vector3()
  const away = () => {
    outward.set(0, 0, 1)
    if (board) outward.transformDirection(board)
    return outward
  }
  let pixel = 1
  let moved = false

  return {
    mix, points: motes.points, under: bed.under, press: bed.press, release: bed.release, left: bed.left,
    stroke: (x, y, radius, speed) => {
      owed += (bed.stroke(x, y, radius) * amount) / 800
      if (!speed) owed = 0
      while (speed && owed >= 1) {
        owed -= 1
        const turn = between(0, Math.PI * 2)
        const { x: px, y: py, z: pz } = lift(x + Math.cos(turn) * radius * between(0.5, 1.1), y + Math.sin(turn) * radius * between(0.5, 1.1), 3)
        const out = away()
        const push = between(20, 90)
        motes.add({
          x: px, y: py, z: pz, vx: speed.x * 0.1 + out.x * push + between(-40, 40), vy: -speed.y * 0.1 + out.y * push + between(-10, 60), vz: out.z * push,
          wait: 0, age: 0, life: between(1.1, 2.3), size: between(1.1, 2.3) / pixel, grow: 0, alpha: between(0.35, 0.85), drag: 3.4, fall: between(60, 170), phase: between(0, 6.3), soft: 0,
        })
      }
      return bed.flow()
    },
    puff: (x, y, seconds, flying) => {
      if (puffing || fading) return
      if (!flying) { fading = 1 / seconds; return }
      uniforms.uPuff.value.set(x / W, y / H, 0.001)
      const reach = 1.32 + 0.24
      puffing = { speed: reach / seconds, end: reach }
      const left = bed.left() * amount
      const many = Math.round((left > 0.02 ? 30 : 0) + 280 * left)
      const wisps = Math.round((left > 0.02 ? 6 : 0) + 64 * left)
      for (let i = 0, tries = 0; i < many + wisps && tries < 4000; tries += 1) {
        const px = between(HINGE, W - 14)
        const py = between(14, H - 14)
        if (bed.under(px, py, 6) < random()) continue
        const soft = i < wisps ? 1 : 0
        const { x: wx, y: wy, z: wz } = lift(px, py, soft ? 14 : 4)
        const out = away()
        const far = Math.hypot(px - x, py - y) || 1
        const push = soft ? between(150, 420) : between(180, 640)
        const side = soft ? between(60, 260) : between(40, 420)
        motes.add({
          x: wx, y: wy, z: wz,
          vx: out.x * push + ((px - x) / far) * side + between(-60, 60), vy: out.y * push - ((py - y) / far) * side + between(20, 150), vz: out.z * push,
          wait: (far / H / reach) * seconds * 0.8, age: 0, life: soft ? between(0.36, 0.6) : between(0.36, 0.78),
          size: soft ? between(150, 360) : between(1.1, 3.1) / pixel, grow: soft ? 0.9 : 0, alpha: soft ? between(0.5, 0.9) : between(0.5, 1),
          drag: soft ? 4.4 : 5, fall: soft ? -30 : between(20, 90), phase: between(0, 6.3), soft,
        })
        i += 1
      }
    },
    step: (seconds) => {
      const flew = motes.flying()
      if (flew) motes.step(seconds)
      if (puffing) {
        const { value } = uniforms.uPuff
        if (value.z < puffing.end) { value.z = Math.min(puffing.end, value.z + puffing.speed * seconds); moved = true }
      }
      if (fading && faded > 0) { faded = Math.max(0, faded - fading * seconds); moved = true }
      if (bed.changed()) { depth.needsUpdate = true; moved = true }
      const again = moved || flew
      moved = false
      return again
    },
    settle: (next, world, scale, ratio, flat) => {
      board = next
      inverse = world.clone().invert()
      pixel = scale
      motes.uniforms.uPixel.value = scale * ratio
      motes.uniforms.uShow.value = 1 - Math.min(1, Math.max(0, (flat - 0.62) / 0.3))
      // 平らな表紙の絵（ほこりのない絵）が重なりはじめる前に、かならず消えている
      uniforms.uDustKeep.value = faded * (1 - Math.min(1, Math.max(0, (flat - 0.36) / 0.26)))
    },
    dispose: () => { depth.dispose(); lint.dispose(); motes.dispose() },
  }
}
