// 会員ごとの学習の記録（localStorage）をサーバーと同期する。どのページでも <head> の最初に、ほかのスクリプトより先に実行される。
// Worker がこの直前に window.__MEGURU_BOOT__（ログイン中の会員・その会員の記録・全員共通の内容）を埋め込む。
//   読み込み時 … サーバーの記録を先に localStorage へ書く。ページのスクリプトは起動時に localStorage を同期で読むため、ここで間に合わせる
//   変更時 … Storage.prototype.setItem / removeItem を包み、同期する鍵が変わったら「未送信」の印を付け、まとめて /api/sync へ送る
//   ほかの端末との食い違い … 鍵ごとに「どの版をもとに変えたか」を添えて送る。サーバーにもっと新しい変更があれば、
//     サーバーの値を残してこの画面を読み込み直す（開いたままの古い画面が、ほかの端末の進み具合を上書きしないように）
//   全員共通の学びのページ … Worker がこのすぐあとに読み込ませる /meguru/shared-books.js が receiveBooks で渡してくる。
//     学びの書（meguru-echo-archive-v1）の catalogBooks に入れる。サーバーへ送る学びの書からは外す（全員分を会員ごとに保存しない）
//   ログアウト … この端末から会員の記録を消す（共用の端末で、次にログインした人に見えないように）
// Worker を通らない開発環境（npm run dev）では __MEGURU_BOOT__ が無いので、何もしない（これまでどおり端末だけに保存）。
// 最初に読み込まれるので、ほかのファイルには頼らない。古い端末でも動くよう ES2019 までの書き方にする（?. や ?? は使わない）。
(() => {
  'use strict'
  const boot = window.__MEGURU_BOOT__
  if (!boot || typeof boot !== 'object' || !boot.member || typeof boot.member.id !== 'string' || !boot.member.id || window.MeguruAccount) return

  const META_KEY = 'meguru-account-sync-v1' // 端末だけの控え（同期しない）
  const COOKIE = '__Host-meguru_sync'
  const RELOAD_FLAG = 'meguru-account-sync-reload-v1' // sessionStorage。食い違いでの再読み込みは1タブ1回まで
  const MEMBER_RELOAD = 'meguru-account-member-reload-v1' // sessionStorage。別の会員の画面だったときの再読み込みの時刻
  const REFRESH_AT = 'meguru-account-refresh-v1' // sessionStorage。ほかの端末の変更を読み込むための再読み込みの時刻
  const NOTICE = 'meguru-account-notice-v1' // sessionStorage。読み込み直したあとに出すお知らせ
  const ARCHIVE_KEY = 'meguru-echo-archive-v1'
  const SYNCED = new Set([
    'meguru-echo-prototype-v1', 'meguru-echo-archive-v1',
    'meguru-salon-profile-v1', 'meguru-salon-profile-registered-v1',
    'meguru-active-scene-v1', 'meguru-book-place-v1',
    'meguru-self-analysis-v1', 'meguru-echo-inheritance-v1', 'meguru-echo-inheritance-applied-v1',
    'meguru-learning-loop-v1', 'meguru-learning-quiz-v1',
    'meguru-video-playback-v1', 'meguru-video-site-progress-v1', 'meguru-video-seen-v1', 'meguru-video-story-guide-seen-v1',
    'meguru-salon-chat-seen-v1', 'meguru-quadrant2-v1', 'meguru-work-treasure-v1', 'meguru-book-opened-v1',
  ])
  const SCENE_KEY = /^meguru-scene\d+-progress-v1$/
  // 同期しないが、会員ごとの内容なので、別の会員の記録を消すときに一緒に消す鍵（チャットの未読のまとめ・通知を出した印）
  const LOCAL_MEMBER_KEYS = new Set(['meguru-salon-chat-summary-v1', 'meguru-salon-chat-toasted-v1'])
  // ほかの端末で変わっても、この画面を読み込み直さなくてよい鍵（再生位置・既読の印・スリープモードの宝箱・本を読んでいた場所・本をひらいた日時など。画面が古くても困らない）
  const QUIET = new Set(['meguru-video-playback-v1', 'meguru-video-seen-v1', 'meguru-salon-chat-seen-v1', 'meguru-work-treasure-v1', 'meguru-book-place-v1', 'meguru-book-opened-v1'])
  // 急いで送らなくてよい鍵（動画の再生中は数秒ごと、本を読んでいた場所は一枚めくるごと、スリープモードの時間は 5 分ごとに変わる）。ほかの変更と一緒に送るか、ページを離れるとき・3分おきに送る
  // （無料プランの書き込みの回数を守る）
  const LAZY = new Set(['meguru-video-playback-v1', 'meguru-video-seen-v1', 'meguru-salon-chat-seen-v1', 'meguru-video-site-progress-v1', 'meguru-work-treasure-v1', 'meguru-book-place-v1', 'meguru-book-opened-v1'])
  const LAZY_DELAY = 180000
  const ALONE = 256000 // これより大きい値（文字数）は、ほかの鍵と一緒にせず単独で送る（大きな値のせいで、ほかの記録が送れなくならないように）
  const BODY_MAX = 3000000 // 1回の送信の上限（UTF-8 のバイト数）。超える分は次の送信に回す。1件でも超える値は送らず、この端末に残す
  const MAX_ITEMS = 80
  const DEBOUNCE = 4000 // 最後の変更から 4 秒待って送る
  const INTERVAL = 20000 // 変更が続いても、送るのは 20 秒に1回まで（無料プランのリクエスト数を守る）
  const BACKOFF = [30000, 60000, 120000, 240000, 300000]
  const TOO_LARGE_WAIT = 3600000 // 保存できる量の上限を超えて断られた鍵は、1時間おいてから送り直す（ページを移っても待つ）
  const LOGOUT_WAIT = 8000 // ログアウトの前に、未送信の記録を送り切るまで待つ長さ
  const GENRES = ['financial', 'human', 'relationship', 'experience']
  const ECHO_BOOK = /^(financial|human|relationship|experience)-[123]$/

  // 右下のチャットの小窓（同じサイトのページを ?embed=chat で中に開いたもの。floating-chat.js）。
  // 小窓は、開いている画面（親）と同じ端末の記録を使う「従う側」：読み込み時にサーバーの記録で localStorage や控えを書きかえない
  // （親の画面が覚えている内容と、控えの版がずれて、ほかの端末の変更を上書きしないように）。全員共通の学びのページも入れ直さない。
  // 小窓で変えた鍵（チャットの既読など）は、ふつうのページと同じく送る。読み込み直すときは、親の画面ごと読み込み直す
  let embedded = false
  try { embedded = window.top !== window && /[?&]embed=chat(?:&|$)/.test(window.location.search) && window.top.location.origin === window.location.origin } catch { embedded = false }
  const reloadPage = () => {
    if (embedded) { try { window.parent.location.reload(); return } catch { /* 親に届かなければ、小窓だけ */ } }
    window.location.reload()
  }

  const m = boot.member
  const member = Object.freeze({ id: m.id, loginId: String(m.loginId || ''), name: String(m.name || ''), role: m.role === 'admin' ? 'admin' : 'member' })
  const isSynced = (key) => SYNCED.has(key) || SCENE_KEY.test(key)
  const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
  const isRev = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
  // 全員共通の学びのページをサーバーで管理しているか（管理者が一度でも保存した）。そのときだけ、送る学びの書から共通のページを外す
  const booksManaged = isObject(boot.content) && isObject(boot.content.revs) && isRev(boot.content.revs['learning-books'])
  const isOwnBook = (book) => Boolean(book) && String(book.id).startsWith('VIDEO-TASK-')

  // 元の getItem / setItem / removeItem を控えておく。サーバーから届いた値は、この元の関数で書く（「未送信」にしない）
  const proto = Storage.prototype
  const originalGet = proto.getItem
  const originalSet = proto.setItem
  const originalRemove = proto.removeItem
  let ls = null
  try { ls = window.localStorage; originalGet.call(ls, META_KEY) } catch { ls = null }
  const rawGet = (key) => originalGet.call(ls, key)
  const rawSet = (key, value) => originalSet.call(ls, key, value)
  const rawRemove = (key) => originalRemove.call(ls, key)

  // 値が変わるときだけ書く（ほかのタブに余計な storage イベントを起こさない）。容量不足でも、ほかの鍵は続ける
  function put(key, value) {
    try {
      if (value === null) { if (rawGet(key) !== null) rawRemove(key) } else if (typeof value === 'string' && rawGet(key) !== value) rawSet(key, value)
      return true
    } catch { return false }
  }

  function keysOf(storage) {
    const keys = []
    try { for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i)) } catch { /* 読めない端末では、消すものもない */ }
    return keys
  }

  // ─── 端末の控え（meta）と cookie ───
  // meta はタブをまたいで共有されるので、使うたびに読み直す（ほかのタブの送信や「未送信」の印を上書きしないため）

  function loadMeta() {
    try {
      const meta = JSON.parse(rawGet(META_KEY) || 'null')
      if (!isObject(meta) || typeof meta.memberId !== 'string') return null
      if (!isObject(meta.dirty)) meta.dirty = {}
      // revs … この端末にある値が、サーバーのどの版か（鍵ごと）。dirty の値は、その変更がもとにした版（古い控えでは true）
      if (!isObject(meta.revs)) meta.revs = {}
      // sent … 送った値の指紋（鍵ごと）。返事を受け取る前にページを離れた送信を、あとで「この端末の変更」と見分ける
      if (!isObject(meta.sent)) meta.sent = {}
      // held … 大きすぎて断られた鍵と、送り直してよい時刻
      if (!isObject(meta.held)) meta.held = {}
      return meta
    } catch { return null }
  }
  const ownMeta = () => { const meta = loadMeta(); return meta && meta.memberId === member.id ? meta : null }
  const saveMeta = (meta) => { try { rawSet(META_KEY, JSON.stringify(meta)); return true } catch { return false } }

  // Worker はこの cookie を見て、次のページで送る記録を差分だけにする。ここで書くので HttpOnly にはしない
  function writeCookie(meta) {
    const value = [String(meta.memberId).replace(/[^A-Za-z0-9_-]/g, ''), meta.rev, meta.contentRev, meta.role].join('.')
    try { document.cookie = `${COOKIE}=${value}; Path=/; Secure; SameSite=Lax; Max-Age=34560000` } catch { /* 次のページで全件が届くだけ */ }
  }
  function deleteCookie() {
    try { document.cookie = `${COOKIE}=; Path=/; Secure; SameSite=Lax; Max-Age=0` } catch { /* 消せなくても先へ進む */ }
  }

  // 会員の記録をこの端末から消す（別の会員がログインしたとき・ログアウトしたとき）。端末の設定などは残す
  function wipeLocal() {
    if (ls) for (const key of keysOf(ls)) if (key === META_KEY || isSynced(key) || LOCAL_MEMBER_KEYS.has(key)) put(key, null)
    try { for (const key of keysOf(window.sessionStorage)) if (key && key.startsWith('meguru-')) window.sessionStorage.removeItem(key) } catch { /* 次へ */ }
    try { window.indexedDB.deleteDatabase('meguru-notify') } catch { /* 通知の控えは次の読み込みで作り直される */ }
  }

  // ─── 読み込み時の反映 ───

  // 全員共通の学びのページ（books は配列）を、学びの書（meguru-echo-archive-v1）の catalogBooks に入れる。
  // 動画のタスクから自動で作ったページ（VIDEO-TASK-*）はこの会員のものなので残す。
  // 学びの書がまだ無い端末（はじめて開く前）では、共通の学びのページだけを入れた最小の学びの書を作る。
  // 動画サイトや各シーンは学びの書の catalogBooks を読むので、作っておかないと公開した内容が届かない。
  // 作るだけなので送信の印（dirty）は付けない。アプリが書き換えたときに、いつもどおり送られる
  // 学びの書が壊れていて読めないときは触らない → false（次のページで入れ直す）
  // sameBooks … 同じ版の共通のページを、前にもこの学びの書に入れた。そのとき、サイトが物語の最初のページを新しい中身（builtInRev）に
  //   直していたら、そのまま残す（古い共通のページで戻すと、開くたびに直しては、学びの書の全体を送り直すことになる）
  function mergeBooks(books, sameBooks) {
    let archive
    if (!Array.isArray(books)) return true
    const raw = rawGet(ARCHIVE_KEY)
    if (raw === null) return put(ARCHIVE_KEY, JSON.stringify({ version: 1, books: [], catalogBooks: books }))
    try { archive = JSON.parse(raw) } catch { return false }
    if (!isObject(archive)) return false
    const local = Array.isArray(archive.catalogBooks) ? archive.catalogBooks : []
    const isRenewed = (mine, source) => sameBooks === true && isObject(mine) && isObject(source) && mine.id === source.id
      && typeof mine.builtInRev === 'string' && typeof source.builtInRev === 'string' && mine.builtInRev > source.builtInRev
    archive.catalogBooks = books.map((book) => local.find((mine) => isRenewed(mine, book)) || book).concat(local.filter(isOwnBook))
    // すでに手に入れたページ（books）も、公開中の内容に直す。会員ごとの記録（手に入れた日・段階・メモなど）はそのまま
    if (Array.isArray(archive.books)) {
      const published = new Map()
      for (const book of books) if (isObject(book) && typeof book.id === 'string' && book.publicationStatus === 'published') published.set(book.id, book)
      archive.books = archive.books.map((owned) => {
        const source = isObject(owned) ? published.get(owned.id) : null
        if (!source || isRenewed(owned, source)) return owned
        const next = Object.assign({}, source, {
          discoveredAt: owned.discoveredAt,
          sharedAt: owned.sharedAt,
          note: owned.note,
          reflections: owned.reflections,
          acquiredStage: owned.acquiredStage,
          taughtStage: owned.taughtStage,
          pageAcquisitions: owned.pageAcquisitions,
          updatedAt: source.updatedAt || owned.updatedAt,
        })
        delete next.draft
        delete next.adminMemo
        return next
      })
    }
    return put(ARCHIVE_KEY, JSON.stringify(archive))
  }

  // サーバーへ送る形。学びの書からは全員共通の学びのページを外す（各端末が shared-books.js から入れ直す）。
  // 同じ値からは、いつも同じ文字列になる（サーバーは文字列が同じなら書き込まない）
  function wireValue(key, value) {
    if (key !== ARCHIVE_KEY || !booksManaged || typeof value !== 'string') return value
    try {
      const archive = JSON.parse(value)
      if (!isObject(archive) || !Array.isArray(archive.catalogBooks)) return value
      return JSON.stringify(Object.assign({}, archive, { catalogBooks: archive.catalogBooks.filter(isOwnBook) }))
    } catch { return value }
  }

  // 控えが無いのに cookie が残り、再読み込みでも直らなかったとき（通常は起きない）は、記録を全件取り直す。
  // ページのスクリプトより先に済ませる必要があるので、ここだけ同期の通信にする
  function pullAll() {
    try {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', '/api/sync', false)
      xhr.setRequestHeader('Content-Type', 'application/json')
      xhr.send(JSON.stringify({ memberId: member.id, baseRev: 0, items: {} }))
      const data = xhr.status === 200 ? JSON.parse(xhr.responseText) : null
      if (data && Number.isInteger(data.rev) && isObject(data.missed)) { if (!isObject(data.revs)) data.revs = {}; return data }
    } catch { /* 下で同期を止める */ }
    return null
  }

  // 戻り値: true … この会員の控えを保存できた（同期を始める）/ 'reload' … 読み込み直す / false … このページでは同期しない
  let archiveReplaced = false // このページで、学びの書をサーバーの値にした（共通の学びのページを入れ直す必要がある）
  function applyBoot() {
    const progress = isObject(boot.progress) ? boot.progress : {}
    const content = isObject(boot.content) ? boot.content : {}
    // チャットの小窓：親の画面がこの会員の控えをもう作っていれば、そのまま使う（サーバーの記録で書きかえない）
    if (embedded && ownMeta()) return true
    let meta = loadMeta()
    if (meta && meta.memberId !== member.id) {
      wipeLocal() // 別の会員の記録が残っている端末。前の人の記録を見せない・混ぜない
      meta = null
    }
    let mode = progress.mode
    let rev = Number(progress.rev)
    let items = isObject(progress.items) ? progress.items : {}
    let revs = isObject(progress.revs) ? progress.revs : {}
    let contentItems = isObject(content.items) ? content.items : null
    if (meta && mode !== 'full' && Number.isInteger(rev) && rev < meta.rev) {
      // この端末はもっと新しい版を持っている（ほかのタブが、このページを作ったあとに送った）。古い差分で戻さない
      mode = 'none'
      rev = meta.rev
      items = {}
      revs = {}
    }
    if (meta && contentItems && Number(content.rev) < meta.contentRev) contentItems = null // 同じく、古い内容で戻さない
    if (!meta && mode !== 'full') {
      // cookie は残ったが localStorage が消えた。cookie を消して読み込み直すと、Worker が全件を送ってくる
      deleteCookie()
      let tried = true
      try { tried = window.sessionStorage.getItem(RELOAD_FLAG) === '1'; if (!tried) window.sessionStorage.setItem(RELOAD_FLAG, '1') } catch { tried = true }
      if (!tried) { window.location.reload(); return 'reload' }
      const pulled = pullAll()
      if (!pulled) return false
      mode = 'full'
      rev = pulled.rev
      items = {}
      revs = pulled.revs
      for (const key of Object.keys(pulled.missed)) if (typeof pulled.missed[key] === 'string') items[key] = pulled.missed[key]
    }
    if (!Number.isInteger(rev) || rev < 0) return false
    const dirty = meta ? meta.dirty : {}
    const known = mode === 'full' ? {} : (meta ? meta.revs : {})
    if (mode === 'full') archiveReplaced = true // 学びの書を全件で受け取り直した（共通のページを入れ直す）
    if (mode === 'full' && !meta && !Object.keys(items).length) {
      // アカウントができる前の記録が残る端末で、はじめてログインした。この端末の記録を引き継いで送る（サーバーには何も無いので、もとの版は 0）
      for (const key of keysOf(ls)) if (isSynced(key)) dirty[key] = 0
    } else if (mode === 'full' || mode === 'delta') {
      // まだ送っていない変更（dirty）は、この端末のほうを残す。サーバーがすでに同じ値なら（閉じる直前の送信が届いていた）印を外す。
      // ただし、その変更がもとにした版よりサーバーのほうが新しければ（ほかの端末が先に変えた）、サーバーの値にする
      if (mode === 'full') for (const key of keysOf(ls)) if (isSynced(key) && !has(items, key) && !has(dirty, key)) put(key, null)
      for (const key of Object.keys(items)) {
        if (!isSynced(key)) continue
        const serverRev = isRev(revs[key]) ? revs[key] : null
        if (has(dirty, key)) {
          if (wireValue(key, rawGet(key)) === items[key]) delete dirty[key]
          else if (serverRev !== null && meta && Array.isArray(meta.sent[key]) && meta.sent[key].includes(fingerprint(items[key]))) {
            // サーバーの新しい版は、この端末が前に送った値（返事を受け取る前にページを離れた）。手元の新しい値を、その版をもとに送る
            dirty[key] = serverRev
          } else if (serverRev !== null && isRev(dirty[key]) && serverRev > dirty[key]) { put(key, items[key]); delete dirty[key]; if (key === ARCHIVE_KEY) archiveReplaced = true }
          else continue
        } else if (wireValue(key, rawGet(key)) !== items[key]) {
          put(key, items[key])
          if (key === ARCHIVE_KEY) archiveReplaced = true
        }
        if (serverRev !== null) known[key] = serverRev
      }
    }
    // 全員共通の内容（シーン2の動画URL）。学びのページは shared-books.js で別に届く（receiveBooks）
    let contentRev = Number(content.rev)
    if (!Number.isInteger(contentRev) || contentRev < 0) contentRev = 0
    if (contentItems) {
      if (typeof contentItems['video-learning'] === 'string') put('meguru-video-learning-v1', contentItems['video-learning'])
    } else if (meta && Number.isInteger(meta.contentRev) && meta.contentRev > contentRev) {
      contentRev = meta.contentRev
    }
    // booksRev … 最後に学びの書へ入れた共通の学びのページの版（同じ版なら、ページを開くたびに入れ直さない）
    // 種類が変わった（一般の会員 ↔ 管理者）ときも入れ直す（管理者には下書きを含む一覧が届く）
    const booksRev = !archiveReplaced && meta && meta.role === member.role && isRev(meta.booksRev) ? meta.booksRev : null
    const booksLen = booksRev !== null && Number.isSafeInteger(meta.booksLen) ? meta.booksLen : null
    // sent・held は、まだ未送信の鍵の分だけ引き継ぐ
    const sent = {}
    const held = {}
    if (meta) {
      for (const key of Object.keys(dirty)) {
        if (Array.isArray(meta.sent[key])) sent[key] = meta.sent[key]
        if (meta.held[key]) held[key] = meta.held[key]
      }
    }
    const next = { memberId: member.id, rev, contentRev, role: member.role, booksRev, booksLen, dirty, revs: known, sent, held }
    // 送信全体が大きすぎて断られたあとの待ち（ほかのページで起きたもの）
    if (meta && Number.isFinite(meta.retryAt) && meta.retryAt > Date.now() && meta.retryAt <= Date.now() + TOO_LARGE_WAIT) {
      next.retryAt = meta.retryAt
      retryAt = meta.retryAt
    }
    if (!saveMeta(next)) return false
    writeCookie(next)
    return true
  }

  // ─── 送信 ───

  const listeners = new Set()
  let timer = 0
  let inFlight = null
  let stopped = false // ログインが切れた・ログアウトした
  let bound = false // 起動時にこの会員の控えを保存できた（同期している）
  let again = false // 送信中にまた変更があった
  let warned = false
  let rebased = false // 自分の前の送信とぶつかったので、新しい版をもとに送り直す
  const tooBig = new Map() // 1件でも送れない大きさだった鍵と、そのときの値（値が変わるまで送らない）
  let lastPushAt = 0
  let pendingSince = 0 // 送っていない変更が最初に起きた時刻（変更が続いても 20 秒で一度送る）
  let lazySince = 0 // 急がない鍵（LAZY）だけが変わった時刻（3分たったら送る）
  let failures = 0
  let retryAt = 0

  function emit(status) {
    for (const listener of Array.from(listeners)) { try { listener(status) } catch { /* 表示側の失敗で同期を止めない */ } }
  }

  // ログインが切れた（または別のタブでログアウト・別の会員がログインした）。送るのをやめ、未送信の記録は端末に残す
  function signedOut() {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    emit('signed-out')
    try { window.dispatchEvent(new CustomEvent('meguru:account-signed-out')) } catch { /* 古い端末 */ }
  }

  // この画面の会員と、いまログインしている会員が違う（ログアウト・別の会員のログインのあとに残った古い画面）。
  // 同期を止めて読み込み直す（いまの会員の画面、またはログイン画面になる）。念のため 10 秒に1回まで
  function otherMember() {
    signedOut()
    try {
      const last = Number(window.sessionStorage.getItem(MEMBER_RELOAD)) || 0
      if (Date.now() - last < 10000) return
      window.sessionStorage.setItem(MEMBER_RELOAD, String(Date.now()))
    } catch { return }
    reloadPage()
  }

  // lazy … 急がない鍵（再生位置など）だけの変更。ほかの変更の送信がすでに決まっていれば、それと一緒に送る
  function schedule(lazy) {
    if (stopped) return
    const now = Date.now()
    let due
    if (lazy) {
      if (pendingSince) return
      if (!lazySince) lazySince = now
      due = Math.max(lazySince + LAZY_DELAY, lastPushAt + INTERVAL, retryAt)
    } else {
      if (!pendingSince) pendingSince = now
      due = Math.max(Math.min(now + DEBOUNCE, pendingSince + INTERVAL), lastPushAt + INTERVAL, retryAt)
    }
    clearTimeout(timer)
    timer = setTimeout(() => { timer = 0; push() }, Math.max(0, due - now))
  }

  // 未送信の印が残っている分の送信を決める（起動したとき・送ったあと）
  function scheduleForDirty() {
    const meta = ownMeta()
    if (!meta || stopped) return
    const state = sendable(meta, Date.now())
    if (state.now) {
      schedule(Object.keys(meta.dirty).every((key) => LAZY.has(key) || meta.held[key]))
    } else if (state.wake && !timer) {
      // 断られた鍵だけが残っている。待ち時間が過ぎたら送り直す
      timer = setTimeout(() => { timer = 0; push() }, Math.min(Math.max(0, state.wake - Date.now()) + 1000, TOO_LARGE_WAIT + 1000))
    }
  }

  // BODY_MAX を超えるか（日本語は 1 文字 3 バイトまでなので、文字数の 3 倍が収まれば数えずに済む）
  const overBody = (text) => text.length * 3 > BODY_MAX && (text.length > BODY_MAX || new Blob([text]).size > BODY_MAX)

  // 値の指紋（長さと FNV-1a）。同じ値かどうかを、値そのものを控えずに確かめる
  function fingerprint(value) {
    if (typeof value !== 'string') return 'null'
    let hash = 0x811c9dc5
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i)
      hash = Math.imul(hash, 0x01000193)
    }
    return `${value.length}:${(hash >>> 0).toString(36)}`
  }

  // 断られて待っている鍵か（消す変更はいつでも送る）。待ち時間が過ぎた印は外す
  function isHeld(meta, key, value, now) {
    const until = meta.held[key]
    if (!until) return false
    if (value === null || !(until > now) || until > now + TOO_LARGE_WAIT) { delete meta.held[key]; return false }
    return true
  }

  // いま送れる、未送信の鍵があるか。無いときは、待っている鍵の送り直しの時刻（無ければ 0）
  function sendable(meta, now) {
    let wake = 0
    for (const key of Object.keys(meta.dirty)) {
      if (!isSynced(key)) continue
      const raw = rawGet(key)
      if (tooBig.has(key) && tooBig.get(key) === raw) continue
      if (isHeld(meta, key, raw === null ? null : raw, now)) { wake = wake ? Math.min(wake, meta.held[key]) : meta.held[key]; continue }
      return { now: true, wake: 0 }
    }
    return { now: false, wake }
  }

  function push() {
    if (inFlight) { again = true; return inFlight }
    if (stopped || !bound) return Promise.resolve(false)
    clearTimeout(timer)
    const meta = ownMeta()
    if (!meta) { signedOut(); return Promise.resolve(false) }
    const now = Date.now()
    const skipped = [] // 大きすぎて送れない鍵（この端末に残す）
    const candidates = [] // [鍵, この端末の値, 送る値（学びの書は共通のページを外した形）]
    for (const key of Object.keys(meta.dirty)) {
      const raw = isSynced(key) ? rawGet(key) : undefined
      if (raw === undefined) continue
      if (tooBig.has(key) && tooBig.get(key) === raw) { skipped.push(key); continue }
      tooBig.delete(key)
      if (isHeld(meta, key, raw, now)) { skipped.push(key); continue }
      const value = wireValue(key, raw)
      if (value !== null && value.length > BODY_MAX) { tooBig.set(key, raw); skipped.push(key) } else candidates.push([key, raw, value])
    }
    const deferred = new Set() // 今回は収まらないので、次の送信に回す鍵
    let items
    let local // 送った時点のこの端末の値（送っているあいだに変わったかを確かめる）
    let more
    let body = ''
    for (;;) {
      // 未送信になった順に選ぶ。大きな値（ALONE より大きい）は単独で送る（先頭に来たら、それだけを送る）
      items = {}
      local = {}
      more = false
      let alone = false
      for (const [key, raw, value] of candidates) {
        const count = Object.keys(items).length
        const big = value !== null && value.length > ALONE
        if (deferred.has(key) || alone || count >= MAX_ITEMS || (big && count)) { more = true; continue }
        if (big) alone = true
        items[key] = value
        local[key] = raw
      }
      const keys = Object.keys(items)
      if (!keys.length) {
        if (!deferred.size) break
        deferred.clear() // 選んだ値が送れないと分かって外れた。回していた鍵を選び直す
        continue
      }
      // memberId … この画面の会員。ログインしている会員と違えば、サーバーは受け取らない（409）
      // bases … 鍵ごとの、変更のもとにした版（サーバーにもっと新しい変更があれば、上書きせずに知らせてくる）
      const bases = {}
      for (const key of keys) if (isRev(meta.dirty[key])) bases[key] = meta.dirty[key]
      body = JSON.stringify({ memberId: member.id, baseRev: meta.rev, items, bases, summary: summary(skipped) })
      if (!overBody(body)) break
      if (keys.length === 1) {
        // 1件でも収まらない値は送れないので、この端末に残す（ほかの鍵は送る。値が変わったら、また確かめる）
        skipped.push(keys[0])
        tooBig.set(keys[0], local[keys[0]])
        candidates.splice(candidates.findIndex((entry) => entry[0] === keys[0]), 1)
      } else {
        // 大きすぎる分は次の送信に回す
        deferred.add(keys.reduce((a, b) => (String(items[b]).length > String(items[a]).length ? b : a)))
      }
    }
    if (skipped.length && !warned) {
      warned = true
      console.warn('[meguru] 大きすぎる記録は保存先に送れないため、この端末だけに残しています:', skipped.join(', '))
    }
    if (!Object.keys(items).length) {
      pendingSince = 0
      lazySince = 0
      saveMeta(meta) // 待ち時間の過ぎた印を外した分
      scheduleForDirty()
      return Promise.resolve(true)
    }
    // 送る値の指紋を控える（返事を受け取る前にページを離れても、次のページが自分の変更だと分かるように）
    for (const key of Object.keys(items)) meta.sent[key] = (Array.isArray(meta.sent[key]) ? meta.sent[key] : []).concat(fingerprint(items[key])).slice(-4)
    saveMeta(meta)

    lastPushAt = Date.now()
    pendingSince = 0
    lazySince = 0
    again = false
    emit('saving')
    let keepalive = false // ページを閉じるときも届くように。ただしブラウザの上限（64 KB）より小さいときだけ
    if (body.length < 60000) { try { keepalive = new Blob([body]).size < 60000 } catch { keepalive = false } }
    inFlight = fetch('/api/sync', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body, keepalive })
      .then((response) => {
        if (response.status === 401) { signedOut(); return 'signed-out' }
        if (response.status === 409) { otherMember(); return 'signed-out' }
        if (!response.ok) throw Object.assign(new Error(`sync ${response.status}`), { status: response.status })
        return response.json().then((data) => {
          if (!isObject(data)) throw new Error('sync response')
          saved(local, data)
          failures = 0
          retryAt = 0
          emit('saved')
          return true
        })
      })
      .catch((error) => {
        // 通信できない・サーバーの不調。未送信の印は残したまま、間をあけて送り直す（30秒、60秒…最長5分）
        // 保存できる量の上限を超えた（413）ときは、すぐには直らないので1時間おく
        const status = error && error.status
        if (status >= 400 && status < 500) console.warn('[meguru] 記録の保存を断られました:', error.message)
        if (status === 413) {
          // 送信全体が大きすぎて断られた（ふつうは起きない。鍵ごとの上限は rejected で知らされる）。
          // 1時間おいてから送り直す。待ちの時刻は meta に残すので、ページを移っても待つ
          retryAt = Date.now() + TOO_LARGE_WAIT
          const latest = ownMeta()
          if (latest) { latest.retryAt = retryAt; saveMeta(latest) }
        } else {
          retryAt = Date.now() + BACKOFF[Math.min(failures, BACKOFF.length - 1)]
        }
        failures += 1
        emit('offline')
        return false
      })
      .then((result) => {
        inFlight = null
        if (result !== 'signed-out' && rebased) { rebased = false; schedule(false) } // 自分の前の送信とぶつかった分は、待たずに送り直す
        else if (result !== 'signed-out' && (result === false || again || more)) scheduleForDirty()
        return result === true
      })
    return inFlight
  }

  // sent … 送った鍵と、送った時点のこの端末の値
  function saved(sent, data) {
    const meta = ownMeta()
    if (!meta) return
    const revs = isObject(data.revs) ? data.revs : {}
    const conflicts = isObject(data.conflicts) ? data.conflicts : {}
    const missed = isObject(data.missed) ? data.missed : {}
    const rejected = isObject(data.rejected) ? data.rejected : {}
    const changed = [] // ほかの端末の変更で、この画面の内容が古くなった鍵
    delete meta.retryAt
    const mine = {} // この端末が送った値の指紋（鍵ごと。返事を受け取れなかった前の送信を含む）
    for (const key of Object.keys(sent)) {
      mine[key] = Array.isArray(meta.sent[key]) ? meta.sent[key] : []
      delete meta.sent[key]
      // 大きすぎて保存されなかった。この端末に残し、1時間おいてから送り直す
      if (has(rejected, key)) { meta.held[key] = Date.now() + TOO_LARGE_WAIT; continue }
      if (has(conflicts, key)) continue
      const rev = isRev(revs[key]) ? revs[key] : null
      if (rev !== null) meta.revs[key] = rev
      // 送っているあいだに変わった鍵は、まだ未送信のまま（もとの版は、いま送った版）
      if (rawGet(key) === sent[key]) delete meta.dirty[key]
      else if (rev !== null && has(meta.dirty, key)) meta.dirty[key] = rev
    }
    // 古い画面からの変更だった（ほかの端末が先に変えていた）。サーバーの値を残す
    for (const key of Object.keys(conflicts)) {
      const conflict = conflicts[key]
      if (!isSynced(key) || !isObject(conflict)) continue
      const value = typeof conflict.v === 'string' ? conflict.v : null
      // サーバーの値が、この端末が前に送った値（返事を受け取る前にページを離れた送信）なら、ほかの端末の変更ではない。
      // 手元の新しい値を残し、サーバーの版をもとにして送り直す
      if (has(mine, key) && mine[key].includes(fingerprint(value))) {
        if (isRev(conflict.rev)) {
          meta.revs[key] = conflict.rev
          if (wireValue(key, rawGet(key)) === value) delete meta.dirty[key]
          else if (has(meta.dirty, key)) { meta.dirty[key] = conflict.rev; rebased = true }
        }
        continue
      }
      put(key, value)
      if (key === ARCHIVE_KEY) archiveReplaced = true
      if (isRev(conflict.rev)) meta.revs[key] = conflict.rev
      delete meta.dirty[key]
      if (!QUIET.has(key)) changed.push(key)
    }
    // ほかの端末で変わった分を反映する（この端末の未送信の変更が優先。送るときに、どちらが新しいかをサーバーが確かめる）
    for (const key of Object.keys(missed)) {
      if (!isSynced(key) || has(meta.dirty, key)) continue
      if (wireValue(key, rawGet(key)) !== missed[key]) {
        put(key, missed[key])
        if (key === ARCHIVE_KEY) archiveReplaced = true
        if (!QUIET.has(key)) changed.push(key)
      }
      if (isRev(revs[key])) meta.revs[key] = revs[key]
    }
    // 学びの書をサーバーの値にしたときは、このページで受け取った全員共通の学びのページを入れ直す（まだ無ければ次のページで）
    if (archiveReplaced) {
      if (latestBooks && mergeBooks(latestBooks.books)) { archiveReplaced = false; markBooks(meta, latestBooks.rev) } else meta.booksRev = null
    }
    if (Number.isInteger(data.rev) && data.rev >= 0) meta.rev = data.rev
    if (saveMeta(meta)) writeCookie(meta)
    if (changed.length) refreshPage()
  }

  // ほかの端末の変更を受け取ったので、この画面を読み込み直す（画面が覚えている古い内容で、また上書きしないように）。
  // ログアウト中は読み込み直さない。続けて起きたときは 30 秒に1回まで
  function refreshPage() {
    if (leaving) return
    try {
      const last = Number(window.sessionStorage.getItem(REFRESH_AT)) || 0
      if (Date.now() - last < 30000 && Date.now() >= last) return
      window.sessionStorage.setItem(REFRESH_AT, String(Date.now()))
      window.sessionStorage.setItem(NOTICE, 'ほかの端末での変更を読み込みました。')
    } catch { return }
    reloadPage()
  }

  // タブを隠したとき・ページを離れるときは、待たずに送る
  function pushNow() {
    if (stopped || !bound || inFlight || Date.now() < retryAt) return
    const meta = ownMeta()
    if (meta && Object.keys(meta.dirty).length) push()
  }

  function flush() {
    if (stopped || !bound) return Promise.resolve(false)
    return inFlight ? inFlight.then(() => push()) : push()
  }

  // 送れる記録がなくなるまで続けて送る（ログアウトの前。1回では送り切れないことがある）。deadline を過ぎたらやめる
  async function flushAll(deadline) {
    for (let round = 0; round < 30; round += 1) {
      if (stopped || !bound || Date.now() >= deadline) return false
      if (inFlight) { await inFlight; continue }
      const meta = ownMeta()
      if (!meta || !sendable(meta, Date.now()).now) return true
      if (!(await push())) return false
    }
    return false
  }

  // ─── 管理画面向けの要約（送信のたびに一緒に送る。壊れた記録があっても、ほかの項目は送る） ───

  function readJson(key) {
    try { const value = JSON.parse(rawGet(key) || '{}'); return isObject(value) ? value : {} } catch { return {} }
  }

  function summary(skipped) {
    const s = { v: 1 }
    const part = (build) => { try { build() } catch { /* この項目だけ省く */ } }
    const scene = (n) => readJson(`meguru-scene${n}-progress-v1`)
    const genre = (value) => (GENRES.includes(value) ? value : null)
    const percent = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : fallback)
    part(() => {
      const profile = readJson('meguru-salon-profile-v1')
      const name = typeof profile.displayName === 'string' ? profile.displayName.trim() : ''
      s.playerName = name === 'あなた' ? '' : name.slice(0, 40)
    })
    part(() => { s.registered = rawGet('meguru-salon-profile-registered-v1') === 'true' })
    part(() => {
      const value = Number(readJson('meguru-active-scene-v1').scene)
      s.activeScene = Number.isInteger(value) && value >= 2 && value <= 10 ? value : null
    })
    part(() => {
      // 完了の決め方は public/meguru/scene-return.js の completed() と同じ。ただしシーン9の「あとで」は完了に数えず s9Deferred に分ける
      s.scenes = {}
      for (let n = 2; n <= 10; n += 1) {
        const p = scene(n)
        s.scenes[n] = n === 2 ? Boolean(p.completedAt)
          : n === 6 ? p.nextSceneReady === true
          : n === 7 ? p.homeReturned === true || p.selfAnalysisReady === true
          : n === 9 ? p.introCompleted === true
          : p.completed === true || p.homeReturned === true
      }
      s.s9Deferred = scene(9).deferred === true
    })
    part(() => {
      // エコー（meguru-echo-prototype-v1）。足りない値の補い方は src/App.tsx の loadPrototype、本の姿は src/lib/echo-book.ts と同じ。
      // 生命力は管理画面で表示するときに計算する（src/lib/echo.ts の financialEchoVitalityDecay）ので、ここでは元の値を送る
      const main = readJson('meguru-echo-prototype-v1')
      const s3 = scene(3)
      const s8 = scene(8)
      const stage = [0, 1, 2, 3].includes(main.evolutionStage) ? main.evolutionStage : main.evolved ? 2 : 0
      let form = genre(main.evolutionForm)
      if (!form && stage > 0 && isObject(main.stats)) form = GENRES.reduce((a, b) => (main.stats[b] > main.stats[a] ? b : a), GENRES[0])
      const last = typeof main.financialEchoLastLearningAt === 'string' && Number.isFinite(Date.parse(main.financialEchoLastLearningAt)) ? main.financialEchoLastLearningAt : null
      const applied = typeof main.financialEchoAppliedDecayHours === 'number' && Number.isFinite(main.financialEchoAppliedDecayHours)
        ? Math.max(0, Math.floor(main.financialEchoAppliedDecayHours))
        : last ? Math.floor(Math.max(0, Date.now() - Date.parse(last)) / 3600000) : 0
      let book = null
      if (stage > 0 && ECHO_BOOK.test(String(main.echoBook))) book = main.echoBook
      else if (stage > 0 && s8.bookFormSelected === true && ECHO_BOOK.test(String(s8.bookForm))) book = s8.bookForm
      const name = typeof main.echoCustomName === 'string' ? main.echoCustomName.trim().slice(0, 40) : ''
      s.echo = {
        name: name || null, stage, form,
        eggReceived: main.eggReceived === true || stage > 0,
        dragonCompanion: main.dragonCompanion === true || s3.dragonRevealStarted === true || s3.completed === true,
        rebelType: typeof main.echoRebelType === 'string' ? main.echoRebelType.slice(0, 40) : null,
        adolescentAsset: genre(main.echoAdolescentAsset), book,
        vitality: percent(main.financialEchoVitality, 100), lastLearningAt: last, appliedDecayHours: applied,
        dragonVitality: percent(main.dragonVitality, 0),
        givenPages: Array.isArray(main.dragonGivenBookIds) ? new Set(main.dragonGivenBookIds.filter((id) => typeof id === 'string')).size : 0,
      }
    })
    part(() => {
      // 獲得した学びのページ。段階の数え方は public/meguru/learning-pages.js の acquiredStage と同じ
      const archive = readJson(ARCHIVE_KEY)
      const books = Array.isArray(archive.books) ? archive.books.filter(isObject) : []
      const stages = books.map((book) => { const value = Number(book.acquiredStage); return Number.isFinite(value) ? Math.max(0, Math.min(3, Math.floor(value))) : 0 })
      const atLeast = (stage) => stages.filter((value) => value >= stage).length
      const byGenre = {}
      for (const book of books) if (GENRES.includes(book.genre)) byGenre[book.genre] = (byGenre[book.genre] || 0) + 1
      s.pages = { owned: books.length, beginner: atLeast(1), intermediate: atLeast(2), advanced: atLeast(3), byGenre, answers: Array.isArray(archive.answers) ? archive.answers.length : 0 }
    })
    part(() => {
      // 動画会員サイトの進み具合（public/meguru/video-site.js の readProgress と同じ形。完了は completedAt、視聴は videoWatchedAt）
      const tasks = readJson('meguru-video-site-progress-v1').tasks
      const ids = isObject(tasks) ? Object.keys(tasks).filter((id) => isObject(tasks[id])) : []
      s.videos = { completed: ids.filter((id) => tasks[id].completedAt).slice(0, 1000), watched: ids.filter((id) => tasks[id].videoWatchedAt).length }
    })
    part(() => { s.storyVideos = { first: scene(3).learningCompleted === true, second: scene(4).learningCompleted === true } })
    part(() => {
      // 第2象限（src/lib/quadrant2.ts の loadQuadrant2State と同じ条件で、削除していない習慣を数える）
      const q = readJson('meguru-quadrant2-v1')
      const tasks = Array.isArray(q.tasks) ? q.tasks.filter((task) => task && typeof task.id === 'string' && typeof task.title === 'string' && typeof task.createdOn === 'string') : []
      s.quadrant2 = { active: tasks.filter((task) => typeof task.deletedOn !== 'string').length, treeName: typeof q.treeName === 'string' ? q.treeName.slice(0, 40) : '' }
    })
    if (skipped.length) s.syncSkipped = skipped.slice()
    if (JSON.stringify(s).length > 15000 && s.videos) s.videos.completed = s.videos.completed.slice(0, 200) // サーバーが受け取る要約は 16 KB まで
    return s
  }

  // ─── 起動 ───

  let state = false
  try { state = ls ? applyBoot() : false } catch { state = false } // 思わぬ失敗でも、ページはこれまでどおり動かす（同期だけ止める）
  if (state === 'reload') stopped = true
  bound = state === true

  if (bound) {
    // 書く前に、この端末の控えがまだこのタブの会員のものかを確かめる。
    // 別のタブでログアウト・別の会員がログインしたあとの古いタブは、同期する鍵を書かない（前の人の記録が戻らないように）
    const claim = () => { const meta = ownMeta(); if (!meta) signedOut(); return meta }
    // 未送信の印には、変更のもとになった版（この端末にあった値の版）を残す。すでに未送信なら、最初の版のまま
    const markDirty = (meta, key) => {
      if (!has(meta.dirty, key)) { meta.dirty[key] = isRev(meta.revs[key]) ? meta.revs[key] : 0; saveMeta(meta) }
      schedule(LAZY.has(key))
    }
    proto.setItem = function setItem(key, value) {
      if (this !== ls || arguments.length < 2 || !isSynced(String(key))) return originalSet.apply(this, arguments)
      const name = String(key)
      const text = String(value)
      if (originalGet.call(this, name) === text) return undefined
      const meta = claim()
      if (!meta) return undefined
      originalSet.call(this, name, text) // 容量不足の例外は、これまでどおり呼び出し元へ
      markDirty(meta, name)
      return undefined
    }
    proto.removeItem = function removeItem(key) {
      if (this !== ls || arguments.length < 1 || !isSynced(String(key))) return originalRemove.apply(this, arguments)
      const name = String(key)
      if (originalGet.call(this, name) === null) return undefined
      const meta = claim()
      if (!meta) return undefined
      originalRemove.call(this, name)
      markDirty(meta, name)
      return undefined
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pushNow() })
    window.addEventListener('pagehide', pushNow)
    // 「戻る」で、メモリに残っていた画面がそのまま戻ってきた。そのあいだにログアウト・別の会員のログインがあれば、読み込み直す
    window.addEventListener('pageshow', (event) => { if (event.persisted && !ownMeta()) otherMember() })
    scheduleForDirty() // 前のページで送れなかった分・引き継いだ記録
  }

  // ─── アプリ・会員ページ向けの窓口 ───

  // JSON を返す fetch。失敗したときは、サーバーの日本語のメッセージと status を持つ Error を投げる
  async function api(path, options) {
    const opts = options || {}
    const method = String(opts.method || 'GET').toUpperCase()
    const init = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } }
    if (method !== 'GET' && method !== 'HEAD') {
      init.headers['Content-Type'] = 'application/json' // サーバーは JSON 以外の書き込みを受け付けない
      init.body = opts.body === undefined ? '{}' : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)
    }
    if (opts.signal) init.signal = opts.signal
    let response
    let data = null
    try { response = await fetch(path, init) } catch {
      throw Object.assign(new Error('通信できませんでした。接続を確かめて、もう一度お試しください。'), { status: 0 })
    }
    try { data = await response.json() } catch { data = null }
    if (response.ok) return data
    const message = data && typeof data.error === 'string' && data.error ? data.error
      : response.status === 401 ? 'ログインが切れました。もう一度ログインしてください。' : 'サーバーで問題が起きました。時間をおいてもう一度お試しください。'
    throw Object.assign(new Error(message), { status: response.status })
  }

  let leaving = null
  function logout() {
    if (leaving) return leaving
    leaving = (async () => {
      // 未送信の記録をできるだけ送ってから（最大8秒）、この端末の記録を消す
      try { await Promise.race([flushAll(Date.now() + LOGOUT_WAIT), new Promise((resolve) => setTimeout(resolve, LOGOUT_WAIT))]) } catch { /* 送れなくても進む */ }
      const wasStopped = stopped
      stopped = true
      clearTimeout(timer)
      // サーバーでログアウトできたことを確かめてから消す（届かないままだと、ログインが残ったまま記録だけが消え、次に開くと元に戻る）
      let done = false
      for (let attempt = 0; attempt < 2 && !done; attempt += 1) {
        try {
          const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          done = response.ok || response.status === 401
        } catch { done = false }
      }
      if (!done) {
        stopped = wasStopped
        leaving = null
        if (!stopped) scheduleForDirty()
        throw new Error('ログアウトできませんでした。通信できる場所で、もう一度お試しください。')
      }
      wipeLocal()
      deleteCookie()
      window.location.replace(member.role === 'admin' ? '/admin/login/' : '/login/') // 会員ログインと管理者ログインは別の画面
      return true
    })()
    return leaving
  }

  // 全体管理の保存（管理者だけ）。この画面がもとにした内容の版を添える。ほかの管理者・別のタブが先に保存していれば、サーバーが断る（409）
  const contentBase = isObject(boot.content) && isObject(boot.content.revs) ? Object.assign({}, boot.content.revs) : {}
  async function saveContent(name, body) {
    const base = isRev(contentBase[name]) ? contentBase[name] : 0
    const result = await api('/api/admin/content', { method: 'PUT', body: { name, body, baseRev: base } })
    if (result && isRev(result.rev)) contentBase[name] = result.rev
    return result
  }

  // 全員共通の学びのページを受け取る（/meguru/shared-books.js から。ページのスクリプトより前に呼ばれる）。
  // 前のページと同じ版で、学びの書もそのとき入れたままなら、入れ直さない
  let latestBooks = null
  function markBooks(meta, rev) {
    const raw = rawGet(ARCHIVE_KEY)
    meta.booksRev = isRev(rev) ? rev : null
    meta.booksLen = raw === null ? null : raw.length
  }
  function receiveBooks(books, rev) {
    if (!bound || stopped || !Array.isArray(books)) return false
    latestBooks = { books, rev }
    // チャットの小窓では入れ直さない（学びの書は親の画面が持っている。次に親の画面を開いたときに入る）
    if (embedded) return true
    const meta = ownMeta()
    if (!meta) return false
    const raw = rawGet(ARCHIVE_KEY)
    const sameBooks = !archiveReplaced && isRev(rev) && meta.booksRev === rev
    if (sameBooks && raw !== null && meta.booksLen === raw.length) return true
    if (!mergeBooks(books, sameBooks)) return false
    archiveReplaced = false
    markBooks(meta, rev)
    saveMeta(meta)
    return true
  }

  // ほかの端末の変更を読み込むために読み込み直したときは、画面の下に短く知らせる
  function showNotice() {
    let text = ''
    try { text = window.sessionStorage.getItem(NOTICE) || ''; if (text) window.sessionStorage.removeItem(NOTICE) } catch { text = '' }
    if (!text) return
    const show = () => {
      if (!document.body) return
      const note = document.createElement('div')
      note.setAttribute('role', 'status')
      note.textContent = text
      note.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;max-width:calc(100vw - 32px);'
        + 'padding:10px 16px;border-radius:999px;background:rgba(32,28,24,.92);color:#fff;font:14px/1.5 system-ui,sans-serif;'
        + 'box-shadow:0 6px 20px rgba(0,0,0,.25);pointer-events:none;transition:opacity .4s'
      document.body.appendChild(note)
      setTimeout(() => { note.style.opacity = '0' }, 4000)
      setTimeout(() => { note.remove() }, 4600)
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show, { once: true })
    else show()
  }
  if (bound) showNotice()

  window.MeguruAccount = Object.freeze({
    member,
    isAdmin: member.role === 'admin',
    flush,
    logout,
    saveContent,
    receiveBooks,
    onStatus(callback) {
      if (typeof callback !== 'function') return () => {}
      listeners.add(callback)
      return () => { listeners.delete(callback) }
    },
    api,
  })
})()
