import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, NormalBlending, ShaderMaterial } from 'three'

// ページのあいだからもれる光（index.ts の lit の本だけ）。物語のはじめの本と、学びの書の画面の本が、ひらく前に使う。
// 束の横の 7 つのすきまが、それぞれの速さで息づき、そこから光のすじが外へのびる。

export type Seep = { power: { value: number }; at: { value: number } }

/** すきま 7 つの場所（束の厚みの向き。0＝表紙側・1＝裏表紙側）と、明るさ。紙の面と、外へのびるすじで、同じ式を使う */
const SLITS = /* glsl */ `
float seepHome(float n) { return 0.12 + 0.125 * n + 0.03 * sin(n * 5.3 + 1.0); }
float seepBreath(float n) { return 0.62 + 0.38 * sin(uSeepAt * (0.7 + 0.11 * n) + n * 1.9); }
float seepSlits(float across) {
  float sum = 0.0;
  #ifdef SEEP_FINE
  float blur = 0.75 * uSeepFine * fwidth(across);
  #endif
  for (int i = 0; i < 7; i += 1) {
    float n = float(i);
    float wide = 0.0075 + 0.003 * sin(n * 3.7);
    float bright = seepBreath(n);
    #ifdef SEEP_FINE
    bright *= wide;
    wide = sqrt(wide * wide + blur * blur);
    bright /= wide;
    #endif
    float d = (across - seepHome(n) - 0.006 * sin(uSeepAt * 0.6 + n * 2.1)) / wide;
    sum += bright * (exp(-d * d) + 0.085 * exp(-abs(d) * 0.17));
  }
  return sum;
}
vec3 seepTint(float k) { return mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.72, 0.36), clamp(k, 0.0, 1.0)); }`

/** ページの束の横を、中から光がもれる紙にする。fine：ひらいていく本では、画面の 1 点より細いすきまの光を、その 1 点の幅へならす（0〜1。ならさないと、ななめに見たとき、光が点々にちらつく） */
export function litLeaves<T extends MeshStandardMaterial>(material: T, seep: Seep, fine?: { value: number }): T {
  const before = material.onBeforeCompile
  const name = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uSeep = seep.power
    shader.uniforms.uSeepAt = seep.at
    if (fine) shader.uniforms.uSeepFine = fine
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSeep;\nuniform float uSeepAt;\n${fine ? '#define SEEP_FINE\nuniform float uSeepFine;\n' : ''}${SLITS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uSeep > 0.0) {
        float ink = dot(sampledDiffuseColor.rgb, vec3(0.3333));
        float gap = 1.0 - smoothstep(0.22, 0.62, ink);            // 紙と紙のさかい（絵の暗い筋）ほど、よく光る
        float along = vMapUv.y;
        float slit = seepSlits(vMapUv.x) * (0.7 + 0.3 * sin(along * 11.0 + vMapUv.x * 23.0 + 0.6 * sin(uSeepAt * 0.7)));
        diffuseColor.rgb *= 1.0 - 0.52 * uSeep * (1.0 - min(1.0, slit));   // 光に目がなれて、紙は少し沈んで見える
        totalEmissiveRadiance += seepTint(slit) * uSeep * (0.035 + 0.22 * gap + 2.4 * slit);
      }`)
  }
  material.customProgramCacheKey = () => `${name}-lit${fine ? '-fine' : ''}`
  return material
}

/** 表紙と、いちばん上の紙のあいだ：とじ目の奥ほど明るい光で満たす。絵は、とじ目が左はし */
export function litGap<T extends MeshStandardMaterial>(material: T, seep: Seep): T {
  const before = material.onBeforeCompile
  const name = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uSeep = seep.power
    shader.uniforms.uSeepAt = seep.at
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSeep;\nuniform float uSeepAt;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uSeep > 0.0) {
        float near = clamp(vMapUv.x, 0.0, 1.0);
        float breath = 0.9 + 0.1 * sin(uSeepAt * 0.8 + vMapUv.y * 5.0);
        totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.46, 0.13), smoothstep(0.0, 0.8, near)) * uSeep * breath * (0.42 + 2.4 * exp(-near * 3.2));
      }`)
  }
  material.customProgramCacheKey = () => `${name}-gap`
  return material
}

type Box = { half: number; right: number; spine: number; bottom: number; top: number; lip: number; deep: number }

/** 光のすじ：すきま 1 つにつき、小口・天・地の 3 枚の板を、すきまの面のまま外へのばす。真正面から見たときのために、小口・天・地に正対する光の板も 1 枚ずつ */
export function seepRays(seep: Seep, { half, right, spine, bottom, top, lip, deep }: Box): Mesh<BufferGeometry, ShaderMaterial> {
  const place: number[] = []
  const ray: number[] = []   // すきまの番号（正対する板は 9）・外への遠さ 0〜1・はしからはしへ 0〜1・厚みの向き -1〜1
  const index: number[] = []
  const quad = (corners: number[][], marks: number[][]) => {
    const at = place.length / 3
    for (const corner of corners) place.push(...corner)
    for (const mark of marks) ray.push(...mark)
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2)
  }
  for (let i = 0; i < 7; i += 1) {
    const across = 0.12 + 0.125 * i + 0.03 * Math.sin(i * 5.3 + 1)
    const z = half * (1 - 2 * across)
    const back = -spine * Math.sqrt(Math.max(0, 1 - (z / half) ** 2)) * 0.7
    const far = 92 + 26 * Math.sin(i * 2.6)
    const marks = [[i, 0, 0, 0], [i, 1, 0, 0], [i, 0, 1, 0], [i, 1, 1, 0]]
    quad([[right - 2, bottom, z], [right + far, bottom - far * 0.3, z], [right - 2, top, z], [right + far, top + far * 0.3, z]], marks)
    quad([[back, top - 2, z], [back, top + far * 0.8, z], [right, top - 2, z], [right + far * 0.3, top + far * 0.8, z]], marks)
    quad([[back, bottom + 2, z], [back, bottom - far * 0.8, z], [right, bottom + 2, z], [right + far * 0.3, bottom - far * 0.8, z]], marks)
  }
  const facing = [[9, 0, 0, 1], [9, 0, 0, -1], [9, 0, 1, 1], [9, 0, 1, -1]]
  const wide = 46
  quad([[right + lip, bottom - wide, deep + wide], [right + lip, bottom - wide, -deep - wide], [right + lip, top + wide, deep + wide], [right + lip, top + wide, -deep - wide]], facing)
  // 天と地の板は、束から少ししか出さない（正面から見たとき、本の左右へ光の線がはみ出さないように）
  const brim = 20
  for (const y of [top + 26, bottom - 26]) quad([[-spine - brim, y, deep + brim], [-spine - brim, y, -deep - brim], [right + brim, y, deep + brim], [right + brim, y, -deep - brim]], facing)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(place, 3))
  geometry.setAttribute('ray', new Float32BufferAttribute(ray, 4))
  geometry.setIndex(index)
  const material = new ShaderMaterial({
    uniforms: { uSeep: seep.power, uSeepAt: seep.at },
    vertexShader: 'attribute vec4 ray; varying vec4 vRay; varying vec3 vSight; void main() { vRay = ray; vec4 at = modelViewMatrix * vec4(position, 1.0); vSight = at.xyz; gl_Position = projectionMatrix * at; }',
    fragmentShader: `uniform float uSeep; uniform float uSeepAt; varying vec4 vRay; varying vec3 vSight;
    ${SLITS}
    void main() {
      float ends = smoothstep(0.0, 0.16, vRay.z) * smoothstep(0.0, 0.16, 1.0 - vRay.z);
      float k;
      if (vRay.x > 8.5) {
        // 真横に近い向きでは消す（板が 1 本の線に見えてしまう）
        float side = 1.0 - smoothstep(0.35, 1.0, abs(vRay.w));
        float turned = abs(dot(normalize(cross(dFdx(vSight), dFdy(vSight))), normalize(vSight)));
        k = 0.34 * side * ends * smoothstep(0.1, 0.4, turned) * (0.86 + 0.14 * sin(uSeepAt * 0.9));
      } else {
        float streak = 0.72 + 0.28 * sin(vRay.z * 31.0 + vRay.x * 4.0 + 0.5 * sin(uSeepAt * 0.5 + vRay.x)) * sin(vRay.z * 13.0 - uSeepAt * 0.35);
        k = 0.4 * pow(1.0 - vRay.y, 2.1) * ends * streak * seepBreath(floor(vRay.x + 0.5));
      }
      k *= uSeep;
      gl_FragColor = vec4(mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.957, 0.824), clamp(k * 1.6, 0.0, 1.0)) * k, k * 0.55);
    }`,
    transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending, premultipliedAlpha: true, toneMapped: false,
  })
  return new Mesh(geometry, material)
}
