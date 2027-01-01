// オープニング（学びの書がひらいて、絵本のムービー → 「あなたの名前を教えて」）の絵コンテ。
// 絵コンテの JSON（OPENING_STORYBOARD）はそのまま差し替えられるよう、下の定数は自己完結した値だけで書く。
// 画像の URL や、テロップを一列に並べたものは、定数の外（ファイルの最後）で組み立てる。
import { siteUrl } from '@/lib/site-root'

// hold：タップで進む絵本で、このテロップを見せたまま止めておく時刻（start と同じ数え方）。なければ決まった規則で決める
// text の [[…]] は、色をつけて目立たせる語（例：[[学びの書]]）
// voice：このテロップが出るときに鳴らすセリフの声（opening-audio.ts の OPENING_LINES のキー。tools/opening-audio/voice.py で書き出す）
export type OpeningCaption = { text: string; start: number; end: number; hold?: number; voice?: string }
export type OpeningCamera = 'push-in' | 'pull-out' | 'pan-left' | 'pan-right' | 'drift' | 'still'
export type OpeningOverlay = 'none' | 'glow' | 'learning-pages' | 'four-assets' | 'echo-forms' | 'community' | 'circulation'

export type OpeningSpread = {
  id: string
  purpose?: string
  // 絵本に描く絵（OPENING_ILLUSTRATION_FILES のキー）。'paper' は紙だけ
  illustration: string
  // カメラの寄りの中心（0〜1）
  focus: { x: number; y: number }
  camera: OpeningCamera
  overlay: OpeningOverlay
  // 重ねる絵が出る時刻（見開きの始まりからの秒）。なければ決まった間隔で出す
  overlayTimes?: number[]
  // 四つの財産の下に小さく添える名前（絵コンテで指定したときだけ）
  overlayLabels?: string[]
  // 重ねた絵を光らせはじめる時刻（見開きの始まりからの秒）。なければ光らせない。学びのページ（learning-pages）だけ
  // （光の輪・ふちの光・星と、光る音 glow は、学びのページのためのもの。ほかの重ね絵では光らず、音も鳴らない）
  overlayGlowAt?: number
  // 見開きの始まりからの秒
  captions: OpeningCaption[]
  // この見開きを何こま見せるか（1 こま＝9 秒＝3 小節。なければ 1）。2 なら、めくらずに同じ絵のまま次のテロップへ続ける
  slots?: number
  musicMood?: string
}

export type OpeningNamePage = {
  bookplateLabel: string
  title: string
  placeholder: string
  submitLabel: string
  emptyError: string
  confirmTemplate: string
  confirmYes: string
  confirmNo: string
  welcomeTitleTemplate: string
  welcomeCaption: string
  // 歓迎の見出し（「ようこそ。」まで。名前は読まない）と、歓迎のテロップのセリフの声（OPENING_LINES のキー）
  welcomeTitleVoice?: string
  welcomeCaptionVoice?: string
}

export type OpeningStoryboard = {
  voice?: string
  // 物語の 0 秒からの秒
  intro: { captions: OpeningCaption[] }
  spreads: OpeningSpread[]
  namePage: OpeningNamePage
  rationale?: string
}

// 音楽は 80 BPM・4/4（1小節 = 3.0 秒）。この格子に合わせて作曲されている。
export const OPENING_BAR_SECONDS = 3
export const OPENING_INTRO_SECONDS = 9
export const OPENING_SPREAD_SECONDS = 9
// 蔵書票（名前を書く札）が上がってくる時刻。名前のループ曲もこの時刻ちょうどに始まる
export const OPENING_BOOKPLATE_AT = 72
// ページをめくる時刻 T の 0.7 秒前からめくり始め、0.5 秒後にめくり終える
export const OPENING_FLIP_BEFORE = 0.7
export const OPENING_FLIP_AFTER = 0.5
// 重ねた絵は、めくる時刻の 0.9 秒前までに消しておく（めくっている紙に半分だけ残らないように）
export const OPENING_OVERLAY_CLEAR_BEFORE = 0.9
export const OPENING_OVERLAY_FADE_SECONDS = 0.6
// 物語の時計は、閉じた本が降りてくるぶんだけ 0 秒より前から始める。
// 本は −2.3〜1.3 秒の 3.6 秒をかけてゆっくり降りきり、少し間をおいてから最初のテロップ（1.6 秒）が出る
export const OPENING_CLOCK_START = -2.5
// 始まり（−2.5〜9 秒）：閉じた本が上からきらきら降りてくる → 光が集まり、本のすきまから光がもれる →
// タップで紋章が光って封がとけ、表紙が大きくひらいて左へ倒れる → ページがぱらぱらとめくれ、最後の一枚の下から最初の絵があらわれる
export const OPENING_INTRO_TIMING = {
  bookIn: [-2.3, 1.3],
  lightGather: [4.3, 6.0],
  // 表紙：封がとけて少し浮き（6.0〜6.38）、大きくひらいて左へ倒れ（〜7.45）、小さくはずんで落ちつく（〜7.8）
  coverOpen: [6.0, 7.8],
  // 表紙が真上を過ぎ、光がいちばん強くあふれる
  bloomAt: 6.9,
  // ページがぱらぱらとめくれる（最初の一枚がめくれはじめてから、最後の一枚がめくれおわるまで。一枚ずつの時刻は OpeningStorybook.tsx）
  riffle: [7.15, 8.56],
  // 最初の見開きの絵：最後の一枚がめくれはじめたところで、その下に入る
  firstPageIn: [7.9, 8.2],
} as const
// 名前のループ曲：12.0 秒ごとに次の複製を重ね、末尾の 0.6 秒で受け渡す
export const OPENING_NAME_LOOP_SECONDS = 12
export const OPENING_NAME_LOOP_OVERLAP = 0.6

// 絵コンテの絵 → サイトに置いた最適化済みの絵（横 1280px の WebP）
export const OPENING_ILLUSTRATION_FILES: Record<string, string> = {
  'learning-story/01-meeting.webp': 'meguru/opening/pages/meeting.webp',
  'learning-story/02-learning.webp': 'meguru/opening/pages/learning.webp',
  'learning-story/03-sharing.webp': 'meguru/opening/pages/sharing.webp',
  'learning-story/04-realizing.webp': 'meguru/opening/pages/realizing.webp',
  'evolution-prelude/01-unwell.webp': 'meguru/opening/pages/unwell.webp',
  'evolution-prelude/02-learning-power.webp': 'meguru/opening/pages/learning-power.webp',
  'evolution-prelude/03-growing-radiance.webp': 'meguru/opening/pages/radiance.webp',
  'meguru/assets/illustrations/01-awakening.webp': 'meguru/opening/pages/awakening.webp',
  // トップページの朝の庭（縦長の絵から、小屋と池のあたりを横長に切りだしたもの）
  'meguru/assets/morning-garden.webp': 'meguru/opening/pages/morning-garden.webp',
  // サロンの小屋の机と、動画を映すガラスのモニター
  'meguru/assets/wall-emblem-monitor.webp': 'meguru/opening/pages/desk-monitor.webp',
  // 庭のあずまや（チャットルームの背景と同じ絵。縦長の絵から、屋根から縁台までを横長に切りだしたもの）
  'meguru/assets/garden-pavilion.webp': 'meguru/opening/pages/pavilion.webp',
  'salon/atelier-landscape.webp': 'meguru/opening/pages/atelier.webp',
  'salon/atelier-desk-landscape.webp': 'meguru/opening/pages/atelier-desk.webp',
  'quadrant2/second-quadrant-garden.webp': 'meguru/opening/pages/garden.webp',
  'video-learning/assets/emblem-wall.webp': 'meguru/opening/pages/emblem.webp',
  'learning-library/background-landscape.webp': 'meguru/opening/pages/library.webp',
}

// 水彩ではない（厚塗りの）絵。絵本の水彩の絵となじむよう、ごく軽く色をおさえる
export const OPENING_PAINTERLY_ILLUSTRATIONS: readonly string[] = [
  'meguru/assets/morning-garden.webp',
  'meguru/assets/wall-emblem-monitor.webp',
  'meguru/assets/garden-pavilion.webp',
  'salon/atelier-landscape.webp',
  'salon/atelier-desk-landscape.webp',
  'quadrant2/second-quadrant-garden.webp',
  'video-learning/assets/emblem-wall.webp',
  'learning-library/background-landscape.webp',
]

export const OPENING_STORYBOARD: OpeningStoryboard = {
  intro: {
    captions: [
      // 本が降りてきて、止まったところで止める
      { text: 'これは、[[学びの書]]。', start: 1.6, end: 3.1, hold: 2.6, voice: 'L001' },
      // 光が集まりはじめる前に止める
      { text: 'これから資産形成を開始する\nあなたをサポートしてくれる。', start: 3.4, end: 4.5, hold: 4.0, voice: 'L002' },
      // 光が集まりはじめたところで、この先への期待をもたせて止める
      { text: '一体どんな資産形成が\n待っているのか？', start: 4.55, end: 5.2, hold: 5.05, voice: 'L003' },
      // 光が集まりきって、表紙がひらく直前で止める（タップすると表紙がひらく）
      { text: 'それでは、\u200b一緒に見ていこう。', start: 5.3, end: 8.6, hold: 5.8, voice: 'L004' },
    ],
  },
  spreads: [
    {
      id: 'salon',
      purpose: '夜の庭で表紙がひらくと、ページにトップページと同じ朝の庭（サロンの小屋・池・芝生）がひろがる（本の外は夜、本の中は朝）。最初に「ここは」と場所を示して、サロンの名前と「人生を豊かにする資産形成を学ぶ場所」であることを名乗り、続けて、学べるだけでなく、それを毎日実践するための環境があることを示す。カメラはサロンの小屋へゆっくり寄る。',
      illustration: 'meguru/assets/morning-garden.webp',
      focus: { x: 0.55, y: 0.5 },
      camera: 'push-in',
      overlay: 'none',
      captions: [
        { text: 'ここは人生を豊かにする資産形成を学ぶ\n[[めぐるマネーサロン]]。', start: 0.9, end: 4.5, voice: 'L005' },
        { text: '資産形成の学びができるだけではなく、\nそれを毎日[[実践するための環境がある]]。', start: 4.8, end: 8.2, voice: 'L006' },
      ],
      musicMood: '夜明け。7.0秒の光のあと、9.0秒の小節の頭でオルゴールが主題をはじめて歌う。弦はうすく、ハープは根音だけ。へ長調、mp。ゆっくりと、景色がひらけていく驚きを。',
    },
    {
      id: 'pages',
      purpose: 'まずは動画で学ぶ。サロンの小屋の机に置いた、動画を映すガラスのモニターを見せる。見終えるたびに学びのページ（初級・中級・上級）が生まれ、学びの書にたまっていくことを、本から一枚ずつ立ちのぼる紙で見せる。1枚目の紙はテロップBと同じ4.5秒に出し、3枚とも6.0秒までに出きる。そのまま同じ絵と紙を見せたまま（めくらずに2こま）、集めたページは取っておくように、そのページはいつか誰かを救う道具になる、と続ける（相棒の名前やしくみはここでは出さない）。「誰かを救う道具」に色をつけ、そのテロップが出ると同時に、3枚の学びのページが金色にやわらかく光り、少し手前へ出てくる（光の輪・ふちの光・小さなきらめき）。紙はこの見開きの主役なので大きく（本の幅の約2割）、モニターの上に扇のように広げる。カメラはモニターへゆっくり寄る。',
      illustration: 'meguru/assets/wall-emblem-monitor.webp',
      focus: { x: 0.4, y: 0.55 },
      camera: 'push-in',
      overlay: 'learning-pages',
      overlayTimes: [4.5, 5.25, 6],
      // 「きっと誰かを救う道具になるから。」が出るのと同時に光らせる（光る音 glow も同時に鳴る。tools/opening-audio/sfx.py）
      overlayGlowAt: 12.8,
      slots: 2,
      captions: [
        { text: 'まずは、動画で学習しよう。', start: 0.9, end: 4.2, voice: 'L007' },
        { text: '見終えるたびに、\n[[学びのページ]]が手に入る。', start: 4.5, end: 8.2, voice: 'L008' },
        // めくらずに続けるので、ほかのテロップと同じく 0.3 秒あけてすぐ次を出す（あいだに何も起きない時間をつくらない）
        { text: '集めたページは、\u200b取っておいて。', start: 8.5, end: 12.5, voice: 'L009' },
        { text: 'きっと[[誰かを救う道具]]になるから。', start: 12.8, end: 17.2, voice: 'L010' },
      ],
      musicMood: 'やさしく、興味しんしん。主題のつづきで高いファまで上り、ハープが4分音符で歩きだす。学びのページが立ちのぼる22.5／23.25／24.0秒（見開き内4.5／5.25／6.0）に、小さなガラスのきらめきを一つずつ、拍の上で。27.0秒の偽終止（Dm）から木管が中間部の旋律を歌い、「誰かを救う道具になるから」で落ち着く。',
    },
    {
      id: 'assets',
      purpose: '「豊かさは、お金だけじゃない」のあと、サロンで扱う四つの資産を一つずつ説明する。金融資産→人的資産→関係資産→経験資産の順に、それぞれのテロップが出るのと同時に、その資産の絵（金貨・力こぶの腕とストップウォッチ・握手とハート・旗の立つ山）が出る。',
      illustration: 'paper',
      focus: { x: 0.5, y: 0.5 },
      camera: 'still',
      overlay: 'four-assets',
      // 四つの資産の絵は、それぞれの説明のテロップが出るのと同時に出す
      overlayTimes: [2.35, 3.75, 5.15, 6.55],
      captions: [
        { text: '豊かさは、\nお金だけじゃない。', start: 0.9, end: 2.0, voice: 'L011' },
        { text: 'お金を守る、稼ぐ、\n増やす[[『金融資産』]]', start: 2.3, end: 3.4, voice: 'L012' },
        { text: '健康や習慣管理、\nAI活用スキルなどの[[『人的資産』]]', start: 3.7, end: 4.8, voice: 'L013' },
        { text: '他者の力を借りる力、\n大切な人を良い方向へ導く[[『関係資産』]]', start: 5.1, end: 6.2, voice: 'L014' },
        { text: '時間やお金を\nどのように使うか考える[[『経験資産』]]', start: 6.5, end: 8.2, voice: 'L015' },
      ],
      musicMood: '澄んで、前向きに。Am7→Dm7→Gm7→C7と下りながら主題の再現へ向かう。38.25／40.5／41.25／42.0秒（金貨・腕・握手のハート・山が出るころ）に、やわらかな鐘を一つずつ。42.0秒からオルゴールが旋律に重なる。絵本はタップで進むので、鐘と絵はぴったりそろわなくてよい。',
    },
    {
      id: 'daily',
      purpose: '毎日習慣を作ることで、あなたの庭（芽のある庭）が育っていくことを伝え、闇雲な努力より正しい選択を積み重ねよう、と呼びかける。この庭はシーン1で目を覚ます庭と同じ場所で、物語への橋にもなる。芽が切れないよう focus を (0.8, 0.55) にして芽へ寄る。',
      illustration: 'quadrant2/second-quadrant-garden.webp',
      focus: { x: 0.8, y: 0.55 },
      camera: 'push-in',
      overlay: 'none',
      captions: [
        { text: '毎日習慣を作ることで、\nあなたの庭が育っていく。', start: 0.9, end: 4.3, voice: 'L016' },
        { text: '闇雲な努力よりも、\n[[正しい選択]]を積み重ねていこう。', start: 4.6, end: 8.2, voice: 'L017' },
      ],
      musicMood: 'いちばん明るい日なた。45.0秒で主題が戻り、弦がふくらみ、木管の対旋律が主題と反対向きに動く。にぎやかすぎず、毎日の暮らしのように安定した歩みで、カメラが芽に寄っていく。',
    },
    {
      id: 'together',
      purpose: 'ひとりで学ぶのではないこと。チャットで仲間と学びをアウトプットしあい、ワークショップでみんなで考えあう。はじめ方と続け方を一緒に考える場であることを「はじめるのも、続けるのも、ひとりじゃない」にこめる。絵はチャットルームの背景と同じ、庭のあずまや（お茶の卓と椅子）。主宰の名前は出さない。アバターと吹き出しは前半のテロップのあいだに拍の上で入る。',
      illustration: 'meguru/assets/garden-pavilion.webp',
      focus: { x: 0.5, y: 0.6 },
      camera: 'pull-out',
      overlay: 'community',
      overlayTimes: [1.5, 2.25, 3, 3.75],
      captions: [
        { text: 'チャットで学びをアウトプットしあい、\nワークショップで考えあう。', start: 0.9, end: 4.5, voice: 'L018' },
        { text: 'はじめるのも、続けるのも、\nひとりじゃない。', start: 4.8, end: 8.2, voice: 'L019' },
      ],
      musicMood: 'いちばんあたたかく、にぎやか。木管の対旋律が主題の10度下で寄りそい、会話のように受けこたえる。アバターが入る55.5／56.25／57.0／57.75秒は拍の上で、はじく低音が軽く弾む。仲間と一緒にいる夕暮れの気分。',
    },
    {
      id: 'your-turn',
      purpose: '亀の紋章を見せたまま「急がなくても大丈夫。亀のように、一歩ずつ。」と、あせらせない言葉を置く。67.5秒に円い矢印の輪が描かれ、69.0秒に曲が主和音へ戻るところで「あなたの番がめぐってきた」が読まれる。めぐりが見る人に届いたところで、72.0秒に蔵書票の「あなたの名前を教えて」へそのままつなぐ。',
      illustration: 'video-learning/assets/emblem-wall.webp',
      focus: { x: 0.5, y: 0.45 },
      camera: 'push-in',
      overlay: 'circulation',
      overlayTimes: [4.5],
      captions: [
        { text: '急がなくても大丈夫。\n亀のように、一歩ずつ。', start: 0.9, end: 4.5, voice: 'L020' },
        { text: 'さあ、\nあなたの番がめぐってきた。', start: 4.8, end: 8.2, voice: 'L021' },
      ],
      musicMood: 'いちばん歌う。65.25秒ごろ主題の最高音（高いファ）を長くのばし、67.5秒に輪が描かれはじめ、69.0秒、「めぐってきた」が読まれるところで主和音Fに着地する（旋律は主題が始まったラに戻る＝めぐる）。そのまま72.0秒までのばし、同じ和音から名前のループへ切れ目なく渡す。',
    },
  ],
  namePage: {
    bookplateLabel: 'この本の持ち主',
    title: 'あなたの名前を教えて',
    placeholder: 'ニックネームでもいいよ',
    submitLabel: '書きこむ',
    emptyError: 'まだ白紙のまま。名前を書いてみて。',
    confirmTemplate: '持ち主は「{name}」さん、これでいい？',
    confirmYes: 'はじめる',
    confirmNo: '書きなおす',
    welcomeTitleTemplate: 'ようこそ、{name}さん',
    welcomeCaption: 'いよいよ、\u200bあなたの資産形成が始まる。',
    welcomeTitleVoice: 'L022',
    welcomeCaptionVoice: 'L023',
  },
}

/* ---------- ここから下は、上の絵コンテから組み立てる値 ---------- */

/** 見開きを何こま見せるか（1 こま＝OPENING_SPREAD_SECONDS 秒） */
function openingSpreadSlots(spread: OpeningSpread | undefined): number {
  const slots = spread?.slots
  return typeof slots === 'number' && Number.isFinite(slots) && slots >= 1 ? Math.round(slots) : 1
}

/** 見開き index（0 始まり）が始まる、物語の時刻（秒）。前の見開きのこま数ぶん、あとになる */
export function openingSpreadStart(index: number): number {
  const before = OPENING_STORYBOARD.spreads.slice(0, index).reduce((sum, spread) => sum + openingSpreadSlots(spread), 0)
  return OPENING_INTRO_SECONDS + before * OPENING_SPREAD_SECONDS
}

/** 絵コンテの絵を、サイト内の URL にする（紙だけは null）。
 *  最適化した絵の表にない絵は、public に置いてある元のファイルをそのまま使う（白い紙のままにしない） */
export function openingIllustrationUrl(illustration: string): string | null {
  const file = OPENING_ILLUSTRATION_FILES[illustration]
  if (file) return siteUrl(file)
  if (!illustration || illustration === 'paper') return null
  if (import.meta.env.DEV) console.warn('[opening] 最適化した絵の表（OPENING_ILLUSTRATION_FILES）にない絵です。元のファイルを使います:', illustration)
  return siteUrl(illustration)
}

const clamp01 = (value: unknown, fallback = 0.5) => (
  typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback
)

export type OpeningSpreadView = OpeningSpread & {
  index: number
  start: number
  // 見せる長さ（秒）
  seconds: number
  url: string | null
  painterly: boolean
  focusX: number
  focusY: number
}

// 蔵書票の時刻までに始まる見開きだけを使う（音楽の格子は固定なので、72 秒まで。9 秒のこまが 7 つ）
export const OPENING_SPREADS: OpeningSpreadView[] = OPENING_STORYBOARD.spreads
  .filter((_, index) => openingSpreadStart(index) < OPENING_BOOKPLATE_AT)
  .map((spread, index) => ({
    ...spread,
    index,
    start: openingSpreadStart(index),
    seconds: openingSpreadSlots(spread) * OPENING_SPREAD_SECONDS,
    url: openingIllustrationUrl(spread.illustration),
    painterly: OPENING_PAINTERLY_ILLUSTRATIONS.includes(spread.illustration),
    focusX: clamp01(spread.focus?.x),
    focusY: clamp01(spread.focus?.y),
  }))

export type OpeningTimedCaption = { text: string; start: number; end: number; hold: number; key: string; spread: number; voice?: string }

/* ---------- タップで進む絵本 ----------
   絵本は、テロップを一つ見せるごとに物語の時計を止め、画面をタップ（Enter・スペース・→）するまで待つ（はじめの立体の本の上のタップは、本が回るだけ）。
   止める時刻は、テロップが消えはじめる 0.35 秒前。重ねた絵のある見開きでは、重ねた絵が消えはじめる前（9 秒の見開きなら 7.3 秒、2 こまなら 16.3 秒）までに止め、
   読んでいるあいだに絵が消えないようにする。テロップが出きる（0.5 秒）より前には止めない。 */
export const OPENING_HOLD_BEFORE_END = 0.35
export const OPENING_HOLD_AFTER_START = 0.5
const OPENING_HOLD_LATEST_WITH_OVERLAY = -(OPENING_OVERLAY_CLEAR_BEFORE + OPENING_OVERLAY_FADE_SECONDS + 0.2)

// seconds：その見開きを見せる長さ（重ねた絵が消えはじめる前に止めるため）
function captionHold(caption: OpeningCaption, overlay: boolean, seconds = OPENING_SPREAD_SECONDS): number {
  const latest = overlay ? Math.min(caption.end - OPENING_HOLD_BEFORE_END, seconds + OPENING_HOLD_LATEST_WITH_OVERLAY) : caption.end - OPENING_HOLD_BEFORE_END
  const given = typeof caption.hold === 'number' && Number.isFinite(caption.hold) ? caption.hold : latest
  return Math.max(caption.start + OPENING_HOLD_AFTER_START, Math.min(given, caption.end - 0.05))
}

// 始まりのテロップと、各見開きのテロップを、物語の時刻で一列に並べたもの（spread：始まりは -1）
export const OPENING_CAPTIONS: OpeningTimedCaption[] = [
  ...OPENING_STORYBOARD.intro.captions.map((caption, index) => ({
    text: caption.text,
    start: caption.start,
    end: caption.end,
    hold: captionHold(caption, false),
    key: `intro-${index}`,
    spread: -1,
    voice: caption.voice,
  })),
  ...OPENING_SPREADS.flatMap((spread) => spread.captions.map((caption, index) => ({
    text: caption.text,
    start: spread.start + caption.start,
    end: spread.start + caption.end,
    hold: spread.start + captionHold(caption, spread.overlay !== 'none', spread.seconds),
    key: `${spread.id}-${spread.index}-${index}`,
    spread: spread.index,
    voice: caption.voice,
  }))),
].sort((a, b) => a.start - b.start)

// 名前の終わりに「さん」「様」がついていたら、文面の「{name}さん」と重ならないように外す（保存する名前はそのまま）
const OPENING_NAME_HONORIFIC = /\s*(?:さん|さま|様)$/u

/** 文面に入れるための名前（「山田さん」→「山田」。外すと空になるときはそのまま） */
export function openingNameForText(name: string): string {
  const trimmed = name.trim()
  return trimmed.replace(OPENING_NAME_HONORIFIC, '').trim() || trimmed
}

/** 文面の {name} を名前に置きかえる */
export function fillOpeningTemplate(template: string, name: string): string {
  return template.split('{name}').join(openingNameForText(name))
}
