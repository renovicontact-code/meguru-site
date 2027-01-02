(() => {
  'use strict'

  const INITIAL_LEARNING_BOOK_ID = 'ECHO-V1201818908-01'
  const LEGACY_LEARNING_BOOK_ID = 'ECHO-V1204723000-01'
  const DEFAULT_VIDEO_URL = 'https://vimeo.com/1201818908/39b40b2d27?share=copy&fl=sv&fe=ci'
  const title = '豊かな暮らしを支える資産を、四つの役割で考える'
  const source = '添付教材「【修正版】 ECHO-V1201818908-01 豊かな暮らしを支える資産を、四つの役割で考える (1).docx」'
  const clone = (value) => JSON.parse(JSON.stringify(value))

  // 中級・上級の学びのページは、物語のシーン5で「学びのページの一覧」の案内を終えてから獲得できる
  // （それまでは初級だけ。シーン5の案内の最後で解放され、動画会員サイトの AI アシスタントが獲得のしかたを案内する）
  // 獲得のしかた：動画会員サイトで、その級の「学びのページ獲得前クイズ」（選択式3問と記述式1問）に答えて提出する。
  // 正解の数にかかわらず、4問すべてに答えると、その級のページが手に入る（待ち時間はない）
  const STAGES_LOCKED_MESSAGE = '中級・上級のクイズは、物語のシーン5で「学びの書」の案内を最後まで終えると解放されます。'
  // 物語の最初の学びのページ（DEFAULT_BOOK）の中身の版。変えると、獲得済みの写しも新しい中身に置き換わる
  const BUILT_IN_REV = '2027-01-02'
  // サイトに載せる学びのページは、1つの動画に1枚だけ（管理表の「サイト反映」が「反映済み」のページ）。ふつうは、書IDの末尾が 01 のページ。
  // 01 以外のページを載せる動画だけ、ここに { '動画ID': '書ID' } で書く（tools/learning-pages/import_drive_docs.py が書き直す）
  const REFLECTED_PAGES = {}
  const VIDEO_PAGE_ID = /^ECHO-V(\d{6,})-\d{2}$/
  function readSceneProgress(number) {
    try {
      const value = JSON.parse(window.localStorage.getItem(`meguru-scene${number}-progress-v1`) || 'null')
      return value && typeof value === 'object' ? value : {}
    } catch {
      return {}
    }
  }
  function stagesUnlocked() {
    const scene5 = readSceneProgress(5)
    if (scene5.completed === true || typeof scene5.tutorialCompletedAt === 'string') return true
    // シーン5の印がないまま先のシーンを終えている（印ができる前に進んだ）ときも解放する
    for (let number = 6; number <= 10; number += 1) {
      const scene = readSceneProgress(number)
      if (scene.completed === true || scene.homeReturned === true) return true
    }
    return false
  }

  const KNOWLEDGE_RATINGS = {
    Again: '思い出せなかった',
    Hard: '難しかったが思い出せた',
    Good: '思い出せた',
    Easy: 'すぐに思い出せた',
  }
  const JUDGMENT_RATINGS = {
    Again: '判断の視点を挙げられなかった',
    Hard: '難しかったが判断の視点を挙げられた',
    Good: '場面に合わせて考えられた',
    Easy: 'すぐに場面へ応用できた',
  }
  const REFLECTION_RATINGS = {
    Again: 'まだ考えをまとめられなかった',
    Hard: '難しかったが自分の考えを整理できた',
    Good: '自分の考えを整理できた',
    Easy: 'すぐに自分の考えを言葉にできた',
  }

  const volumes = [
    {
      stage: 1,
      displayTitle: 'あなたの暮らしを支えている四つの資産',
      keyPoint: '望む暮らしを考えるときは、お金に加えて、自分の力や時間、人との関わり、経験にも目を向けます。',
      body: `大切な人と過ごした、忘れられない一日を思い出してみてください。その日を支えてくれたものは、家計簿に残った金額だけで説明できるでしょうか。ここでは、暮らしを支える資産を四つの役割に分けて考えます。

預貯金などのお金は「金融資産」。自分の健康や時間、身につけた技術は「人的資産」です。相談したり助け合ったりできる人とのつながりが「関係資産」。自分の中に残る思い出や、挑戦して得た経験が「経験資産」です。

例えば、休日に好きなことを楽しみたいとします。費用を用意するだけでなく、そのための時間や体調、一緒に過ごしたい人との関わりも考えられます。お金の額だけでは、予定を実現するために何が必要かを捉えきれません。

四つを同じだけ増やそうとしなくて大丈夫です。あなたがもう一度過ごしたい一日には、どの資産が役立ちそうでしょうか。`,
      example: '', supplement: '',
      echoResponse: 'ぼくは、君がどんな時間を大切にしたいのかも知りたいな。お金の話から、その先の暮らしまで一緒に考えてみたいよ。',
    },
    {
      stage: 2,
      displayTitle: '一緒に料理をしたら、どんな資産が増える？',
      keyPoint: 'お金を使った先で何ができたかをたどると、自分の力や人とのつながりが果たした役割も見えてきます。',
      body: `材料費は用意できたけれど、作り方が分からない料理があります。得意な友人と一緒に台所に立ったら、食べ終えた後に何が残るでしょう。覚えたこつと、二人で作った思い出。どちらも暮らしを支える資産です。

材料を買うために使ったのは金融資産です。作り方を教えてくれる友人とのつながりは関係資産。自分でも作れるようになったら、人的資産が増えたと言えますね。

それに、「あのとき二人で作った料理、おいしかったね」と後で思い出せる時間も残ります。これが経験資産です。材料費を払って手元のお金は減っても、増えた資産があるんです。

この1週間、お金や時間を使ってよかったと思うことはありますか。誰とのつながりがあったのか、自分の中に何が残ったのかを振り返ると、家計簿には載っていない豊かさが見えてきます。`,
      example: '', supplement: '',
      echoResponse: '一つが増えれば何でもできる、とは限らないところが気になるな。ぼくも、願いを支えるものをいくつか並べてみたいよ。',
    },
    {
      stage: 3,
      displayTitle: '望む暮らしから、これから育てたい資産を選ぶ',
      keyPoint: '自分の望む暮らしに、どんな資産が役立つでしょう。すでに自分が持っているものを、大切な人と一緒に生かすこともできます。',
      body: `楽しみにしていた日帰りの外出が、どうも予定どおりにいきそうにありません。行き先を変えても残したいのは、どんな時間でしょうか。

久しぶりに友人と会って、ゆっくり話すことが楽しみだったとします。交通費を出せるのは金融資産があるから。一緒に出かけたいと思える友人との関係も、時間を取って出かけられる体調も、それぞれ関係資産、人的資産です。

予算は足りても時間が取れないなら、さらにお金を貯めるだけでは予定は決まりません。近い場所で過ごす、別の日にするなど、時間に合う内容を考えられます。反対に時間があっても予算が足りないなら、支出の小さい過ごし方を探すなど、お金の条件を見直す必要があります。

例えば、遠くへ行くのをやめて、近くのお店でゆっくり話すことにしたとします。「あの日、あんな話ができてよかったね」と思い出せるなら、行き先が変わっても、大切にしたかった経験資産は残りますよね。

四つの資産を点数にして、人と比べる必要はありません。すでに持っているもの、これから必要なもの、使い方を変えられるものを整理してみましょう。相手の都合や自分の体調は、思いどおりに決められません。確かめられるところから始めてください。この1か月にもう一度味わいたいと思った経験があれば、そこから考えてみましょう。`,
      example: '', supplement: '',
      echoResponse: 'ぼくは、楽しみにしていたことを、準備の途中で忘れずにいたいな。君が大切にしたい過ごし方に合う選択を、一緒に考えたいよ。',
    },
  ]

  // 物語の最初のページで、付箋を貼る重要な言葉（tools/learning-pages/key-terms.json と同じ。選び方は import_drive_docs.py の KEY_TERMS_FILE のところ）
  const CLOZE_PHRASES = Object.freeze({
    1: ['人的資産', '関係資産', '経験資産'],
    2: ['関係資産', '人的資産', '経験資産', '家計簿には載っていない豊かさ'],
    3: ['さらにお金を貯めるだけ', '経験資産', '人と比べる', '使い方を変えられるもの'],
  })
  // 文章はいまと同じで、付箋の言葉だけが違う版（BUILT_IN_REV）と、そのときの言葉。この版の写しは、言葉だけを入れかえる（refreshBuiltIn）。
  // 文章も変えたときは、ここを空にする（空なら、古い写しは中身ごと置き換わる）
  const WORDS_BEFORE = {
    '2026-12-31': {
      1: ['金融資産', '人的資産', '関係資産', '経験資産'],
      2: ['つながり', '人的資産', '経験資産', '豊かさ'],
      3: ['予算', '経験資産', '体調', '相手の都合'],
    },
  }

  function clozeSegments(body, stage, customPhrases) {
    const text = String(body || '')
    const source = Array.isArray(customPhrases) ? customPhrases : CLOZE_PHRASES[stage] || []
    const phrases = [...new Set(source.map((phrase) => String(phrase || '').trim()).filter(Boolean))]
    const ranges = []
    for (const phrase of phrases) {
      let from = 0
      while (from < text.length) {
        const start = text.indexOf(phrase, from)
        if (start < 0) break
        ranges.push({ phrase, start })
        from = start + phrase.length
      }
    }
    ranges.sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)
    if (!ranges.length) return [{ text, cloze: false }]
    const segments = []
    let cursor = 0
    for (const range of ranges) {
      if (range.start < cursor) continue
      if (range.start > cursor) segments.push({ text: text.slice(cursor, range.start), cloze: false })
      segments.push({ text: range.phrase, cloze: true })
      cursor = range.start + range.phrase.length
    }
    if (cursor < text.length) segments.push({ text: text.slice(cursor), cloze: false })
    return segments
  }

  function renderClozeBody(container, body, stage, customPhrases) {
    container.replaceChildren()
    let hasCloze = false
    const paragraphs = String(body || '').split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean)
    for (const text of paragraphs) {
      const paragraph = document.createElement('p')
      for (const segment of clozeSegments(text, stage, customPhrases)) {
        if (!segment.cloze) {
          paragraph.appendChild(document.createTextNode(segment.text))
          continue
        }
        hasCloze = true
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'learning-cloze'
        button.textContent = segment.text
        button.setAttribute('aria-expanded', 'false')
        button.setAttribute('aria-label', '付箋をはがして、重要な言葉を見る')
        button.addEventListener('click', () => {
          const revealed = button.classList.toggle('is-revealed')
          button.setAttribute('aria-expanded', String(revealed))
          button.setAttribute('aria-label', revealed ? `重要な言葉「${segment.text}」に、もう一度付箋を貼る` : '付箋をはがして、重要な言葉を見る')
        })
        paragraph.appendChild(button)
      }
      container.appendChild(paragraph)
    }
    if (hasCloze) {
      const guide = document.createElement('p')
      guide.className = 'learning-cloze-guide'
      guide.textContent = '重要な言葉に付箋が貼ってあります。付箋をクリック・タップすると、下の言葉が見えます。'
      container.prepend(guide)
    }
    return hasCloze
  }

  const question = (number, evaluationKind, prompt, confirmation, answerExample, selfEvaluation, echoResponse) => ({
    id: `${INITIAL_LEARNING_BOOK_ID}-Q0${number}`,
    number, evaluationKind, prompt, confirmation, answerExample, selfEvaluation, echoResponse,
    kindLabel: evaluationKind === 'recall' ? '知識の想起' : evaluationKind === 'judgment' ? '学びを使った判断' : '個人の振り返り',
    ratingLabels: clone(evaluationKind === 'recall' ? KNOWLEDGE_RATINGS : evaluationKind === 'judgment' ? JUDGMENT_RATINGS : REFLECTION_RATINGS),
    source: `添付教材・共通の質問一覧 Q${number}`,
  })

  const questions = [
    question(1, 'recall',
      '「友達に教わったパンの焼き方」と「分からないときにその友達に聞けること」は、どちらも大切な資産だよ。違いを説明できる？',
      '自分の中に残る力と、相手との間に育つつながりを区別する。',
      '焼き方は自分のスキルだから人的資産。気軽に質問できる仲は関係資産だね。',
      'どこに注目して二つを分けたか言えたかな？',
      '一緒にパンを焼く場面にも、いろんな資産が見えるね。'),
    question(2, 'judgment',
      '友人と旅行したあと、旅費の分だけ貯金は減ったよ。それでも「自分の資産が増えた」と感じるとしたら、旅でどんなことがあったときだと思う？',
      '金融資産の減少と、旅によって得られたかもしれない人的資産・関係資産・経験資産の変化を分けて考える。どれか一つを具体的に説明できればよい。',
      '道に迷ったときに二人で助け合って、困ったときはこの友人に相談できると思えたよ。お互いに頼れる関係が深まったなら、関係資産が増えたと言えそうだね。',
      '旅の中で起きたことと、お金のほかにどんな資産が育ったかを結びつけられたか。',
      '旅のあとに残るものって、貯金の残高だけでは分からないね。'),
    question(3, 'reflection',
      'お金が十分あっても、思い描いた休日を過ごせないとしたら、どんな事情がありそう？',
      'お金だけでは用意しにくい条件を見つける。',
      '友達と出かけるお金はあっても、お互いの休みが合わないと一緒には出かけられないね。',
      '休日のどんな場面でそう感じたか言えたかな？',
      '思い浮かべる休日によって、お金のほかに必要なものも変わるね。'),
    question(4, 'judgment',
      'この1週間、誰かと一緒に過ごしたとき、同じ出来事でも相手と自分で印象に残ったことが違った？ 一緒に料理教室に行った例で考えてもいいよ。',
      '同じ時間を過ごしても、本人が価値を感じるものは違うと考える。',
      '私は新しい切り方を覚えたのがうれしかったけど、友達は二人で失敗して笑い合ったのが一番の思い出かもしれないね。',
      '二人の心に残るものの違いを想像できたかな？',
      '同じ一日も、二人にとって違う宝物になるんだね。'),
    question(5, 'judgment',
      'この1か月を振り返って、これからどんな時間を増やしたい？ そのために四つの資産のどれを、どう育ててみたい？',
      '実感をもとに、望む暮らしと資産をつなぐ。',
      '友人と食卓を囲む時間を増やしたいな。今は支度だけで疲れてしまうから、短い時間で二品作れるようにして、人的資産を育てたいよ。',
      '育てたい資産が暮らしにどう役立つか言えたか。',
      '過ごしたい時間から考えると、どの資産を育てたいかが見えやすいね。'),
  ]

  const DEFAULT_BOOK = {
    id: INITIAL_LEARNING_BOOK_ID,
    title,
    genre: 'financial',
    summary: volumes[0].keyPoint,
    paragraphs: volumes[0].body.split(/\n\s*\n/),
    source,
    origin: 'chest',
    discoveredAt: '2026-11-29T00:00:00.000Z',
    echoResponse: volumes[0].echoResponse,
    reflections: [],
    volumes: volumes.map((volume) => ({ ...volume, clozePhrases: [...(CLOZE_PHRASES[volume.stage] || [])] })),
    questions,
    videoTitle: title,
    videoUrl: DEFAULT_VIDEO_URL,
    publicationStatus: 'published',
    adminMemo: '全動画共通の仮教材。動画ごとの個別教材は後で設定する。',
    builtInRev: BUILT_IN_REV,
  }

  // 物語の最初のページの写し（獲得したページ・学びの書に入れた共通の写し）が古い中身なら、新しい中身に置き換える。
  // 会員ごとの記録（獲得した日・段階・メモ・振り返り）はそのまま。Googleドライブから取り込んだ別ページ（catalog: 'drive'）は触らない
  const BUILT_IN_CONTENT = ['title', 'summary', 'paragraphs', 'echoResponse', 'volumes', 'questions']
  function refreshBuiltIn(book) {
    if (!book || book.id !== INITIAL_LEARNING_BOOK_ID || book.catalog === 'drive' || book.builtInRev === BUILT_IN_REV) return book
    const next = { ...book, builtInRev: BUILT_IN_REV }
    const before = WORDS_BEFORE[book.builtInRev]
    if (before && Array.isArray(book.volumes)) {
      // 管理画面で直した文章や、選びなおした言葉は、そのまま残す
      next.volumes = book.volumes.map((volume) => {
        if (!Array.isArray(volume?.clozePhrases) || volume.clozePhrases.join('\n') !== before[volume.stage]?.join('\n')) return volume
        return { ...volume, clozePhrases: CLOZE_PHRASES[volume.stage].filter((phrase) => [volume.keyPoint, volume.body].some((text) => String(text || '').includes(phrase))) }
      })
      return next
    }
    for (const key of BUILT_IN_CONTENT) next[key] = clone(DEFAULT_BOOK[key])
    return next
  }

  function acquiredStage(book) {
    const value = Number(book?.acquiredStage)
    return Number.isFinite(value) ? Math.max(0, Math.min(3, Math.floor(value))) : 0
  }

  function questionsThrough(book, stage = acquiredStage(book)) {
    if (!stage) return []
    return (book?.questions || []).filter((item) => item.number <= stage + 2).sort((a, b) => a.number - b.number)
  }

  function normalizeOwnedBook(book) {
    const stage = acquiredStage(book) || 1
    const acquisitions = Array.isArray(book.pageAcquisitions) ? book.pageAcquisitions : []
    const normalized = [...acquisitions]
    for (let level = 1; level <= stage; level += 1) {
      if (normalized.some((item) => item.stage === level)) continue
      normalized.push({
        id: `${book.id}-stage-${level}`,
        stage: level,
        acquiredAt: level === 1 ? book.discoveredAt : book.updatedAt || book.discoveredAt,
        reflectedAt: level === 1 ? book.sharedAt || book.discoveredAt : book.updatedAt || book.discoveredAt,
        source: 'legacy',
      })
    }
    const volumes = book.id === INITIAL_LEARNING_BOOK_ID
      ? DEFAULT_BOOK.volumes.map((defaultVolume) => {
        const saved = (book.volumes || []).find((volume) => volume.stage === defaultVolume.stage)
        return { ...defaultVolume, ...saved, displayTitle: saved?.displayTitle || defaultVolume.displayTitle }
      })
      : book.volumes
    return {
      ...book,
      acquiredStage: stage,
      taughtStage: Math.max(Number(book.taughtStage) || 0, stage),
      sharedAt: book.sharedAt || book.discoveredAt,
      pageAcquisitions: normalized.sort((a, b) => a.stage - b.stage),
      reflections: Array.isArray(book.reflections) ? book.reflections : [],
      paragraphs: Array.isArray(book.paragraphs) ? book.paragraphs : [],
      volumes,
    }
  }

  // その動画で、サイトに載せているページの書ID（動画のページでなければ ''）
  function reflectedPageId(bookId) {
    const match = VIDEO_PAGE_ID.exec(String(bookId || ''))
    return match ? REFLECTED_PAGES[match[1]] || `ECHO-V${match[1]}-01` : ''
  }

  // サイトに載せているページか（動画のページでない、管理者が作ったページなども true）
  function isReflectedPage(bookId) {
    const id = reflectedPageId(bookId)
    return !id || id === bookId
  }

  // 以前は、1つの動画のページを何枚も受け取れた（クイズはどのページも同じ）。載せているページを持っている会員は、
  // 同じ動画のほかのページを学びの書から外し、setAsideBooks にとっておく。獲得した級は、載せているページに引き継ぐ。
  // 管理表で載せるページを替えたときは、とっておいたページを学びの書に戻す
  function keepOnePagePerVideo(archive) {
    const kept = Array.isArray(archive.setAsideBooks) ? archive.setAsideBooks.filter((book) => book && typeof book.id === 'string') : []
    if (!kept.length && archive.books.every((book) => isReflectedPage(book.id))) return archive
    const books = new Map(archive.books.map((book) => [book.id, book]))
    const aside = new Map(kept.map((book) => [book.id, book]))
    for (const book of kept) {
      if (!isReflectedPage(book.id)) continue
      if (!books.has(book.id)) books.set(book.id, normalizeOwnedBook(book))
      aside.delete(book.id)
    }
    const moved = new Set()
    for (const book of [...books.values()]) {
      if (isReflectedPage(book.id)) continue
      const target = books.get(reflectedPageId(book.id))
      if (!target) continue
      books.delete(book.id)
      aside.set(book.id, book)
      moved.add(book.id)
      const stage = acquiredStage(book)
      if (stage <= acquiredStage(target)) continue
      const earned = target.pageAcquisitions.map((item) => item.stage)
      books.set(target.id, normalizeOwnedBook({
        ...target,
        acquiredStage: stage,
        taughtStage: Math.max(Number(target.taughtStage) || 0, stage),
        updatedAt: book.updatedAt || target.updatedAt,
        pageAcquisitions: [
          ...target.pageAcquisitions,
          ...(book.pageAcquisitions || []).filter((item) => item.stage <= stage && !earned.includes(item.stage)).map((item) => ({ ...item, id: `${target.id}-stage-${item.stage}` })),
        ],
      }))
    }
    // 外したページの、まだ答えていない日々の問いかけは出題し直す（答えた記録は残す）
    const answered = new Set(archive.answers.map((answer) => answer.assignmentId))
    const next = {
      ...archive,
      books: [...books.values()],
      dailyAssignments: archive.dailyAssignments.filter((item) => !moved.has(item.bookId) || answered.has(item.id)),
      setAsideBooks: [...aside.values()],
    }
    if (!aside.size) delete next.setAsideBooks
    return next
  }

  function migrateArchive(input) {
    const archive = input && typeof input === 'object' ? input : {}
    // 古い最初のページ（旧ID）だけを移す。Googleドライブから取り込んだ同じIDのページ（catalog: 'drive'）は、別のページなので移さない
    const isLegacy = (book) => Boolean(book) && book.id === LEGACY_LEARNING_BOOK_ID && book.catalog !== 'drive'
    const oldBook = [...(archive.books || []), ...(archive.catalogBooks || [])].find(isLegacy)
    // 回答・日々の問い・復習の記録は、古いページを持っているときだけ移す（取り込んだページの記録は、そのまま）
    const legacyOwned = (archive.books || []).some(isLegacy)
    const mapId = (id) => legacyOwned && id === LEGACY_LEARNING_BOOK_ID ? INITIAL_LEARNING_BOOK_ID : id
    const mapQuestionId = (id) => legacyOwned && typeof id === 'string' && id.startsWith(`${LEGACY_LEARNING_BOOK_ID}-Q`)
      ? `${INITIAL_LEARNING_BOOK_ID}-Q${id.slice(`${LEGACY_LEARNING_BOOK_ID}-Q`.length)}`
      : id
    const migrateBook = (book, owned) => {
      if (!isLegacy(book)) return owned ? normalizeOwnedBook(refreshBuiltIn(book)) : refreshBuiltIn(book)
      const base = clone(DEFAULT_BOOK)
      const migrated = {
        ...base,
        discoveredAt: book.discoveredAt || base.discoveredAt,
        sharedAt: book.sharedAt,
        note: book.note,
        reflections: Array.isArray(book.reflections) ? book.reflections : [],
        acquiredStage: book.acquiredStage,
        taughtStage: book.taughtStage,
        videoUrl: book.videoUrl || base.videoUrl,
        videoTitle: book.videoTitle || base.videoTitle,
        updatedAt: book.updatedAt,
      }
      return owned ? normalizeOwnedBook(migrated) : { ...migrated, acquiredStage: undefined, taughtStage: undefined, sharedAt: undefined, pageAcquisitions: undefined }
    }
    const migrateQuestionSnapshot = (answer) => {
      if (!legacyOwned || answer.bookId !== LEGACY_LEARNING_BOOK_ID) return answer
      const oldQuestionId = answer.questionId
      const legacyQuestion = oldBook?.questions?.find((item) => item.id === oldQuestionId)
      return {
        ...answer,
        bookId: INITIAL_LEARNING_BOOK_ID,
        questionId: mapQuestionId(oldQuestionId),
        legacyBookId: LEGACY_LEARNING_BOOK_ID,
        legacyQuestionId: oldQuestionId,
        questionSnapshot: answer.questionSnapshot || legacyQuestion,
        ratingSchema: answer.selfRating === 5 ? 'legacy-5' : answer.ratingSchema,
      }
    }
    return keepOnePagePerVideo({
      ...archive,
      // 学びの書（echo-archive）は version が 1 でない記録を読み捨てる。動画会員サイトで初めて書いた記録にも付けておく
      version: archive.version === undefined ? 1 : archive.version,
      books: (archive.books || []).map((book) => migrateBook(book, true)),
      catalogBooks: (archive.catalogBooks || []).map((book) => migrateBook(book, false)),
      answers: (archive.answers || []).map(migrateQuestionSnapshot),
      dailyAssignments: (archive.dailyAssignments || []).map((assignment) => ({
        ...assignment,
        bookId: mapId(assignment.bookId),
        questionId: mapQuestionId(assignment.questionId),
      })),
      reviewSessions: Array.isArray(archive.reviewSessions) ? archive.reviewSessions.map((session) => ({ ...session, bookId: mapId(session.bookId) })) : [],
    })
  }

  function currentSlot(now = new Date()) {
    const jst = new Date(now.getTime() + 9 * 3600000)
    const hour = jst.getUTCHours()
    let day = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate())
    let startHour = hour >= 15 ? 15 : 3
    if (hour < 3) { day -= 86400000; startHour = 15 }
    const start = new Date(day + startHour * 3600000 - 9 * 3600000)
    const end = new Date(start.getTime() + 12 * 3600000)
    return {
      key: start.toISOString(),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      period: startHour === 3 ? '03:00〜15:00' : '15:00〜翌03:00',
      label: new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(start),
    }
  }

  function ensureDailyAssignment(input, now = new Date(), random = Math.random) {
    const archive = migrateArchive(input)
    const slot = currentSlot(now)
    const assignments = Array.isArray(archive.dailyAssignments) ? [...archive.dailyAssignments] : []
    const existing = assignments.find((item) => item.slotKey === slot.key)
    if (existing) return { state: archive, assignment: existing, changed: false }
    const candidates = (archive.books || []).filter((book) => acquiredStage(book) > 0 && book.publicationStatus !== 'draft').flatMap((book) => (
      questionsThrough(book).map((item) => ({ bookId: book.id, question: item }))
    ))
    if (!candidates.length) return { state: archive, assignment: null, changed: false }
    const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(Number(random()) * candidates.length)))
    const selected = candidates[index]
    const assignment = {
      id: `daily-${slot.key}`,
      slotKey: slot.key,
      bookId: selected.bookId,
      questionId: selected.question.id,
      questionSnapshot: clone(selected.question),
      createdAt: now.toISOString(),
    }
    assignments.push(assignment)
    return { state: { ...archive, dailyAssignments: assignments }, assignment, changed: true }
  }

  // options.sourceBook … 学びのページの一覧（learning-books/pages/<id>.json）から読み込んだページ。
  //   全員共通の学びのページ（catalogBooks）に同じページがあれば、そちら（管理者が直した内容）を使う。
  //   読み込んだページは catalogBooks に写さない（会員の学びの書には、獲得したページの写しだけを置く）
  function acquireInitialPage(input, now = new Date(), bookId = INITIAL_LEARNING_BOOK_ID, options = {}) {
    const archive = migrateArchive(input)
    const owned = (archive.books || []).find((book) => book.id === bookId)
    if (owned && acquiredStage(owned) >= 1 && owned.pageAcquisitions?.some((item) => item.stage === 1)) {
      return { state: archive, book: owned, acquired: false, changed: false }
    }
    const given = options && options.sourceBook && options.sourceBook.id === bookId ? options.sourceBook : null
    const shared = (archive.catalogBooks || []).find((book) => book.id === bookId)
    // 管理者が下書きにしている共通の写し（管理者にだけ届く）より、公開中の一覧のページを使う
    const sharedUsable = shared && shared.publicationStatus !== 'draft' ? shared : null
    const sourceBook = sharedUsable || given || shared || owned || (bookId === INITIAL_LEARNING_BOOK_ID ? DEFAULT_BOOK : null)
    if (!sourceBook) return { state: archive, book: null, acquired: false, changed: false, error: '学びの項目が見つかりません' }
    if (sourceBook.publicationStatus === 'draft') return { state: archive, book: null, acquired: false, changed: false, error: 'この学びはまだ公開されていません' }
    const timestamp = now.toISOString()
    const pageAcquisition = { id: `${bookId}-stage-1`, stage: 1, acquiredAt: timestamp, reflectedAt: timestamp, source: options?.source === 'quiz' ? 'quiz' : 'initial-learning' }
    const book = normalizeOwnedBook({
      ...clone(sourceBook),
      id: bookId,
      discoveredAt: owned?.discoveredAt || timestamp,
      sharedAt: owned?.sharedAt || timestamp,
      note: owned?.note,
      reflections: owned?.reflections || [],
      acquiredStage: 1,
      taughtStage: 1,
      pageAcquisitions: [pageAcquisition],
      publicationStatus: 'published',
    })
    const books = owned ? archive.books.map((item) => item.id === bookId ? book : item) : [book, ...(archive.books || [])]
    const catalogBooks = shared || (given && sourceBook === given)
      ? archive.catalogBooks || []
      : [{ ...clone(sourceBook), acquiredStage: undefined, taughtStage: undefined, sharedAt: undefined, pageAcquisitions: undefined }, ...(archive.catalogBooks || [])]
    return { state: { ...archive, books, catalogBooks }, book, acquired: true, changed: true }
  }

  // 学びのページの一覧（learning-books）の中身が新しくなったとき、獲得済みのページの写しを新しい中身に置き換える。
  // 会員ごとの記録（獲得した日・段階・メモ・振り返りなど）はそのまま。全員共通の学びのページ（catalogBooks）にある
  // ページは管理者が直した内容なので、ここでは触らない。fresh … 読み込んだページの配列
  function refreshCatalogPages(input, fresh) {
    const archive = migrateArchive(input)
    const latest = new Map((fresh || []).filter((book) => book && typeof book.id === 'string' && book.catalog === 'drive').map((book) => [book.id, book]))
    const shared = new Set((archive.catalogBooks || []).map((book) => book.id))
    let changed = false
    const books = (archive.books || []).map((owned) => {
      const source = latest.get(owned.id)
      if (!source || shared.has(owned.id) || owned.catalog !== 'drive' || owned.catalogRev === source.catalogRev) return owned
      changed = true
      return normalizeOwnedBook({
        ...clone(source),
        discoveredAt: owned.discoveredAt,
        sharedAt: owned.sharedAt,
        note: owned.note,
        reflections: owned.reflections,
        acquiredStage: owned.acquiredStage,
        taughtStage: owned.taughtStage,
        pageAcquisitions: owned.pageAcquisitions,
        updatedAt: owned.updatedAt,
      })
    })
    return { state: changed ? { ...archive, books } : archive, changed }
  }

  // 物語（シーン3・4）で見せる最初のページの、付箋を貼る重要な言葉。保存した写し（物語の記録の learningContent）には
  // 写したときの言葉が入っているので、いまの言葉を使う：管理者が全員共通の学びのページで直した言葉があればそれ、なければ既定の言葉。
  // いまの版より前に保存した写し（builtInRev が古い）は管理者の直しではないので、既定の中身に置きかえてから読む
  function storyClozePhrases(stage = 1) {
    try {
      const archive = JSON.parse(window.localStorage.getItem('meguru-echo-archive-v1') || '{}')
      const shared = refreshBuiltIn((Array.isArray(archive.catalogBooks) ? archive.catalogBooks : []).find((book) => book?.id === INITIAL_LEARNING_BOOK_ID))
      const phrases = shared?.volumes?.find((volume) => volume?.stage === stage)?.clozePhrases
      if (Array.isArray(phrases)) return phrases.filter((phrase) => typeof phrase === 'string')
    } catch { /* 既定の言葉を使う */ }
    return [...(CLOZE_PHRASES[stage] || [])]
  }

  // 中級・上級は、動画会員サイトのクイズで獲得する（学びの書の再復習では獲得しない）。
  // 再復習の記録（reviewSessions・purpose 'review' の回答）は、これまでの記録として読めるように残す
  const REVIEW_RETIRED_MESSAGE = '中級・上級の学びのページは、動画会員サイトでその級のクイズに答えると獲得できます。'
  function beginReview(input) {
    return { state: migrateArchive(input), session: null, error: REVIEW_RETIRED_MESSAGE, retired: true }
  }

  function markRelearned(input, sessionId, now = new Date()) {
    const archive = migrateArchive(input)
    let session = (archive.reviewSessions || []).find((item) => item.id === sessionId)
    if (!session) return { state: archive, session: null, error: '再学習の記録が見つかりません' }
    if (session.relearnedAt) return { state: archive, session, changed: false }
    session = { ...session, relearnedAt: now.toISOString() }
    return {
      state: { ...archive, reviewSessions: archive.reviewSessions.map((item) => item.id === sessionId ? session : item) },
      session, changed: true,
    }
  }

  function submitAnswer(input, request) {
    const archive = migrateArchive(input)
    const answerText = String(request.answer || '').trim()
    if (!answerText) return { state: archive, record: null, error: '回答を入力してください' }
    const book = (archive.books || []).find((item) => item.id === request.bookId)
    const liveQuestion = book?.questions?.find((item) => item.id === request.questionId)
    if (!book || !liveQuestion) return { state: archive, record: null, error: '質問を確認できませんでした' }
    const now = request.now || new Date().toISOString()
    const purpose = request.purpose
    let id
    if (purpose === 'daily') {
      const assignment = (archive.dailyAssignments || []).find((item) => item.id === request.assignmentId)
      if (!assignment || assignment.bookId !== book.id || assignment.questionId !== liveQuestion.id) {
        return { state: archive, record: null, error: 'この日次出題を確認できませんでした' }
      }
      id = `answer-daily-${assignment.id}`
    } else if (purpose === 'review') {
      // 再復習で段階を獲得するしくみは終えた（クイズに置き換えた）。以前に答えた記録だけを返す
      const reviewSession = (archive.reviewSessions || []).find((item) => item.id === request.reviewSessionId)
      const completed = reviewSession && (archive.answers || []).find((item) => item.id === `answer-review-${reviewSession.id}`)
      if (completed) return { state: archive, record: completed, changed: false, earnedStage: completed.earnedStage }
      return { state: archive, record: null, error: REVIEW_RETIRED_MESSAGE, retired: true }
    } else {
      return { state: archive, record: null, error: '回答の用途を確認できませんでした' }
    }
    const existing = (archive.answers || []).find((item) => item.id === id)
    if (existing) return { state: archive, record: existing, changed: false }
    const record = {
      id,
      bookId: book.id,
      questionId: liveQuestion.id,
      questionNumber: liveQuestion.number,
      purpose,
      assignmentId: request.assignmentId,
      answer: answerText,
      answeredAt: now,
      questionSnapshot: clone(liveQuestion),
      ratingSchema: '4-point',
    }
    return {
      state: { ...archive, answers: [...(archive.answers || []), record] },
      record, changed: true,
    }
  }

  // ─── 学びのページ獲得前クイズ ───
  // クイズの中身は learning-books/quizzes/<書ID>.json（{ stages: [{ stage, choices: [{ prompt, options: [A,B,C], answer, explanation }]×3, written: { prompt, examples } }] }）。
  // 会員の回答は、学びの書とは別の記録（QUIZ_KEY）に、ページと級ごとに1つ残す（学びの書を大きくしないため）
  const QUIZ_KEY = 'meguru-learning-quiz-v1'
  const QUIZ_WRITTEN_MAX = 400
  const QUIZ_LETTERS = ['A', 'B', 'C']
  const QUIZ_STAGE_NAMES = ['初級', '中級', '上級']

  function validQuizStage(item) {
    return Boolean(item) && [1, 2, 3].includes(item.stage)
      && Array.isArray(item.choices) && item.choices.length === 3
      && item.choices.every((choice) => choice && typeof choice.prompt === 'string' && choice.prompt.trim()
        && Array.isArray(choice.options) && choice.options.length === 3 && choice.options.every((option) => typeof option === 'string' && option.trim())
        && QUIZ_LETTERS.includes(choice.answer) && typeof choice.explanation === 'string')
      && item.written && typeof item.written.prompt === 'string' && item.written.prompt.trim()
      && Array.isArray(item.written.examples) && item.written.examples.every((example) => typeof example === 'string')
  }

  // 読み込んだクイズのファイルが正しい形か（id は書ID）
  function validQuiz(quiz, id) {
    return Boolean(quiz) && typeof quiz === 'object' && quiz.format === 'meguru-learning-quiz' && quiz.id === id
      && Array.isArray(quiz.stages) && quiz.stages.length === 3 && [1, 2, 3].every((stage) => validQuizStage(quiz.stages.find((item) => item.stage === stage)))
  }

  function quizStageOf(quiz, stage) {
    return (quiz?.stages || []).find((item) => item.stage === stage) || null
  }

  // クイズのあるページか。Googleドライブから取り込んだページ（catalog: 'drive'）と物語の最初のページにはある。
  // 動画の説明から作ったページ（VIDEO-TASK-…）や、管理者が新しく作ったページ（LEARNING-…）にはない（初級だけのページ）
  function hasQuiz(book) {
    if (!book || typeof book.id !== 'string' || !/^ECHO-V\d{6,}-\d{2}$/.test(book.id)) return false
    return book.id === INITIAL_LEARNING_BOOK_ID || book.catalog === 'drive'
  }

  // 次に答えるクイズの級（受け取っていなければ初級。上級まで獲得済みなら 0）
  function nextQuizStage(book) {
    if (!book) return 1
    const stage = acquiredStage(book)
    return stage >= 3 ? 0 : stage + 1
  }

  // そのページの、その級のクイズに答えられるか。reason … 'owned'（獲得済み）／'order'（前の級がまだ）／'locked'（中級・上級が未解放）
  function quizAvailable(input, bookId, stage) {
    const archive = migrateArchive(input)
    const owned = (archive.books || []).find((book) => book.id === bookId)
    const current = owned ? acquiredStage(owned) : 0
    if (![1, 2, 3].includes(stage)) return { ok: false, reason: 'order' }
    if (current >= stage) return { ok: false, reason: 'owned' }
    if (current !== stage - 1) return { ok: false, reason: 'order' }
    if (stage > 1 && !stagesUnlocked()) return { ok: false, reason: 'locked', message: STAGES_LOCKED_MESSAGE }
    return { ok: true }
  }

  // 選択式の採点。picks … ['A','C','B'] のような、選んだ記号の配列
  function scoreQuiz(quizStage, picks) {
    const marks = (quizStage?.choices || []).map((choice, index) => Array.isArray(picks) && picks[index] === choice.answer)
    return { correct: marks.filter(Boolean).length, total: marks.length, marks }
  }

  function quizWritten(text) {
    return String(text || '').replace(/\r\n?/g, '\n').trim().slice(0, QUIZ_WRITTEN_MAX)
  }

  // 4問すべてに答えたか（選択式3問を選び、記述式に1文字以上書いた）
  function quizComplete(picks, written) {
    return Array.isArray(picks) && picks.length === 3 && picks.every((pick) => QUIZ_LETTERS.includes(pick)) && quizWritten(written).length > 0
  }

  function readQuizStore(value) {
    let store = value
    if (typeof value === 'string' || value === null || value === undefined) {
      try { store = JSON.parse(value || 'null') } catch { store = null }
    }
    const results = store && typeof store === 'object' && store.results && typeof store.results === 'object' && !Array.isArray(store.results) ? store.results : {}
    return { version: 1, results: { ...results } }
  }

  function quizResultKey(bookId, stage) {
    return `${bookId}:${stage}`
  }

  // 回答を記録する（同じページ・同じ級は、新しい回答で置き換える）
  function recordQuizResult(value, result) {
    const store = readQuizStore(value)
    const record = {
      bookId: String(result.bookId),
      stage: Number(result.stage),
      quizRev: typeof result.quizRev === 'string' ? result.quizRev : '',
      picks: (result.picks || []).slice(0, 3),
      correct: Number(result.correct) || 0,
      written: quizWritten(result.written),
      submittedAt: result.submittedAt || new Date().toISOString(),
    }
    return { ...store, results: { ...store.results, [quizResultKey(record.bookId, record.stage)]: record } }
  }

  function quizResult(value, bookId, stage) {
    return readQuizStore(value).results[quizResultKey(bookId, stage)] || null
  }

  // クイズを提出したときに、その級のページを獲得する。初級はページそのものを受け取り（sourceBook … 読み込んだページ）、
  // 中級・上級は獲得済みのページに段階を書き足す。戻り値 … { state, book, acquired, error }
  function grantQuizStage(input, request) {
    const archive = migrateArchive(input)
    const bookId = request.bookId
    const stage = Number(request.stage)
    const now = request.now instanceof Date ? request.now : new Date(request.now || Date.now())
    const available = quizAvailable(archive, bookId, stage)
    if (!available.ok) {
      const owned = (archive.books || []).find((book) => book.id === bookId)
      if (available.reason === 'owned') return { state: archive, book: owned, acquired: false, changed: false }
      return { state: archive, book: null, acquired: false, changed: false, error: available.message || 'この級のクイズには、まだ答えられません', reason: available.reason }
    }
    if (stage === 1) return acquireInitialPage(archive, now, bookId, { sourceBook: request.sourceBook, source: 'quiz' })
    const timestamp = now.toISOString()
    let granted = null
    const books = archive.books.map((item) => {
      if (item.id !== bookId) return item
      const acquisitions = Array.isArray(item.pageAcquisitions) ? item.pageAcquisitions.filter((page) => page.stage !== stage) : []
      acquisitions.push({ id: `${item.id}-stage-${stage}`, stage, acquiredAt: timestamp, reflectedAt: timestamp, source: 'quiz' })
      granted = { ...item, acquiredStage: stage, taughtStage: Math.max(Number(item.taughtStage) || 0, stage), pageAcquisitions: acquisitions.sort((a, b) => a.stage - b.stage), updatedAt: timestamp }
      return granted
    })
    return { state: { ...archive, books }, book: granted, acquired: true, changed: true }
  }

  function ratingLabels(item) {
    const base = item?.evaluationKind === 'judgment' ? JUDGMENT_RATINGS : item?.evaluationKind === 'reflection' ? REFLECTION_RATINGS : KNOWLEDGE_RATINGS
    return { ...base, ...(item?.ratingLabels || {}) }
  }

  // エコーに与えたページの記録（dragonGivenBookIds）は、経路ごとに書き方が違う。
  //   学びの書からの一括付与：「本のID-GIFT-段階」／動画で学ぶ流れ：「本のID-LOOP-連番」「本のID-LOOP-連番-STAGE-段階」
  //   シーン4：「learning-page-…」（シーン4で届けた最初のページ）／古い記録：本のIDそのもの（初級）
  // どの書き方でも「この本の、この段階のページを与えたか」を同じように判定する。
  const SCENE4_GIFT_PREFIX = 'learning-page-'
  function escapeRegExp(value) { return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
  function giftId(bookId, stage) { return `${bookId}-GIFT-${stage}` }
  function isPageGiven(givenIds, bookId, stage = 1, scene4BookId = INITIAL_LEARNING_BOOK_ID) {
    if (!Array.isArray(givenIds) || !bookId) return false
    const id = escapeRegExp(bookId)
    const loop = stage === 1 ? new RegExp(`^${id}-LOOP-\\d+$`) : new RegExp(`^${id}-LOOP-\\d+-STAGE-${stage}$`)
    return givenIds.some((item) => typeof item === 'string' && (
      item === giftId(bookId, stage)
      || loop.test(item)
      || (stage === 1 && (item === bookId || (bookId === scene4BookId && item.startsWith(SCENE4_GIFT_PREFIX))))
    ))
  }

  window.MeguruLearningPages = Object.freeze({
    INITIAL_LEARNING_BOOK_ID,
    LEGACY_LEARNING_BOOK_ID,
    DEFAULT_VIDEO_URL,
    DEFAULT_BOOK,
    cloneDefaultBook: () => clone(DEFAULT_BOOK),
    clone,
    acquiredStage,
    questionsThrough,
    isReflectedPage,
    migrateArchive,
    currentSlot,
    ensureDailyAssignment,
    acquireInitialPage,
    refreshCatalogPages,
    beginReview,
    markRelearned,
    REVIEW_RETIRED_MESSAGE,
    STAGES_LOCKED_MESSAGE,
    BUILT_IN_REV,
    QUIZ_KEY,
    QUIZ_WRITTEN_MAX,
    QUIZ_LETTERS,
    QUIZ_STAGE_NAMES,
    validQuiz,
    quizStageOf,
    nextQuizStage,
    hasQuiz,
    quizAvailable,
    scoreQuiz,
    quizWritten,
    quizComplete,
    readQuizStore,
    recordQuizResult,
    quizResult,
    grantQuizStage,
    stagesUnlocked,
    submitAnswer,
    ratingLabels,
    defaultClozePhrases: (stage) => [...(CLOZE_PHRASES[stage] || [])],
    storyClozePhrases,
    // 保存した物語の最初のページの写しを、いまの版の中身にする（古い版の写しだけ。ほかのページはそのまま返す）
    currentBuiltInBook: (book) => refreshBuiltIn(book),
    clozeSegments,
    renderClozeBody,
    giftId,
    isPageGiven,
  })
})()
