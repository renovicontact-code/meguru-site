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
  const STAGES_LOCKED_MESSAGE = '中級・上級の学びのページは、物語のシーン5で「学びの書」の案内を最後まで終えると解放されます。'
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
      displayTitle: title,
      keyPoint: '望む暮らしを考えるときは、お金に加えて、自分の力や時間、人との関わり、経験にも目を向けます。',
      body: `ここでいう資産は、金額で表せる財産だけでなく、暮らしを支えるものを広く捉えた言葉です。四つの役割に分けると、何を大切にしたいかを考えやすくなります。

金融資産は、預貯金などのお金に関わる資産です。人的資産は、自分の健康、使える時間、身に付けた技術や能力であるスキルです。関係資産は、相談したり協力したりできる人とのつながりです。経験資産は、学びや挑戦、楽しんだ時間など、自分の中に残る経験を指します。

例えば、休日に好きなことを楽しみたいとします。費用を用意するだけでなく、そのための時間や体調、一緒に過ごしたい人との関わりも考えられます。お金の額だけでは、予定を実現するために何が必要かを捉えきれません。

四つを同じだけ増やす必要はありません。まずは、どんな暮らしを望み、それを何が支えるのかを分けて考えるための見方です。`,
      example: '', supplement: '',
      echoResponse: 'ぼくは、君がどんな時間を大切にしたいのかも知りたいな。お金の話から、その先の暮らしまで一緒に考えてみたいよ。',
    },
    {
      stage: 2,
      displayTitle: title,
      keyPoint: '四つの資産は役割が異なり、組み合わせることで暮らしの目的を支えます。',
      body: `暮らしを支えるものには、お金に関わる金融資産、健康・時間・スキルという人的資産、人とのつながりという関係資産、学びや挑戦などの経験資産があります。この区別は、一つの数字で豊かさを比べるためのものではありません。

それぞれは、別々に働くだけでなく、互いに関わります。身に付けたスキルを使って作業の手間を減らせれば、別のことに使える時間が生まれるかもしれません。分からないことを相談できる関係は、一人では進めにくい学びを支えることもあります。ただし、スキルやつながりがあれば必ず時間や収入が増える、と決まるわけではありません。

例えば、友人と出かける費用は用意できたのに、日程を合わせていないとします。この場面で確かめたいのは、さらにお金を増やす方法より、使える時間や相手の都合です。同じ予定でも、準備が足りない部分によって必要な対応は変わります。

一方、お金が必要な支払いを、人とのつながりだけで済ませられるとは限りません。四つの役割を知ることは、お金を軽く扱うことでもありません。実現したいことに対して、何が役立ち、何がまだ必要なのかを見分ける考え方です。`,
      example: '', supplement: '',
      echoResponse: '一つが増えれば何でもできる、とは限らないところが気になるな。ぼくも、願いを支えるものをいくつか並べてみたいよ。',
    },
    {
      stage: 3,
      displayTitle: title,
      keyPoint: '望む場面を具体的にし、四つの資産のうち何を用意し、何を大切に使うかを考えます。',
      body: `望む暮らしを考えるときは、金融資産だけでなく、人的資産、関係資産、経験資産にも目を向けます。お金、健康・時間・スキル、人とのつながり、経験には異なる役割があり、どれか一つの量で全体を判断しないことが大切です。

例えば、休日に日帰りで出かけたいとします。金融資産の面では交通費などの予算、人的資産の面では使える時間や無理のない過ごし方、誰かと行くなら関係資産の面では相手の希望や予定を考えます。経験資産の面では、その日に何を楽しみたいのかを考えます。これは全員に旅行を勧める話ではなく、一つの希望を複数の面から捉える例です。

予算は足りても時間が取れないなら、さらにお金を貯めるだけでは予定は決まりません。近い場所で過ごす、別の日にするなど、時間に合う内容を考えられます。反対に時間があっても予算が足りないなら、支出の小さい過ごし方を探すなど、お金の条件を見直す必要があります。

また、作業を短くすることを優先しすぎて、大切にしたかった交流まで削ってしまうなら、目的に戻って考えます。使える時間を増やすことと、その時間をどう過ごしたいかは別の問いです。

四つすべてを点数にしたり、人と比較したりする必要はありません。今の自分が大切にしたい場面に照らして、すでにあるもの、足りないもの、使い方を変えられるものを整理します。人の協力や健康の状態を自分だけで決められるとはせず、確認できる条件から考えていきます。`,
      example: '', supplement: '',
      echoResponse: 'ぼくは、楽しみにしていたことを、準備の途中で忘れずにいたいな。君が大切にしたい過ごし方に合う選択を、一緒に考えたいよ。',
    },
  ]

  const CLOZE_PHRASES = Object.freeze({
    1: [
      '四つの役割',
      '金融資産は、預貯金などのお金に関わる資産',
      '人的資産は、自分の健康、使える時間、身に付けた技術や能力であるスキル',
      '関係資産は、相談したり協力したりできる人とのつながり',
      '経験資産は、学びや挑戦、楽しんだ時間など、自分の中に残る経験',
      '四つを同じだけ増やす必要はありません',
    ],
    2: [
      '別々に働くだけでなく、互いに関わります',
      '使える時間や相手の都合',
      '何が役立ち、何がまだ必要なのかを見分ける考え方',
    ],
    3: [
      'どれか一つの量で全体を判断しないことが大切',
      'さらにお金を貯めるだけでは予定は決まりません',
      '近い場所で過ごす、別の日にする',
      '目的に戻って考えます',
    ],
  })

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
        button.setAttribute('aria-label', '伏せられた重要な言葉を表示する')
        button.addEventListener('click', () => {
          const revealed = button.classList.toggle('is-revealed')
          button.setAttribute('aria-expanded', String(revealed))
          button.setAttribute('aria-label', revealed ? `重要な言葉「${segment.text}」をもう一度隠す` : '伏せられた重要な言葉を表示する')
        })
        paragraph.appendChild(button)
      }
      container.appendChild(paragraph)
    }
    if (hasCloze) {
      const guide = document.createElement('p')
      guide.className = 'learning-cloze-guide'
      guide.textContent = '重要な言葉は黒く伏せられています。隠れた部分をクリック・タップすると表示されます。'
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
      '暮らしを支えるものを考えるとき、預貯金などのお金のほかに、どんなものを資産として挙げられるかな？',
      '健康・時間・スキル、人とのつながり、自分の中に残る経験という三つの役割を確かめる。名称は自分の言葉で表してよい。',
      '元気に動ける体や使える時間、相談できる相手、これまで挑戦して学んだ経験があるよ。',
      'お金以外にも、暮らしを支えるものを異なる役割から思い出せたか。',
      '時間や誰かとのつながりも、ぼくの一日を支えているんだね。'),
    question(2, 'judgment',
      '休日に友人と出かけたいとき、交通費の用意ができたら、出発日を決める前に何を確かめたいかな？',
      '使える時間や体調、相手の希望や予定など、予算だけでは分からない条件に目を向ける。',
      'その日に二人とも時間が取れるか、無理なく出かけられるかを確かめる。',
      'お金が足りている場面で、まだ整っていないかもしれない条件を挙げられたか。',
      'ぼくなら、楽しみにしている相手にも都合のいい日を聞きたいな。'),
    question(3, 'reflection',
      '休日に好きなことを一つ楽しむなら、お金、時間、人とのつながり、経験のうち、君は何を大切にしたい？\n架空の休日を思い浮かべてもいいよ。',
      'どの役割を選んでもよい。希望する過ごし方とのつながりを考えられればよく、実際の予算や交友関係は尋ねない。',
      'たとえば、ゆっくり散歩する休日なら、出費を増やすことより、急がず過ごせる時間を大切にしたいな。',
      '自分で選んだ例に合わせて、大切にしたいものを一つ考えられたか。今は決めないという答えも認める。',
      '何を大切にするかで、同じ休日にもいろんな形がありそうだね。'),
    question(4, 'judgment',
      '仕事の進め方を工夫して作業時間が短くなったら、スキルと時間は、暮らしの中でどう関わったといえるかな？',
      '身に付けた技術が、別のことに使える時間を生む場合があると捉える。収入の増加までは仮定しない。',
      'スキルを使って手間を減らしたことで、空いた時間を休息や別の活動に使えるようになった。',
      '場面で実際に起きた変化を、自動的にお金が増えるという話に広げずに説明できたか。',
      '空いた時間を何に使えるか考えると、工夫が暮らしにどう役立ったか分かるね。'),
    question(5, 'judgment',
      '友人との日帰り旅行で、予算は足りるけれど遠出する時間が取れないとするね。一緒に過ごすのが目的なら、どんな予定に変えられそう？',
      '目的を保ちつつ、時間という条件に合う手段を選ぶ。相手の希望や予定は本人と確かめる。',
      '行き先を近場にしてゆっくり話すか、二人とも時間の取れる別の日にしないか相談する。',
      '足りない条件を見極め、何を楽しみたいかに沿った代案を考えられたか。',
      '行き先を変えても、一緒にいたいという願いは大切にできそうだね。'),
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
      if (!isLegacy(book)) return owned ? normalizeOwnedBook(book) : book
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
    return {
      ...archive,
      books: (archive.books || []).map((book) => migrateBook(book, true)),
      catalogBooks: (archive.catalogBooks || []).map((book) => migrateBook(book, false)),
      answers: (archive.answers || []).map(migrateQuestionSnapshot),
      dailyAssignments: (archive.dailyAssignments || []).map((assignment) => ({
        ...assignment,
        bookId: mapId(assignment.bookId),
        questionId: mapQuestionId(assignment.questionId),
      })),
      reviewSessions: Array.isArray(archive.reviewSessions) ? archive.reviewSessions.map((session) => ({ ...session, bookId: mapId(session.bookId) })) : [],
    }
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
    const pageAcquisition = { id: `${bookId}-stage-1`, stage: 1, acquiredAt: timestamp, reflectedAt: timestamp, source: 'initial-learning' }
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

  function beginReview(input, bookId, now = new Date(), originQuestionId) {
    const archive = migrateArchive(input)
    const book = (archive.books || []).find((item) => item.id === bookId)
    if (!book) return { state: archive, session: null, error: '学びのページが見つかりません' }
    const fromStage = acquiredStage(book)
    if (!fromStage) return { state: archive, session: null, error: '初回の学習を完了してから復習できます' }
    if (fromStage < 3 && !stagesUnlocked()) return { state: archive, session: null, error: STAGES_LOCKED_MESSAGE, locked: true }
    const targetStage = fromStage < 3 ? fromStage + 1 : null
    const id = `review-${bookId}-from-${fromStage}`
    const sessions = Array.isArray(archive.reviewSessions) ? [...archive.reviewSessions] : []
    const existing = sessions.find((item) => item.id === id && !item.completedAt)
    if (existing) return { state: archive, session: existing, changed: false }
    const session = {
      id, bookId, fromStage, targetStage,
      originQuestionId: originQuestionId || undefined,
      startedAt: now.toISOString(), relearnedAt: undefined, completedAt: undefined,
    }
    sessions.push(session)
    return { state: { ...archive, reviewSessions: sessions }, session, changed: true }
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
    let session
    if (purpose === 'daily') {
      const assignment = (archive.dailyAssignments || []).find((item) => item.id === request.assignmentId)
      if (!assignment || assignment.bookId !== book.id || assignment.questionId !== liveQuestion.id) {
        return { state: archive, record: null, error: 'この日次出題を確認できませんでした' }
      }
      id = `answer-daily-${assignment.id}`
    } else if (purpose === 'review') {
      session = (archive.reviewSessions || []).find((item) => item.id === request.reviewSessionId)
      if (session) {
        id = `answer-review-${session.id}`
        const completed = (archive.answers || []).find((item) => item.id === id)
        if (completed) return { state: archive, record: completed, changed: false, earnedStage: completed.earnedStage }
      }
      if (!stagesUnlocked()) return { state: archive, record: null, error: STAGES_LOCKED_MESSAGE, locked: true }
      const stage = acquiredStage(book)
      if (!session || session.bookId !== book.id || !session.relearnedAt || session.fromStage !== stage || session.targetStage !== stage + 1) {
        return { state: archive, record: null, error: '現在の段階に対応する再学習を完了してください' }
      }
      if (liveQuestion.number !== stage + 3) return { state: archive, record: null, error: '現在の段階の復習問題ではありません' }
      id = `answer-review-${session.id}`
    } else {
      return { state: archive, record: null, error: '回答の用途を確認できませんでした' }
    }
    const existing = (archive.answers || []).find((item) => item.id === id)
    if (existing) return { state: archive, record: existing, changed: false, earnedStage: existing.earnedStage }
    const record = {
      id,
      bookId: book.id,
      questionId: liveQuestion.id,
      questionNumber: liveQuestion.number,
      purpose,
      assignmentId: request.assignmentId,
      reviewSessionId: request.reviewSessionId,
      answer: answerText,
      answeredAt: now,
      questionSnapshot: clone(liveQuestion),
      ratingSchema: '4-point',
      earnedStage: purpose === 'review' ? session.targetStage : undefined,
    }
    let books = archive.books
    let reviewSessions = archive.reviewSessions
    if (purpose === 'review') {
      const targetStage = session.targetStage
      books = archive.books.map((item) => {
        if (item.id !== book.id) return item
        const acquisitions = Array.isArray(item.pageAcquisitions) ? [...item.pageAcquisitions] : []
        if (!acquisitions.some((page) => page.stage === targetStage)) {
          acquisitions.push({ id: `${item.id}-stage-${targetStage}`, stage: targetStage, acquiredAt: now, reflectedAt: now, source: 'review', reviewSessionId: session.id })
        }
        return { ...item, acquiredStage: targetStage, taughtStage: Math.max(Number(item.taughtStage) || 0, targetStage), pageAcquisitions: acquisitions, updatedAt: now }
      })
      reviewSessions = archive.reviewSessions.map((item) => item.id === session.id ? { ...item, completedAt: now, answerId: id } : item)
    }
    return {
      state: { ...archive, books, reviewSessions, answers: [...(archive.answers || []), record] },
      record, changed: true, earnedStage: record.earnedStage,
    }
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
    migrateArchive,
    currentSlot,
    ensureDailyAssignment,
    acquireInitialPage,
    refreshCatalogPages,
    beginReview,
    markRelearned,
    STAGES_LOCKED_MESSAGE,
    stagesUnlocked,
    submitAnswer,
    ratingLabels,
    defaultClozePhrases: (stage) => [...(CLOZE_PHRASES[stage] || [])],
    clozeSegments,
    renderClozeBody,
    giftId,
    isPageGiven,
  })
})()
