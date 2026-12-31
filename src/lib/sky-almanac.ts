// 作業用画面の空で使う、本物の太陽と月の計算（東京の空で計算する）。
// 太陽：日の出・南中・日の入りの時刻。月：満ち欠け（太陽と月の黄経の差）と、昇ってから沈むまでのどこにいるか。
// 式は Meeus『Astronomical Algorithms』の、おもな項だけを使う簡略版。時刻は数分、満ち欠けは 1 度ほどの誤差で足りる。

const RAD = Math.PI / 180
const LATITUDE = 35.68
const LONGITUDE = 139.77
const JAPAN_OFFSET = 9
const DAY_MS = 86400000

const sin = (degree: number) => Math.sin(degree * RAD)
const cos = (degree: number) => Math.cos(degree * RAD)
const wrap = (degree: number) => ((degree % 360) + 360) % 360

// 2000年1月1日正午（世界時）からの日数
const daysSince2000 = (at: number) => at / DAY_MS - 10957.5

function sunLongitude(d: number) {
  const g = 357.529 + 0.98560028 * d
  return wrap(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g))
}

function moonPosition(d: number) {
  const mean = 218.316 + 13.176396 * d
  const m = 134.963 + 13.064993 * d
  const sun = 357.529 + 0.98560028 * d
  const elongation = 297.85 + 12.190749 * d
  const node = 93.272 + 13.22935 * d
  const longitude = mean + 6.289 * sin(m) + 1.274 * sin(2 * elongation - m) + 0.658 * sin(2 * elongation)
    + 0.214 * sin(2 * m) - 0.185 * sin(sun) - 0.114 * sin(2 * node)
  const latitude = 5.128 * sin(node) + 0.281 * sin(m + node) + 0.278 * sin(m - node) + 0.173 * sin(2 * elongation - node)
  return { longitude: wrap(longitude), latitude }
}

// 黄道の座標から、赤経・赤緯（度）へ
function equatorial(longitude: number, latitude: number, d: number) {
  const tilt = 23.439 - 0.00000036 * d
  const y = sin(longitude) * cos(tilt) - Math.tan(latitude * RAD) * sin(tilt)
  return {
    ascension: wrap(Math.atan2(y, cos(longitude)) / RAD),
    declination: Math.asin(sin(latitude) * cos(tilt) + cos(latitude) * sin(tilt) * sin(longitude)) / RAD,
  }
}

// 地平線に出ているあいだの、南中からの角度（altitude：地平線とみなす高さ）
function halfArc(declination: number, altitude: number) {
  const c = (sin(altitude) - sin(LATITUDE) * sin(declination)) / (cos(LATITUDE) * cos(declination))
  return Math.acos(Math.min(1, Math.max(-1, c))) / RAD
}

// 東京でいま南にある赤経
const siderealAngle = (d: number) => wrap(280.46062 + 360.98564737 * d + LONGITUDE)

/** その日の、日の出・南中・日の入り（時）。端末の時計の日付で計算し、日本の時刻で返す */
export function sunTimes(now: Date) {
  const noonAt = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12 - JAPAN_OFFSET)
  const d = daysSince2000(noonAt)
  const { ascension, declination } = equatorial(sunLongitude(d), 0, d)
  // 正午に、太陽が南からどれだけ西へずれているか（度）→ 南中の時刻
  const past = ((siderealAngle(d) - ascension + 540) % 360) - 180
  const noon = 12 - past / 15
  const half = halfArc(declination, -0.833) / 15
  return { rise: noon - half, noon, set: noon + half }
}

// 月の絵の枚数（新月 0 から満月 15 を通って、また新月へ。tools/work-screen/pixel_moon.py と同じ数）
export const MOON_FRAMES = 30

/** いまの月。phase：新月 0・上弦 90・満月 180・下弦 270（度）、frame：絵の番号、passed：昇ってから沈むまでの 0〜1（出ていなければ null） */
export function moonAt(now: Date) {
  const d = daysSince2000(now.getTime())
  const { longitude, latitude } = moonPosition(d)
  const phase = wrap(longitude - sunLongitude(d))
  const { ascension, declination } = equatorial(longitude, latitude, d)
  const past = ((siderealAngle(d) - ascension + 540) % 360) - 180
  // 月は近いので、地上からは少し低く見える
  const half = halfArc(declination, 0.125)
  return {
    phase,
    frame: Math.round((phase / 360) * MOON_FRAMES) % MOON_FRAMES,
    passed: Math.abs(past) <= half ? (past + half) / (half * 2) : null,
  }
}
