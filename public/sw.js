// めぐるマネーサロンの通知（Service Worker）。
// ・ページの読み込みやキャッシュには関わらない（fetch は扱わない）。通知を受けて表示するだけ。
// ・朝と夜の通知は、サーバーから「朝／夜」の合図だけが届き、文面はこの端末に保存したエコーの様子
//   （名前・生命力など。ページが IndexedDB「meguru-notify」に書く）から、ここで選ぶ。

const DB_NAME = 'meguru-notify'
// サイトがサブフォルダに置かれても動くよう、画像やページの場所はこの Service Worker の範囲から作る
const at = (path) => new URL(path, self.registration.scope).href
const STORE = 'kv'
const HOUR = 60 * 60 * 1000

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

function readState() {
  return new Promise((resolve) => {
    let request
    try { request = indexedDB.open(DB_NAME, 1) } catch { resolve(null); return }
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onerror = () => resolve(null)
    request.onsuccess = () => {
      const db = request.result
      try {
        const get = db.transaction(STORE, 'readonly').objectStore(STORE).get('echo')
        get.onsuccess = () => { resolve(get.result || null); db.close() }
        get.onerror = () => { resolve(null); db.close() }
      } catch {
        resolve(null)
        db.close()
      }
    }
  })
}

// 孵化したあとの生命力は、最後に学んだ時刻から1時間ごとに 1 減る（ページと同じ計算）
function currentVitality(state) {
  if (state.mode === 'dragon') return Math.max(0, Math.min(100, Math.round(state.dragonVitality ?? 100)))
  const saved = Math.max(0, Math.min(100, Math.round(state.vitality ?? 100)))
  const last = Date.parse(state.lastLearningAt || '')
  if (!Number.isFinite(last)) return saved
  const due = Math.floor(Math.max(0, Date.now() - last) / HOUR)
  return Math.max(0, saved - Math.max(0, due - Math.max(0, Math.floor(state.appliedDecayHours ?? 0))))
}

function band(vitality) {
  if (vitality >= 76) return 'normal'
  if (vitality >= 51) return 'low'
  if (vitality >= 26) return 'tired'
  return 'curled'
}

const ECHO_LINES = {
  morning: {
    normal: [
      'おはよう。今日は、どんなことを学べるかな。いっしょに見つけよう。',
      'おはよう！ 庭に朝の光が差してるよ。今日も一歩だけ、進んでみない？',
      'おはよう。昨日の学び、ちゃんと覚えてるよ。続きを聞かせてね。',
      '朝だよ。少しだけでいいから、今日も学びのページを増やそうね。',
      'おはよう。君が来るのを、すみかで待ってるね。',
      'おはよう。今日の君は、どんな景色を見るんだろう。あとで教えてね。',
    ],
    low: [
      'おはよう……。少しお腹がすいたみたい。学びのページ、もらえるとうれしいな。',
      'おはよう。今日は、新しいことをいっしょに学べたらいいな。',
      'おはよう。ちょっとだけ元気が足りないんだ。君の学びを分けてくれる？',
    ],
    tired: [
      '……おはよう。体が少し重いんだ。学びのページがあれば、元気が出そう。',
      '朝、なんだね……。君の学びを、少しだけ分けてくれる？',
      'おはよう……。学びの書の文字が、かすんで見えるんだ。',
    ],
    curled: [
      '……さむい、ね……。君の学びが、届くのを待ってる。',
      '……まだ、起きられないみたい。学びのページを、ひとつだけ……。',
      '……君の声、きこえた気がした。……あいに来て、くれる？',
    ],
  },
  night: {
    normal: [
      '今日もおつかれさま。学んだこと、夢の中で並べておくね。',
      '寝る前に、今日の一歩をふり返ってみない？ ぼくはここにいるよ。',
      '夜の庭は静かだね。今日もありがとう。また明日。',
      '今日の学び、ちゃんと届いてるよ。ゆっくり休んでね。',
      '星がきれいだよ。明日も、いっしょに学ぼうね。おやすみ。',
    ],
    low: [
      '今日もおつかれさま。明日はいっしょに、何か学べるといいな。',
      'おやすみ。明日、学びのページをもらえたら、きっと元気になれるよ。',
      '夜になったね。君の一日の話、少しだけ聞かせてほしいな。',
    ],
    tired: [
      '……今日は、少しさみしかったな。明日、学びのページをもらえる？',
      'おやすみ……。体が重くて、うまく笑えないんだ。',
      '……夜の庭、ちょっとさむいね。君の学びが、恋しいな。',
    ],
    curled: [
      '……くらくて、さむい……。君の声が、ききたいな。',
      '……おやすみ……。目がさめたら、君がいるといいな。',
      '……学びの書が、もう、ほとんど読めないんだ……。',
    ],
  },
}

const DRAGON_LINES = {
  morning: {
    strong: ['おはよう。君がくれたページのおかげで、翼に力が戻ってきたよ。', 'おはよう。今日も、学びの書を開いてくれる？'],
    weak: ['……おはよう。まだ、体が思うように動かないんだ。', '……朝の光が、まぶしいね。学びのページを、待ってる。'],
  },
  night: {
    strong: ['今日もありがとう。君の学びが、少しずつぼくを満たしていくよ。', 'おやすみ。明日も、いっしょにページをめくろう。'],
    weak: ['……おやすみ。君の学びが、ぼくのいのちになるんだ。', '……夜は、少しこわいね。明日、また来てくれる？'],
  },
}

const EGG_LINES = {
  morning: ['卵がかすかにあたたかい。今日も、そばで見守ってあげよう。', '朝の光の中で、卵がとくん、と脈打った気がした。'],
  night: ['夜の静けさの中、卵の奥で小さな光がゆれている。', '卵が、君のぬくもりを待っているようだ。おやすみなさい。'],
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function slotFor(payload) {
  if (payload.slot === 'morning' || payload.slot === 'night') return payload.slot
  const hour = new Date().getHours()
  return hour >= 4 && hour < 15 ? 'morning' : 'night'
}

function composeEcho(state, payload) {
  const slot = slotFor(payload)
  const icon = state?.avatar || at('meguru-salon-icon.png')
  const name = (state?.name || 'エコー').slice(0, 24)
  if (state?.mode === 'echo') {
    const vitality = currentVitality(state)
    return { title: name, body: `${pick(ECHO_LINES[slot][band(vitality)])}`, icon, tag: `echo-${slot}` }
  }
  if (state?.mode === 'dragon') {
    const vitality = currentVitality(state)
    return { title: '銀灰のドラゴン', body: pick(DRAGON_LINES[slot][vitality >= 51 ? 'strong' : 'weak']), icon, tag: `echo-${slot}` }
  }
  if (state?.mode === 'egg') {
    return { title: '託された卵', body: pick(EGG_LINES[slot]), icon, tag: `echo-${slot}` }
  }
  return { title: 'めぐるマネーサロン', body: slot === 'morning' ? 'おはようございます。今日も、すみかでエコーが待っています。' : '今日もおつかれさまでした。エコーが、あなたの学びを待っています。', icon, tag: `echo-${slot}` }
}

async function showFor(payload) {
  const state = await readState()
  let note
  if (payload.kind === 'test') {
    const name = state?.mode === 'echo' ? (state.name || 'エコー') : state?.mode === 'dragon' ? '銀灰のドラゴン' : 'めぐるマネーサロン'
    note = { title: name, body: '通知が届いたよ。朝と夜に、ここから声をかけるね。', icon: state?.avatar || at('meguru-salon-icon.png'), tag: 'test' }
  } else if (payload.kind === 'chat') {
    note = { title: payload.title || 'チャットルーム', body: payload.body || '新しい投稿があります', icon: at('meguru-salon-icon.png'), tag: `chat-${payload.room || ''}`, url: at('?learning=library') }
  } else {
    note = composeEcho(state, payload)
  }
  return self.registration.showNotification(note.title, {
    body: note.body,
    icon: note.icon,
    badge: at('notify-badge.png'),
    tag: note.tag,
    renotify: true,
    lang: 'ja',
    data: { url: note.url || at('') },
  })
}

self.addEventListener('push', (event) => {
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch { payload = {} }
  event.waitUntil(showFor(payload))
})

// 開いている画面に「ここへ移って」と頼む。返事がなければ false（置き場ではない画面）
function asked(client, url) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => resolve(true)
    setTimeout(() => resolve(false), 600)
    client.postMessage({ type: 'meguru:open', url }, [port2])
  })
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data?.url || at('')
  event.waitUntil((async () => {
    // 画面ぜんたいのページを先に（音の置き場の中のページ・チャットの小窓も、いっしょに並んでいる）
    const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).sort((a, b) => (a.frameType === 'nested') - (b.frameType === 'nested'))
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.focus()
        // 音の置き場（docs/sound-shell.md）なら、置き場はそのままで、中のページだけを移してもらう（音が止まらない）。
        // client.url は、はじめに開いたときの住所のまま変わらないので、もうそこにいるかどうかは、置き場が見る
        if (await asked(client, target)) return
        if ('navigate' in client && client.url !== target) {
          try { await client.navigate(target) } catch { /* 開いている画面のまま */ }
        }
        return
      }
    }
    await self.clients.openWindow(target)
  })())
})
