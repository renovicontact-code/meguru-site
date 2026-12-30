import { siteUrl } from '@/lib/site-root'
import type { GenreId } from './data'
import { ECHO_ASSET_NAMES, ECHO_FORM_ART, ECHO_REBEL_TYPES, echoVitalityLevel, isEchoRebelType, normalizeEchoAsset } from './echo-art'
import type { EchoRebelTypeId } from './echo-art'
import { dragonVitalityAppearance } from './sanctuary'
import type { DragonVitalityBand } from './sanctuary'

// 「ひとりの時間」の絵（Google Drive の「オフの時」のイラスト）。
// サイトを閉じて、また開いたときに、エコーがひとりで過ごしていた姿を見せる。ふれると、いつもの絵に戻り、その絵に合わせた一言を話す。
//   public/echo-art/off/<相棒>-<段階>-<番号>.webp（tools/echo-art/off_time.py で変換）
//   相棒：first＝はじめのドラゴン、forest・animal・dragon・spirit＝幼児期の4種類、kodachi など＝反抗期の12タイプ、kodachi-human など＝思春期の48種類（タイプ-資産）。卵には絵がない
//   段階：はじめのドラゴンは生命力の範囲（100／76-99／51-75／26-50）、ほかは 1（76〜100）・2（51〜75）・3（26〜50）
// 生命力25％以下は、Drive でも「通常と共通」なので、いつもの絵のまま（言葉も「…」のまま）。

const INFANTS = ['forest', 'animal', 'dragon', 'spirit'] as const
export type OffCompanion = 'first' | typeof INFANTS[number] | EchoRebelTypeId | `${EchoRebelTypeId}-${GenreId}`
const REBELS = Object.keys(ECHO_REBEL_TYPES) as EchoRebelTypeId[]
const OFF_COMPANIONS: readonly OffCompanion[] = [
  'first',
  ...INFANTS,
  ...REBELS,
  ...REBELS.flatMap((type) => (Object.keys(ECHO_ASSET_NAMES) as GenreId[]).map((asset) => `${type}-${asset}` as const)),
]
export type OffTime = { who: OffCompanion; pose: number }
// zoom は、横に長く寝そべっていて、枠に収めるために小さくなっている絵を、いつもの絵と同じくらいの大きさに見せる倍率と、足もとの高さ（枠の上から何％か。ここを中心に大きくする）
export type OffTimeArt = { src: string; alt: string; lines: readonly string[]; zoom: OffZoom | null }
type OffZoom = { scale: number; feet: number }
const OFF_ZOOM: Record<string, OffZoom> = {
  'hireshippo-financial-3-03': { scale: 1.7, feet: 95.6 },
  'hireshippo-human-3-03': { scale: 1.7, feet: 99 },
  'hireshippo-relationship-3-03': { scale: 1.7, feet: 96.8 },
  'hireshippo-experience-3-03': { scale: 1.7, feet: 96.1 },
  'tsuno-experience-3-03': { scale: 1.68, feet: 98.6 },
  'genso-relationship-3-01': { scale: 1.16, feet: 97.8 },
  'genso-relationship-3-03': { scale: 1.37, feet: 97.8 },
  'genso-experience-3-01': { scale: 1.34, feet: 93.6 },
  'kamen-financial-3-01': { scale: 1.19, feet: 93.6 },
  'kamen-human-3-03': { scale: 1.3, feet: 98.3 },
  'hoshi-financial-3-01': { scale: 1.34, feet: 99.3 },
  'hoshi-human-3-01': { scale: 1.24, feet: 99.9 },
}

// エコー（はじめのドラゴンも）は、それ自身が本。与えられた学びのページはエコーの中にあり、本の姿に変わって見せる。
// だから、絵の中で手に持っている本は、小屋の本棚の本。そこに学びのページはないので、「君のページを読み返していた」とは言わない。
type Scene = { doing: string; lines: readonly [string, string, string] }

// 孵化したあとの一言は、幼児期・反抗期・思春期のどの姿も同じ（同じエコーの言葉で、絵の並びも同じなので）。体のつくりにはふれず、相手を「君」と呼ぶ（companion-lines.ts と同じ決まり）
const ECHO_SCENES: Record<1 | 2 | 3, readonly Scene[]> = {
  // 76〜100：元気いっぱい
  1: [
    { doing: '伸びをしている', lines: [
      '「ん〜っ、よく伸びた！　あ、君だ。おかえり！」',
      '「いま、ちょうど体をほぐしてたところ。君も一緒にどう？」',
      '「ふあぁ……伸びをすると、今日が始まる感じがするね」',
    ] },
    { doing: 'ひなたぼっこをしている', lines: [
      '「ぽかぽかで、とけちゃいそうだったよ。おかえり！」',
      '「ひなたの特等席、君のぶんも空けておいたよ」',
      '「お日さまをたっぷりためておいたんだ。君にも分けてあげるね」',
    ] },
    { doing: '音に耳を澄ましている', lines: [
      '「しーっ……あ、いまの足音、君だったんだね！」',
      '「風の音を聞いてたんだ。今日は、ごきげんな音がするよ」',
      '「遠くから君が来る音、ちゃんと聞こえてたよ」',
    ] },
    { doing: 'シャボン玉を目で追っている', lines: [
      '「見て、シャボン玉！　君が来るまで、割れずに待っててくれたよ」',
      '「ふわふわ飛んでいくの、ずっと見ていられるね」',
      '「あのシャボン玉に、君の顔が映った気がしたんだ」',
    ] },
    { doing: '地面に落書きをしている', lines: [
      '「じゃーん！　君を待ってるあいだに描いたんだ。上手でしょ？」',
      '「これね、ぐるぐる。学びが広がっていくところなんだよ」',
      '「あっ、見られちゃった。いま、君の似顔絵を描こうとしてたのに」',
    ] },
    { doing: '小石を積んでいる', lines: [
      '「見て、こんなに高く積めたよ！　こつこつって、すごいね」',
      '「そーっと、そーっと……よし！　あ、おかえり！」',
      '「お金も小石も、ひとつずつ積むのがコツなんだって」',
    ] },
    { doing: '葉っぱを吹いて遊んでいる', lines: [
      '「ふーっ！　いまの見た？　いちばん遠くまで飛んだよ」',
      '「葉っぱに『早く来て』ってお願いしてたんだ。届いたみたいだね」',
      '「ふーってすると、葉っぱが踊るんだよ。君もやってみる？」',
    ] },
    { doing: '水たまりをのぞいている', lines: [
      '「水たまりの中に、もうひとりいるんだよ。……あ、君も映った！」',
      '「のぞいてたら、空が足もとにあったんだ。ふしぎだね」',
      '「いま、水の中の自分とにらめっこしてたの。引き分けだったよ」',
    ] },
    { doing: '本棚の本を読んでいる', lines: [
      '「本棚の本を読んでたんだ。本が本を読むって、なんだかおかしいよね！」',
      '「あっ、おかえり！　いま、物語のいいところだったんだよ」',
      '「君と学んだことは、この本じゃなくて、ちゃんとここにしまってあるからね」',
    ] },
    { doing: '花の香りをかいでいる', lines: [
      '「いい香り……。この花、君にも教えたかったんだ」',
      '「すーっ……はぁ。お日さまみたいな匂いがするよ」',
      '「花の香りをかいでたら、君が来る気がしたんだ。当たったね！」',
    ] },
  ],
  // 51〜75：少ししょんぼり
  2: [
    { doing: '伸びをしている', lines: [
      '「ん……伸びをしたら、ちょっとだけ目が覚めたよ。おかえり」',
      '「体が重たかったから、ほぐしてたんだ。君が来てくれて、よかった」',
      '「ふう……。あと少し、力が出るといいんだけどな」',
    ] },
    { doing: 'ひなたぼっこをしている', lines: [
      '「お日さまに当たると、少しだけ元気が戻る気がするんだ」',
      '「ぽかぽかしてた。……でも、君の手のほうがあったかいな」',
      '「ここ、あったかいよ。少しだけ、となりにいてくれる？」',
    ] },
    { doing: '音に耳を澄ましている', lines: [
      '「君の足音がしないかなって、聞いてたんだ」',
      '「……あ、やっぱり君だった。聞きまちがいじゃなくて、よかった」',
      '「静かだったから、風の音を数えてたの。君の声が聞けて、ほっとした」',
    ] },
    { doing: 'シャボン玉を目で追っている', lines: [
      '「シャボン玉、ひとつだけ飛んできたんだ。どこから来たのかな」',
      '「消えちゃう前に、君にも見せたいなって思ってたの」',
      '「あんなふうに軽く飛べたらなあって、見てたんだ」',
    ] },
    { doing: '地面に落書きをしている', lines: [
      '「することがなくて、ぐるぐる描いてた。……君を待ってたんだよ」',
      '「この渦巻き、どこで終わればいいのか、わからなくなっちゃった」',
      '「落書き、見つかっちゃった。君が来たら、続きが描けそう」',
    ] },
    { doing: '小石を積んでいる', lines: [
      '「小石を積んでたの。ひとつ積むたびに、君のことを考えてた」',
      '「こつこつ積んだら、ここまで来たよ。……でも、ちょっと疲れちゃった」',
      '「倒れないように、そーっとね。君が見ててくれると、安心する」',
    ] },
    { doing: '葉っぱを吹いている', lines: [
      '「ふう……。今日は、葉っぱがあんまり飛ばないんだ」',
      '「葉っぱに、君への伝言を頼んでたの。……届いた？」',
      '「ため息じゃないよ。葉っぱを飛ばしてただけ。……ほんとだよ」',
    ] },
    { doing: '水たまりをのぞいている', lines: [
      '「水たまりに、しょんぼりした顔が映ってた。……君が来たら、なおったみたい」',
      '「水の中の子も、君を待ってたんだって」',
      '「のぞきこんでたら、考えごとしちゃった。おかえり」',
    ] },
    { doing: '本棚の本を読んでいる', lines: [
      '「君を待つあいだ、本棚の本を読んでたんだ。……君のお話も、聞きたいな」',
      '「本はね、誰かに開いてもらえると、うれしいんだよ。……よく知ってるの」',
      '「この物語は、もうすぐおしまい。君とのお話は、まだ続くよね？」',
    ] },
    { doing: '花の香りをかいでいる', lines: [
      '「この花、小さいけど、いい香りがするよ。ちょっとだけ元気が出た」',
      '「いい匂いをかぐと、しょんぼりが少しだけ軽くなるんだ」',
      '「君にも、この香りを分けてあげたいなって思ってたの」',
    ] },
  ],
  // 26〜50：ぐったり
  3: [
    { doing: 'すやすや眠っている', lines: [
      '「……ん。あ、君だ……。夢の中でも、会ってたよ」',
      '「すう……。ごめんね、いつのまにか眠ってたみたい」',
      '「もう少し眠れば、元気になるかなって……。来てくれて、ありがとう」',
    ] },
    { doing: '座ってぼんやりしている', lines: [
      '「……あ。ぼんやりしてて、気づかなかった。おかえり……」',
      '「何を考えてたんだっけ……。君の顔を見たら、思い出せそう」',
      '「ここに座って、ずっと君を待ってたの……」',
    ] },
    { doing: '背を向けて横になっている', lines: [
      '「……来てくれたんだ。そっぽを向いてたんじゃ、ないよ……」',
      '「ん……。起き上がるのに、少しだけ時間がかかるの」',
      '「ひとりだと、静かすぎて……。君の声が聞けて、うれしい」',
    ] },
  ],
}

// はじめのドラゴンの一言。自分を「僕」、相手を「君」と呼び、「」は付けない（Sanctuary の DRAGON_TOUCH_LINES と同じ決まり）。
// 生命力100％の絵では、いつも虹色の卵と一緒にいる。
const FIRST_SCENES: Record<Exclude<DragonVitalityBand, '0-25'>, readonly Scene[]> = {
  '100': [
    { doing: '卵のそばで伸びをしている', lines: [
      'おかえり。翼の先まで、思いきり伸ばしていたところだよ。',
      'んんっ……。卵を起こさないように伸びをするのは、なかなか難しいんだ。',
      '体が軽いよ。こんなに気持ちよく伸びられるのは、君のおかげだね。',
    ] },
    { doing: '卵を抱いて、ひなたぼっこをしている', lines: [
      '卵と一緒に、ひなたぼっこをしていたよ。ここは、よく日が当たるんだ。',
      'お日さまで、卵がほんのり温かいよ。君も、ふれてみる？',
      '目を閉じていても、君が来たのは、わかったよ。',
    ] },
    { doing: '卵を抱いて、音に耳を澄ましている', lines: [
      '耳を澄ましていたら、君の足音が聞こえたよ。',
      '静かに……。いま、卵の中から小さな音がした気がするんだ。',
      '風の音の中に、懐かしい声がまじっていたよ。……おかえり。',
    ] },
    { doing: '卵を抱いて、シャボン玉を目で追っている', lines: [
      'シャボン玉が、卵と同じ色に光ったんだ。きれいだったよ。',
      '割れないように、そっと見守っていたところだよ。おかえり。',
      'ふわりと飛んでいくのを見ると、僕も空へ行きたくなるね。',
    ] },
    { doing: '卵のそばで、地面に落書きをしている', lines: [
      '見つかってしまったね。卵に、落書きを見せていたんだ。',
      'ぐるぐると、めぐる形を描いていたんだ。学びも、こうして広がっていくね。',
      '君を待つあいだに描いたんだ。なかなかの出来だと思わない？',
    ] },
    { doing: '卵のそばで、小石を積んでいる', lines: [
      'ひとつずつ、ここまで積めたよ。学びも同じだね。',
      '静かに……。もうひとつ載せたら、新記録なんだ。',
      '急がず、ていねいに。君の歩き方に、少し似ているね。',
    ] },
    { doing: '卵のそばで、葉っぱを吹いて遊んでいる', lines: [
      'ふうっ。見た？　いまの葉っぱ、あんなに遠くまで飛んだよ。',
      '葉っぱを飛ばして、卵に風を教えていたんだ。',
      '息を吹くだけで、こんなに楽しい。元気になるって、いいね。',
    ] },
    { doing: '卵のそばで、水たまりをのぞいている', lines: [
      '水の中にも、僕がいたよ。君も、のぞいてみる？',
      '元気な顔が映っていたんだ。君が取り戻してくれた顔だよ。',
      '水面に空が映っていてね。飛んでいる気分になっていたところだよ。',
    ] },
    { doing: '卵のそばで、本棚の本を読んでいる', lines: [
      '本棚の物語を、卵に読み聞かせていたんだ。',
      '僕も本だからね。開いてもらえるうれしさは、よくわかるんだ。',
      '君と学んだことは、僕の中にあるよ。見たくなったら、いつでも本の姿になるからね。',
    ] },
    { doing: '卵を抱いて、花の香りをかいでいる', lines: [
      'この香りを、覚えておきたくてね。忘れたくないものが、また増えたよ。',
      'いい香りだよ。卵にも、かがせてあげていたんだ。',
      '花が咲いているって、うれしいことだね。おかえり。',
    ] },
  ],
  '76-99': [
    { doing: '伸びをしている', lines: [
      'ううん、と伸びたら、体がずいぶん軽くなったよ。',
      'おかえり。少し体をほぐしていたんだ。空を飛ぶ日も、もう近いかな。',
      'こんなに大きく伸びられたのは、久しぶりだよ。',
    ] },
    { doing: 'ひなたぼっこをしている', lines: [
      'ひなたで、翼を温めていたよ。力がたまっていくのがわかるんだ。',
      '……ああ、君だね。気持ちよくて、うとうとしていたよ。',
      'お日さまの光は、君が届けてくれる学びと、少し似ているね。',
    ] },
    { doing: '音に耳を澄ましている', lines: [
      '耳を澄ますと、庭のいろんな音が聞こえるよ。君の足音もね。',
      'さっき、遠くで鳥が鳴いていたんだ。君にも聞かせたかったな。',
      '聞こえていたよ。君が、ここへ来る音。',
    ] },
    { doing: 'シャボン玉を目で追っている', lines: [
      'シャボン玉を追いかけていたんだ。もう少しで、届きそうだったのに。',
      'どこから飛んできたのかな。七色で、きれいだったよ。',
      '目で追っていたら、君が来た。今日は、いい日だね。',
    ] },
    { doing: '地面に落書きをしている', lines: [
      'ただの落書きだよ。……でも、少しだけ自信作なんだ。',
      'うずまきを描いていたら、考えがまとまってきたよ。',
      '君が来るまでに、もうひとつ描こうと思っていたんだ。早かったね。',
    ] },
    { doing: '小石を積んでいる', lines: [
      '小石を積んでいたんだ。ここまで来ると、崩すのがもったいないね。',
      'あせらず、ひとつずつ。僕の体も、そうやって戻ってきたんだよ。',
      '静かに……よし、載った。君が見ていてくれたおかげだね。',
    ] },
    { doing: '葉っぱを吹いて遊んでいる', lines: [
      'ふう、と吹いたら、葉っぱが旅に出たよ。',
      '息に、力が戻ってきたんだ。ほら、あんなに遠くまで。',
      '風に乗るのって、気持ちよさそうだね。僕も、もうすぐかな。',
    ] },
    { doing: '水たまりをのぞいている', lines: [
      '水に映った翼を見ていたんだ。色が、戻ってきたみたい。',
      '水の中の僕が、先に君に気づいたよ。',
      '小さな水たまりにも、空がまるごと入るんだね。',
    ] },
    { doing: '本棚の本を読んでいる', lines: [
      '本棚の本を読んでいたよ。僕の中のページとは、また違うおもしろさがあるね。',
      'つい、夢中になっていたよ。おかえり。',
      'この本もいいけれど、力がわいてくるのは、君が届けてくれるページなんだ。',
    ] },
    { doing: '花の香りをかいでいる', lines: [
      'この花、いい香りだよ。記憶の奥が、少しくすぐられるような。',
      '香りって、不思議だね。忘れていた景色まで、連れてきてくれる。',
      '花の香りを楽しめるくらい、元気になったよ。ありがとう。',
    ] },
  ],
  '51-75': [
    { doing: '伸びをしている', lines: [
      '……んん。少し、体を伸ばしてみたんだ。まだ、こわばっているね。',
      '君が来る前に、体をほぐしておきたくてね。',
      'ゆっくりなら、伸ばせるようになったよ。',
    ] },
    { doing: 'ひなたぼっこをしている', lines: [
      '日の光に当たっていたんだ。少しずつ、温まってきたよ。',
      'まぶしいけれど、心地いい。もう少しだけ、ここにいるよ。',
      '暖かい場所を見つけたんだ。君も、休んでいって。',
    ] },
    { doing: '音に耳を澄ましている', lines: [
      '何か、聞こえた気がして……。ああ、君だったんだね。',
      '静かだと、小さな音までよく聞こえるよ。',
      '君の声を、待っていたのかもしれない。',
    ] },
    { doing: 'シャボン玉を目で追っている', lines: [
      'シャボン玉が、ひとつ。……見ているうちに、心が静かになったよ。',
      '消えてしまう前に、君にも見せたかったな。',
      'あんなふうに、軽く浮かべたらいいのにね。',
    ] },
    { doing: '地面に落書きをしている', lines: [
      '手持ちぶさたでね。地面に、うずまきを描いていたんだ。',
      '落書きをする力くらいは、戻ってきたよ。',
      'ぐるぐる描いていると、さびしさがまぎれるんだ。……内緒だよ。',
    ] },
    { doing: '小石を積んでいる', lines: [
      '小石を積んでいたんだ。ひとつ載せるたびに、ひと休みだよ。',
      'ゆっくりでも、積めば高くなる。君が教えてくれたことだよ。',
      '崩れても、また積めばいい。そう思えるようになったよ。',
    ] },
    { doing: '葉っぱを吹いている', lines: [
      'ふう……。まだ、葉っぱ一枚を飛ばすのがやっとだよ。',
      'この葉っぱ、君のところまで飛ばそうとしていたんだ。',
      '息を吹く練習をしていたんだ。少しずつ、力が戻ってきているよ。',
    ] },
    { doing: '水たまりをのぞいている', lines: [
      '水に映った顔を見ていたんだ。前より、目に光が戻ってきたかな。',
      'のどがかわいたわけじゃないよ。ただ、空が映っていたから。',
      '水面がゆれて、僕の顔までゆれていたよ。……おかえり。',
    ] },
    { doing: '本棚の本を読んでいる', lines: [
      '本棚の本を、一冊借りていたんだ。君を待つあいだにね。',
      'この物語、まだ途中なんだ。続きを、一緒に見てくれる？',
      '君の歩いてきた道は、この本じゃなくて、僕の中に書いてあるよ。',
    ] },
    { doing: '花の香りをかいでいる', lines: [
      '小さな花だけど、ちゃんと香りがするよ。',
      'この香りをかぐと、少しだけ、息が楽になるんだ。',
      'いい香りだよ。君が来て、もっといい日になったね。',
    ] },
  ],
  '26-50': [
    { doing: '丸くなって眠っている', lines: [
      '……すう。……ん、君だね。よく、眠れたよ。',
      '夢を見ていたんだ。空を飛ぶ夢だったよ……。',
      '眠ると、少しだけ力が戻るんだ。会いに来てくれて、ありがとう。',
    ] },
    { doing: '座ってぼんやりしている', lines: [
      '……考えごとをしていたんだ。来てくれたんだね。',
      'ぼんやりしていたよ。時間が、ゆっくり流れているみたいだ。',
      '座っていられるくらいには、なったよ。君のおかげだね。',
    ] },
    { doing: '背を向けて横になっている', lines: [
      '……ああ、背を向けていてごめんね。少し、横になっていたんだ。',
      '起き上がるから、待っていて。……よし。',
      '風が背中に当たって、心地よかったんだ。……おかえり。',
    ] },
  ],
}

// 「ひとりの時間」の絵がある相棒か（ないときは null：卵、思春期、生命力25％以下）
export function offTimeCompanion({ stage, form, rebelType, asset, firstDragon, vitality }: { stage: number; form: GenreId; rebelType?: EchoRebelTypeId | null; asset?: GenreId | null; firstDragon: boolean; vitality: number }): OffCompanion | null {
  if (!(vitality > 25)) return null
  if (firstDragon) return 'first'
  const art = ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial
  if (stage === 1) return art.infant as OffCompanion
  if (stage !== 2 && stage !== 3) return null
  // タイプや資産が決まっていない古い保存データでは、いつもの絵（echoArt）と同じく、最初の候補にする
  const type = isEchoRebelType(rebelType, form) ? rebelType : art.types[0]
  return stage === 2 ? type : `${type}-${normalizeEchoAsset(asset) ?? 'financial'}`
}

// 相棒の名前から、その姿（段階・形態・タイプ・資産）に戻す。確認用の表示（?off=…&companion=…）で使う
export function offCompanionForm(who: OffCompanion | null | undefined): { stage: 0 | 1 | 2 | 3; form: GenreId | null; rebelType: EchoRebelTypeId | null; asset: GenreId | null } | null {
  if (!who) return null
  if (who === 'first') return { stage: 0, form: null, rebelType: null, asset: null }
  const infant = (Object.keys(ECHO_FORM_ART) as GenreId[]).find((id) => ECHO_FORM_ART[id].infant === who)
  if (infant) return { stage: 1, form: infant, rebelType: null, asset: null }
  const [type, asset] = who.split('-') as [EchoRebelTypeId, GenreId | undefined]
  return { stage: asset ? 3 : 2, form: ECHO_REBEL_TYPES[type].form, rebelType: type, asset: asset ?? null }
}

// いまの生命力の段階に合う絵と、その絵のセリフ。生命力の段階が変わっていたら、その段階の絵になる
export function offTimeArt({ who, pose }: OffTime, vitality: number, name = 'エコー'): OffTimeArt | null {
  let level: string
  let scenes: readonly Scene[]
  if (who === 'first') {
    const { band } = dragonVitalityAppearance(vitality)
    if (band === '0-25') return null
    level = band
    scenes = FIRST_SCENES[band]
  } else {
    const echoLevel = echoVitalityLevel(vitality)
    if (echoLevel === 4) return null
    level = String(echoLevel)
    scenes = ECHO_SCENES[echoLevel]
  }
  const index = pose % scenes.length
  const file = `${who}-${level}-${String(index + 1).padStart(2, '0')}`
  return {
    src: siteUrl(`echo-art/off/${file}.webp`),
    alt: `ひとりで${scenes[index].doing}${name}`,
    lines: scenes[index].lines,
    zoom: OFF_ZOOM[file] ?? null,
  }
}

// ─── サイトを閉じて、また開いたかどうか ───
// sessionStorage は、タブ（アプリ）を閉じると消える。印がなければ「また開いた」とみなして、新しい絵を1つ選ぶ。
// 印は、ふれるまで選んだ絵を覚えておく（サイトの中のほかの画面から戻っても、ふれるまでは同じ絵）。ふれたら「見終わった」にする。
// スマホでは、タブを閉じずに別のアプリへ移ることが多い。30分以上離れていたら、public/meguru/site-seen.js がこの印を消し、
// 開いたままの画面には 'meguru:site-reopened' で知らせる。
const STATE_KEY = 'meguru-off-time-v1'
const LAST_POSE_KEY = 'meguru-off-time-last-v1' // 直前に見せた絵（この端末だけ）。続けて同じ絵にしない
export const SITE_REOPENED_EVENT = 'meguru:site-reopened'
const POSE_CYCLE = 30 // 10枚の段階でも3枚の段階でも、どの絵も同じ割合で出る

let memoryState: string | null = null // sessionStorage を使えないときの控え

function readState(): string | null {
  try { return window.sessionStorage.getItem(STATE_KEY) } catch { return memoryState }
}

function writeState(value: OffTime | null) {
  memoryState = JSON.stringify(value)
  try { window.sessionStorage.setItem(STATE_KEY, memoryState) } catch { /* 控えだけで続ける */ }
}

export function pickOffPose(last: number | null, random = Math.random): number {
  const poses = Array.from({ length: POSE_CYCLE }, (_, index) => index)
    .filter((pose) => last === null || (pose % 10 !== last % 10 && pose % 3 !== last % 3))
  return poses[Math.min(poses.length - 1, Math.floor(random() * poses.length))]
}

// トップページを出すときに呼ぶ。見せる絵があれば返す
export function openOffTime(who: OffCompanion | null): OffTime | null {
  const raw = readState()
  if (raw !== null) {
    try {
      const saved = JSON.parse(raw) as Partial<OffTime> | null
      // 覚えていた絵と相棒が違うとき（進化したあとなど）は、もう見せない
      return saved && saved.who === who && who && Number.isInteger(saved.pose) ? { who, pose: saved.pose as number } : null
    } catch {
      return null
    }
  }
  if (!who) {
    writeState(null)
    return null
  }
  let last: number | null = null
  try {
    const stored = window.localStorage.getItem(LAST_POSE_KEY)
    if (stored !== null && /^\d+$/.test(stored)) last = Number(stored)
  } catch { /* 前の絵がわからなければ、どれでもよい */ }
  const pose = pickOffPose(last)
  try { window.localStorage.setItem(LAST_POSE_KEY, String(pose)) } catch { /* 次に同じ絵が出ることがあるだけ */ }
  const opened = { who, pose }
  writeState(opened)
  return opened
}

export function endOffTime() {
  writeState(null)
}

// 確認用：?off=preview なら、開くたびに「ひとりの時間」の絵から始める。?off=3 のように番号を書くと、その絵。
// &companion=spirit&vitality=60 や &companion=ryujin-human を付けると、その相棒・その生命力で見せる（見せるだけで、記録は変えない）
export type OffTimePreview = { pose: number; who: OffCompanion | null; vitality: number | null }
export function previewOffTime(search: string): OffTimePreview | null {
  const query = new URLSearchParams(search)
  const off = query.get('off')
  if (off !== 'preview' && !/^([1-9]|10)$/.test(off ?? '')) return null
  const vitality = query.get('vitality')
  return {
    pose: off === 'preview' ? pickOffPose(null) : Number(off) - 1,
    who: OFF_COMPANIONS.find((id) => id === query.get('companion')) ?? null,
    vitality: vitality !== null && /^\d{1,3}$/.test(vitality) ? Math.min(100, Number(vitality)) : null,
  }
}
