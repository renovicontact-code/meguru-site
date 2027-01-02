import { useMemo, useState } from 'react'
import {
  AlertCircle, ArrowRight, BookOpen, CheckCircle2, Eye, Feather, Highlighter,
  Link2, LockKeyhole, PenLine, Plus, Search, X,
} from 'lucide-react'
import AnimatedNumber from './AnimatedNumber'
import { PageSheet, Sigil } from './components/Artwork'
import VideoSiteManager from './VideoSiteManager'
import EchoGiftSection from './EchoGiftSection'
import type { EchoGiftResult, EchoGiftState } from './EchoGiftSection'
import { formatDate, GENRES } from './data'
import {
  EVALUATION_LABELS, QUESTION_STAGE, QUESTION_USE, VOLUME_LABELS,
  acquiredStage, hasThreeVolumes, questionIsReady,
  volumeFor, volumeInputCount, volumeIsReady, volumeTitle,
} from './learning'
import { learningPages } from '../lib/learning-pages'
import { accountsEnabled } from '../lib/account'
import type {
  Book, EvaluationKind, GenreId, LearningQuestion, LearningVolume,
  QuestionNumber, RatingCode, VolumeStage,
} from './types'

const allGenres: GenreId[] = ['financial', 'human', 'relationship', 'experience']
const stages: VolumeStage[] = [1, 2, 3]
const questionNumbers: QuestionNumber[] = [1, 2, 3, 4, 5]
const ratingCodes: RatingCode[] = ['Again', 'Hard', 'Good', 'Easy']
type StatusFilter = 'all' | 'acquired' | 'unacquired'
type EditorState = { mode: 'create' } | { mode: 'edit'; id: string } | null
type ManagedBook = Book & { acquired: boolean }
type EditableBook = Book & { volumes: LearningVolume[]; questions: LearningQuestion[] }
type EditorTab = 'basic' | 'volume-1' | 'volume-2' | 'volume-3' | 'questions' | 'preview'

const editorTabs: Array<{ id: EditorTab; label: string }> = [
  { id: 'basic', label: '基本情報' },
  { id: 'volume-1', label: '初級' },
  { id: 'volume-2', label: '中級' },
  { id: 'volume-3', label: '上級' },
  { id: 'questions', label: 'Q1〜Q5' },
  { id: 'preview', label: '回答前後プレビュー' },
]

const assetDescriptions: Record<GenreId, string> = {
  financial: 'お金の仕組みと、暮らしの判断に関わる学び',
  human: '知識や習慣、心身の育て方に関する学び',
  relationship: '人との関わりと、コミュニケーションの学び',
  experience: '出来事の振り返りと、次の一歩に関する学び',
}

const blankVolume = (stage: VolumeStage): LearningVolume => ({ stage, keyPoint: '', body: '', example: '', supplement: '', echoResponse: '', clozePhrases: [] })
const defaultRatings = (kind: EvaluationKind) => learningPages().ratingLabels({ evaluationKind: kind } as LearningQuestion)
const blankQuestion = (number: QuestionNumber, bookId: string): LearningQuestion => {
  const evaluationKind: EvaluationKind = number === 3 ? 'reflection' : number === 2 || number === 5 ? 'judgment' : 'recall'
  return {
    id: `${bookId}-Q0${number}`, number, prompt: '', evaluationKind,
    confirmation: '', answerExample: '', selfEvaluation: '', echoResponse: '', source: '',
    ratingLabels: defaultRatings(evaluationKind),
  }
}

function createDraft(book: ManagedBook | undefined, initialGenre: GenreId): EditableBook {
  const source = book?.draft ? { ...book, ...book.draft } : book
  const id = source?.id ?? `LEARNING-${Date.now().toString(36).toUpperCase()}`
  return {
    id,
    title: source?.title ?? '',
    genre: source?.genre ?? initialGenre,
    summary: source?.summary ?? '',
    paragraphs: source?.paragraphs ? [...source.paragraphs] : [],
    source: source?.source ?? '',
    origin: source?.origin ?? 'self',
    discoveredAt: source?.discoveredAt ?? new Date().toISOString(),
    sharedAt: source?.sharedAt,
    echoResponse: source?.echoResponse ?? '',
    note: source?.note,
    reflections: source?.reflections ?? [],
    videoTitle: source?.videoTitle ?? '',
    videoUrl: source?.videoUrl ?? '',
    adminMemo: source?.adminMemo ?? '',
    updatedAt: source?.updatedAt,
    acquiredStage: source?.acquiredStage,
    taughtStage: source?.taughtStage,
    pageAcquisitions: source?.pageAcquisitions,
    publicationStatus: source?.publicationStatus ?? 'draft',
    // Googleドライブから取り込んだページの印（直して保存しても残す。古いページの移し替えと区別するため）
    catalog: source?.catalog,
    catalogRev: source?.catalogRev,
    // 物語の最初のページの中身の版（直して保存しても残す。残さないと、次に開いたときに元の中身へ戻されてしまう）
    builtInRev: source?.builtInRev,
    volumes: stages.map((stage) => {
      const volume = source ? volumeFor(source, stage) : blankVolume(stage)
      const useInitialDefaults = source?.id === learningPages().INITIAL_LEARNING_BOOK_ID && volume.clozePhrases === undefined
      return {
        ...volume,
        stage,
        clozePhrases: volume.clozePhrases
          ? [...volume.clozePhrases]
          : useInitialDefaults ? learningPages().defaultClozePhrases(stage) : [],
      }
    }),
    questions: questionNumbers.map((number) => {
      const question = source?.questions?.find((item) => item.number === number) ?? blankQuestion(number, id)
      return { ...question, number, ratingLabels: { ...defaultRatings(question.evaluationKind), ...question.ratingLabels } }
    }),
  }
}

function formatDateTime(iso?: string) {
  if (!iso) return '更新日時の記録なし'
  return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <small className="form-error" id={id}>{message}</small> : null
}

function PreviewClozeSegment({ text, cloze }: { text: string; cloze: boolean }) {
  const [revealed, setRevealed] = useState(false)
  if (!cloze) return <>{text}</>
  return <button type="button" className={`learning-cloze${revealed ? ' is-revealed' : ''}`} aria-expanded={revealed} onClick={() => setRevealed((value) => !value)}>{text}</button>
}

const paragraphsOf = (body: string) => body.split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean)

/** その言葉に付箋が貼られるか。付箋は、要点と本文の、その言葉が出てくる所すべてに貼られる（題には貼られない。段落をまたぐ言葉にも貼れない） */
const clozeAppears = (volume: LearningVolume, phrase: string) => [volume.keyPoint, ...paragraphsOf(volume.body)].some((text) => text.includes(phrase))

function ClozeText({ text, stage, phrases }: { text: string; stage: VolumeStage; phrases: string[] }) {
  return <>{learningPages().clozeSegments(text, stage, phrases).map((segment, index) => <PreviewClozeSegment key={`${index}-${segment.text}`} {...segment} />)}</>
}

function ClozeBodyPreview({ body, stage, phrases }: { body: string; stage: VolumeStage; phrases: string[] }) {
  const paragraphs = paragraphsOf(body)
  if (!paragraphs.length) return <p>本文を入力すると、付箋の見た目をここで確認できます。</p>
  return <>{paragraphs.map((paragraph, index) => <p key={index}><ClozeText text={paragraph} stage={stage} phrases={phrases} /></p>)}</>
}

function Editor({ book, initialGenre, existingIds, onCancel, onSave }: {
  book?: ManagedBook
  initialGenre: GenreId
  existingIds: string[]
  onCancel: () => void
  onSave: (book: Book, publish: boolean) => boolean
}) {
  const [draft, setDraft] = useState<EditableBook>(() => createDraft(book, initialGenre))
  const [tab, setTab] = useState<EditorTab>('basic')
  const [activeQuestion, setActiveQuestion] = useState<QuestionNumber>(1)
  const [previewStage, setPreviewStage] = useState<VolumeStage>(1)
  const [previewQuestion, setPreviewQuestion] = useState<QuestionNumber>(1)
  const [previewAnswered, setPreviewAnswered] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  // 要点か本文で選んでいる言葉
  const [clozeSelection, setClozeSelection] = useState<{ stage: VolumeStage; text: string } | null>(null)
  const [clozeInputs, setClozeInputs] = useState<Record<VolumeStage, string>>({ 1: '', 2: '', 3: '' })

  const patch = (next: Partial<EditableBook>) => setDraft((current) => ({ ...current, ...next }))
  const updateVolume = (stage: VolumeStage, field: 'keyPoint' | 'body' | 'example' | 'supplement' | 'echoResponse', value: string) => setDraft((current) => ({ ...current, volumes: current.volumes.map((volume) => volume.stage === stage ? { ...volume, [field]: value } : volume) }))
  const setClozePhrases = (stage: VolumeStage, phrases: string[]) => setDraft((current) => ({ ...current, volumes: current.volumes.map((volume) => volume.stage === stage ? { ...volume, clozePhrases: phrases } : volume) }))
  const captureSelection = (stage: VolumeStage, element: HTMLTextAreaElement) => {
    const text = element.value.slice(element.selectionStart, element.selectionEnd).trim()
    setClozeSelection(text ? { stage, text } : null)
  }
  const addClozePhrase = (stage: VolumeStage, raw: string) => {
    const phrase = raw.trim()
    const key = `volume-${stage}-cloze`
    const volume = draft.volumes.find((item) => item.stage === stage) ?? blankVolume(stage)
    const phrases = volume.clozePhrases ?? []
    let message = ''
    if (!phrase) message = '付箋で隠す言葉を、要点か本文で選択するか、直接入力してください'
    else if (!clozeAppears(volume, phrase)) message = '要点か本文にある言葉と完全一致させてください（段落をまたぐ言葉は選べません）。文字の途中からでも選択できます'
    else if (phrases.includes(phrase)) message = 'この言葉はすでに付箋に指定されています'
    if (message) { setErrors((current) => ({ ...current, [key]: message })); return }
    setClozePhrases(stage, [...phrases, phrase])
    setClozeInputs((current) => ({ ...current, [stage]: '' }))
    setClozeSelection(null)
    setErrors((current) => { const next = { ...current }; delete next[key]; return next })
  }
  const removeClozePhrase = (stage: VolumeStage, phrase: string) => {
    const volume = draft.volumes.find((item) => item.stage === stage)
    setClozePhrases(stage, (volume?.clozePhrases ?? []).filter((item) => item !== phrase))
  }
  const updateQuestion = (number: QuestionNumber, field: keyof Omit<LearningQuestion, 'number'>, value: string) => setDraft((current) => ({
    ...current,
    questions: current.questions.map((question) => {
      if (question.number !== number) return question
      if (field !== 'evaluationKind') return { ...question, [field]: value }
      const evaluationKind = value as EvaluationKind
      return { ...question, evaluationKind, ratingLabels: defaultRatings(evaluationKind) }
    }),
  }))
  const updateRatingLabel = (code: RatingCode, value: string) => setDraft((current) => ({
    ...current,
    questions: current.questions.map((question) => question.number === activeQuestion ? { ...question, ratingLabels: { ...question.ratingLabels, [code]: value } } : question),
  }))
  const changeBookId = (id: string) => setDraft((current) => ({
    ...current, id,
    questions: current.questions.map((question) => ({ ...question, id: question.id === `${current.id}-Q0${question.number}` ? `${id}-Q0${question.number}` : question.id })),
  }))

  const errorTab = (key: string): EditorTab => {
    if (key.startsWith('volume-')) return key.split('-').slice(0, 2).join('-') as EditorTab
    if (key.startsWith('question-')) return 'questions'
    return 'basic'
  }

  const validate = (publish: boolean) => {
    const next: Record<string, string> = {}
    const id = draft.id.trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(id)) next.id = '学びの項目IDは3〜80文字の英数字・ハイフン・アンダースコアで入力してください'
    else if (existingIds.some((savedId) => savedId === id && savedId !== book?.id)) next.id = 'この学びの項目IDはすでに使われています'
    if (!publish) return next
    if (!draft.title.trim()) next.title = '学びの名称を入力してください'
    if (!draft.videoTitle?.trim()) next.videoTitle = '元動画または教材名を入力してください'
    if (draft.videoUrl?.trim()) {
      try {
        const url = new URL(draft.videoUrl.trim())
        if (!['http:', 'https:'].includes(url.protocol)) next.videoUrl = 'httpまたはhttpsのURLを入力してください'
      } catch { next.videoUrl = 'URLの形式を確認してください' }
    }
    for (const stage of stages) {
      const volume = draft.volumes.find((item) => item.stage === stage) ?? blankVolume(stage)
      if (!volume.keyPoint.trim()) next[`volume-${stage}-keyPoint`] = `${VOLUME_LABELS[stage]}の要点が未入力です`
      if (!volume.body.trim()) next[`volume-${stage}-body`] = `${VOLUME_LABELS[stage]}の解説本文が未入力です`
      if ((volume.clozePhrases ?? []).some((phrase) => !clozeAppears(volume, phrase))) next[`volume-${stage}-cloze`] = '要点か本文を編集したため、一致しなくなった付箋の言葉があります。一覧から削除するか、文章を戻してください'
      if (!volume.echoResponse.trim()) next[`volume-${stage}-echoResponse`] = `${VOLUME_LABELS[stage]}のエコーの反応が未入力です`
    }
    const questionIds = new Set<string>()
    for (const number of questionNumbers) {
      const question = draft.questions.find((item) => item.number === number) ?? blankQuestion(number, draft.id)
      if (!question.id.trim()) next[`question-${number}-id`] = `Q${number}の質問IDが未入力です`
      else if (questionIds.has(question.id.trim())) next[`question-${number}-id`] = `Q${number}の質問IDがほかの質問と重複しています`
      questionIds.add(question.id.trim())
      if (!question.prompt.trim()) next[`question-${number}-prompt`] = `Q${number}の問いの本文が未入力です`
      if (!question.confirmation.trim()) next[`question-${number}-confirmation`] = `Q${number}の確認ポイントまたは振り返りの観点が未入力です`
      if (!question.selfEvaluation.trim()) next[`question-${number}-selfEvaluation`] = `Q${number}の振り返り観点が未入力です`
      for (const code of ratingCodes) if (!question.ratingLabels?.[code]?.trim()) next[`question-${number}-rating-${code}`] = `Q${number}の${code}の表示文言が未入力です`
    }
    return next
  }

  const showErrors = (nextErrors: Record<string, string>) => {
    setErrors(nextErrors)
    const firstError = Object.keys(nextErrors)[0]
    if (!firstError) return
    setTab(errorTab(firstError))
    const match = firstError.match(/^question-([1-5])-/)
    if (match) setActiveQuestion(Number(match[1]) as QuestionNumber)
  }

  const save = (publish: boolean) => {
    const nextErrors = validate(publish)
    if (Object.keys(nextErrors).length) { showErrors(nextErrors); return }
    const cleanedVolumes = draft.volumes.map((volume) => ({
      ...volume,
      keyPoint: volume.keyPoint.trim(), body: volume.body.trim(), example: volume.example.trim(), supplement: volume.supplement.trim(), echoResponse: volume.echoResponse.trim(),
      clozePhrases: [...new Set((volume.clozePhrases ?? []).map((phrase) => phrase.trim()).filter(Boolean))],
    }))
    const first = cleanedVolumes.find((volume) => volume.stage === 1) ?? blankVolume(1)
    onSave({
      ...draft,
      id: draft.id.trim(), title: draft.title.trim(),
      summary: first.keyPoint,
      paragraphs: first.body.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean),
      source: draft.source?.trim() || '学びのページ管理で登録',
      echoResponse: first.echoResponse,
      videoTitle: draft.videoTitle?.trim(), videoUrl: draft.videoUrl?.trim() || undefined,
      adminMemo: draft.adminMemo?.trim() || undefined,
      volumes: cleanedVolumes,
      questions: draft.questions.map((question) => ({
        ...question, id: question.id.trim(), prompt: question.prompt.trim(), confirmation: question.confirmation.trim(),
        answerExample: question.answerExample.trim(), selfEvaluation: question.selfEvaluation.trim(), echoResponse: question.echoResponse.trim(), source: question.source.trim(),
        ratingLabels: Object.fromEntries(ratingCodes.map((code) => [code, question.ratingLabels?.[code]?.trim() || defaultRatings(question.evaluationKind)[code]])),
      })),
      publicationStatus: publish ? 'published' : 'draft',
      updatedAt: new Date().toISOString(),
    }, publish)
  }

  const currentQuestion = draft.questions.find((question) => question.number === activeQuestion) ?? blankQuestion(activeQuestion, draft.id)
  const previewVolume = draft.volumes.find((volume) => volume.stage === previewStage) ?? blankVolume(previewStage)
  const previewQuestions = draft.questions.filter((question) => question.number <= previewStage + 2).sort((a, b) => a.number - b.number)
  const currentPreviewQuestion = previewQuestions.find((question) => question.number === previewQuestion) ?? previewQuestions[0]
  const tabErrorCount = (id: EditorTab) => Object.keys(errors).filter((key) => errorTab(key) === id).length

  return (
    <section className="manager-editor learning-manager-editor" aria-labelledby="manager-editor-title">
      <div className="manager-editor-form">
        <div className="manager-editor-heading"><span className="chapter-label"><span />{book ? 'EDIT LEARNING PAGES' : 'REGISTER LEARNING PAGES'}</span><h2 id="manager-editor-title">{book ? '学びのページを編集する' : '新しい学びの項目を登録する'}</h2><p>初級・中級・上級とQ1〜Q5を一つの学びの項目として管理します。下書き保存では入力を保持し、公開時に必須項目を検証します。</p></div>
        <div className="manager-editor-tabs" role="tablist" aria-label="学びのページの編集区画">{editorTabs.map((item) => <button type="button" role="tab" key={item.id} id={`editor-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`editor-panel-${item.id}`} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.label}{tabErrorCount(item.id) > 0 && <span aria-label={`${tabErrorCount(item.id)}件の修正箇所`}>{tabErrorCount(item.id)}</span>}</button>)}</div>
        {Object.keys(errors).length > 0 && <div className="manager-error-summary" role="alert"><AlertCircle size={20} /><div><b>{Object.keys(errors).length}件を確認してください</b><ul>{Object.entries(errors).map(([key, message]) => <li key={key}><button type="button" onClick={() => { setTab(errorTab(key)); const match = key.match(/^question-([1-5])-/); if (match) setActiveQuestion(Number(match[1]) as QuestionNumber) }}>{message}</button></li>)}</ul></div></div>}
        <div className="manager-editor-panel" role="tabpanel" id={`editor-panel-${tab}`} aria-labelledby={`editor-tab-${tab}`}>
          {tab === 'basic' && <>
            <div className="manager-field-row">
              <label className="manager-field"><span>学びの項目ID <b>必須</b></span><input value={draft.id} readOnly={Boolean(book)} onChange={(event) => changeBookId(event.target.value)} maxLength={80} aria-invalid={Boolean(errors.id)} /><small className="manager-field-help">Q1〜Q5のIDにも共通して使われます。</small><FieldError id="manager-id-error" message={errors.id} /></label>
              <label className="manager-field"><span>学びの名称 <b>公開時に必須</b></span><input value={draft.title} onChange={(event) => patch({ title: event.target.value })} maxLength={80} aria-invalid={Boolean(errors.title)} /><small className="manager-field-help">表示名は「学びの名称＋初級・中級・上級」です。</small><FieldError id="manager-title-error" message={errors.title} /></label>
            </div>
            <fieldset className="manager-genre-field"><legend>資産分類</legend><div className="manager-genre-choices">{allGenres.map((id) => <button type="button" key={id} className={draft.genre === id ? 'active' : ''} aria-pressed={draft.genre === id} onClick={() => patch({ genre: id })}><Sigil genre={id} size={20} />{GENRES[id].label}</button>)}</div></fieldset>
            <div className="manager-field-row">
              <label className="manager-field"><span>元動画または教材名 <b>公開時に必須</b></span><input value={draft.videoTitle ?? ''} onChange={(event) => patch({ videoTitle: event.target.value })} maxLength={180} aria-invalid={Boolean(errors.videoTitle)} /><FieldError id="manager-video-title-error" message={errors.videoTitle} /></label>
              <label className="manager-field"><span>元動画URL <small>任意</small></span><div className="manager-input-with-icon"><Link2 size={16} /><input type="url" value={draft.videoUrl ?? ''} onChange={(event) => patch({ videoUrl: event.target.value })} maxLength={500} aria-invalid={Boolean(errors.videoUrl)} /></div><FieldError id="manager-video-url-error" message={errors.videoUrl} /></label>
            </div>
            <label className="manager-field"><span>出典・該当箇所 <small>任意</small></span><textarea value={draft.source ?? ''} onChange={(event) => patch({ source: event.target.value })} rows={3} maxLength={1000} /></label>
            <label className="manager-field"><span>運営用メモ <small>任意・会員側には表示しません</small></span><textarea value={draft.adminMemo ?? ''} onChange={(event) => patch({ adminMemo: event.target.value })} rows={3} maxLength={1000} /></label>
            <p className="manager-preview-note"><b>公開状態：</b>{book?.publicationStatus === 'published' ? '公開中' : '非公開・下書き'}{book?.draft ? '（未公開の編集下書きあり）' : ''}</p>
          </>}

          {stages.map((stage) => tab === `volume-${stage}` && (() => {
            const volume = draft.volumes.find((item) => item.stage === stage) ?? blankVolume(stage)
            return <section className="manager-volume-editor" key={stage} aria-label={`${VOLUME_LABELS[stage]}の内容`}>
              <div className="manager-volume-heading"><div><span>{VOLUME_LABELS[stage]}ページ</span><h3>{draft.title || '学びの名称未入力'} {VOLUME_LABELS[stage]}</h3></div><small>{stage === 1 ? '動画を見て、初級のクイズ（4問）に答えると獲得' : `動画会員サイトで${VOLUME_LABELS[stage]}のクイズ（4問）に答えると獲得`}</small></div>
              <label className="manager-field"><span>要点 <b>公開時に必須</b></span><textarea value={volume.keyPoint} onChange={(event) => { updateVolume(stage, 'keyPoint', event.target.value); setClozeSelection((current) => current?.stage === stage ? null : current) }} onSelect={(event) => captureSelection(stage, event.currentTarget)} rows={3} maxLength={600} /><FieldError id={`volume-${stage}-keypoint-error`} message={errors[`volume-${stage}-keyPoint`]} /></label>
              <label className="manager-field"><span>解説本文 <b>公開時に必須</b></span><textarea className="manager-body-input" value={volume.body} onChange={(event) => { updateVolume(stage, 'body', event.target.value); setClozeSelection((current) => current?.stage === stage ? null : current) }} onSelect={(event) => captureSelection(stage, event.currentTarget)} rows={13} maxLength={16000} /><small className="manager-character-count">{volume.body.length} / 16000</small><FieldError id={`volume-${stage}-body-error`} message={errors[`volume-${stage}-body`]} /></label>
              <fieldset className="manager-cloze-editor">
                <legend><Highlighter size={18} />付箋で隠す重要な言葉 <span>{volume.clozePhrases?.length ?? 0}件</span></legend>
                <p className="manager-cloze-help">大切なキーワードや、読み返したときに「あれ、なんだっけ？」と思い出したい情報を隠します（一段階に2〜4個、2〜14字が目安）。要点か本文をドラッグまたは長押しで選択するか、直接入力してください。初級・中級・上級ごとに別々に指定できます。</p>
                {clozeSelection?.stage === stage && <div className="manager-cloze-selection"><span>選択中：<b>{clozeSelection.text}</b></span><button type="button" className="primary-button ink" onClick={() => addClozePhrase(stage, clozeSelection.text)}><Highlighter size={16} />選択した言葉を付箋にする</button></div>}
                <form className="manager-cloze-add" onSubmit={(event) => { event.preventDefault(); addClozePhrase(stage, clozeInputs[stage]) }}>
                  <label htmlFor={`cloze-input-${stage}`}>語句を直接追加</label>
                  <div><input id={`cloze-input-${stage}`} value={clozeInputs[stage]} onChange={(event) => setClozeInputs((current) => ({ ...current, [stage]: event.target.value }))} placeholder="例：金融資産" maxLength={300} /><button type="submit" className="secondary-button"><Plus size={16} />追加</button></div>
                </form>
                {(volume.clozePhrases?.length ?? 0) > 0 ? <ul className="manager-cloze-list" aria-label={`${VOLUME_LABELS[stage]}の付箋の言葉の一覧`}>{(volume.clozePhrases ?? []).map((phrase, index) => <li key={phrase} className={!clozeAppears(volume, phrase) ? 'is-missing' : ''}><span><b>{index + 1}</b>{phrase}{!clozeAppears(volume, phrase) && <small>要点にも本文にもありません</small>}</span><button type="button" onClick={() => removeClozePhrase(stage, phrase)} aria-label={`付箋の言葉「${phrase}」を削除`}><X size={15} /></button></li>)}</ul> : <p className="manager-cloze-empty">付箋はまだありません。思い出したい言葉だけを選ぶと、読み返しやすくなります。</p>}
                <FieldError id={`volume-${stage}-cloze-error`} message={errors[`volume-${stage}-cloze`]} />
                <div className="manager-cloze-preview"><div><Eye size={16} /><b>会員側のプレビュー</b><small>付箋を押すと、下の言葉が見えます（もう一度押すと貼りなおします）。</small></div>{volume.keyPoint.trim() && <p className="manager-preview-keypoint"><ClozeText text={volume.keyPoint.trim()} stage={stage} phrases={volume.clozePhrases ?? []} /></p>}<ClozeBodyPreview body={volume.body} stage={stage} phrases={volume.clozePhrases ?? []} /></div>
              </fieldset>
              <label className="manager-field"><span>具体例 <small>任意</small></span><textarea value={volume.example} onChange={(event) => updateVolume(stage, 'example', event.target.value)} rows={5} maxLength={6000} /></label>
              <label className="manager-field"><span>補足 <small>任意</small></span><textarea value={volume.supplement} onChange={(event) => updateVolume(stage, 'supplement', event.target.value)} rows={5} maxLength={6000} /></label>
              <label className="manager-field"><span>エコーの反応 <b>公開時に必須</b></span><textarea value={volume.echoResponse} onChange={(event) => updateVolume(stage, 'echoResponse', event.target.value)} rows={4} maxLength={1200} /><FieldError id={`volume-${stage}-echo-error`} message={errors[`volume-${stage}-echoResponse`]} /></label>
            </section>
          })())}

          {tab === 'questions' && <section className="manager-question-editor">
            <div className="manager-question-intro"><h3>一つの学びにQ1〜Q5を共通管理</h3><p>Q4は中級、Q5は上級を獲得したあと、日々の問いかけに加わります。中級・上級は、動画会員サイトのクイズで獲得します。</p></div>
            <div className="manager-question-tabs" role="group" aria-label="編集する質問">{questionNumbers.map((number) => <button type="button" key={number} className={activeQuestion === number ? 'active' : ''} aria-pressed={activeQuestion === number} onClick={() => setActiveQuestion(number)}><b>Q{number}</b><small>{VOLUME_LABELS[QUESTION_STAGE[number]]}</small></button>)}</div>
            <div className="manager-question-meta"><span><b>解放される段階</b>{VOLUME_LABELS[QUESTION_STAGE[activeQuestion]]}</span><span><b>用途</b>{QUESTION_USE[activeQuestion]}</span></div>
            <label className="manager-field"><span>質問ID <b>必須</b></span><input value={currentQuestion.id} onChange={(event) => updateQuestion(activeQuestion, 'id', event.target.value)} maxLength={120} /><FieldError id={`question-${activeQuestion}-id-error`} message={errors[`question-${activeQuestion}-id`]} /></label>
            <label className="manager-field"><span>問いの本文 <b>必須</b></span><textarea value={currentQuestion.prompt} onChange={(event) => updateQuestion(activeQuestion, 'prompt', event.target.value)} rows={5} maxLength={2000} /><FieldError id={`question-${activeQuestion}-prompt-error`} message={errors[`question-${activeQuestion}-prompt`]} /></label>
            <label className="manager-field"><span>評価する対象 <b>必須</b></span><select value={currentQuestion.evaluationKind} onChange={(event) => updateQuestion(activeQuestion, 'evaluationKind', event.target.value)}>{Object.entries(EVALUATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="manager-field"><span>回答後の確認ポイント・振り返りの観点 <b>必須</b></span><textarea value={currentQuestion.confirmation} onChange={(event) => updateQuestion(activeQuestion, 'confirmation', event.target.value)} rows={4} maxLength={3000} /><FieldError id={`question-${activeQuestion}-confirmation-error`} message={errors[`question-${activeQuestion}-confirmation`]} /></label>
            <label className="manager-field"><span>回答例 <small>任意・唯一の正解にはしません</small></span><textarea value={currentQuestion.answerExample} onChange={(event) => updateQuestion(activeQuestion, 'answerExample', event.target.value)} rows={4} maxLength={3000} /></label>
            <label className="manager-field"><span>振り返りの観点 <b>必須</b></span><textarea value={currentQuestion.selfEvaluation} onChange={(event) => updateQuestion(activeQuestion, 'selfEvaluation', event.target.value)} rows={3} maxLength={1500} /><FieldError id={`question-${activeQuestion}-self-error`} message={errors[`question-${activeQuestion}-selfEvaluation`]} /></label>
            <fieldset className="manager-rating-labels"><legend>4段階の自己評価の表示文言</legend>{ratingCodes.map((code) => <label className="manager-field" key={code}><span>{code}</span><input value={currentQuestion.ratingLabels?.[code] ?? ''} onChange={(event) => updateRatingLabel(code, event.target.value)} maxLength={120} /><FieldError id={`question-${activeQuestion}-rating-${code}`} message={errors[`question-${activeQuestion}-rating-${code}`]} /></label>)}</fieldset>
            <label className="manager-field"><span>回答後のエコーの反応 <small>任意</small></span><textarea value={currentQuestion.echoResponse} onChange={(event) => updateQuestion(activeQuestion, 'echoResponse', event.target.value)} rows={3} maxLength={1200} /></label>
            <label className="manager-field"><span>質問の出典メモ <small>任意</small></span><input value={currentQuestion.source} onChange={(event) => updateQuestion(activeQuestion, 'source', event.target.value)} maxLength={1000} /></label>
          </section>}

          {tab === 'preview' && <section className="manager-live-preview">
            <div className="manager-preview-note"><Eye size={18} /><p><b>会員表示のプレビュー</b>獲得段階・回答履歴は更新しません。回答前と回答後を切り替えて確認できます。</p></div>
            <div className="manager-preview-stage" role="group" aria-label="プレビューする段階">{stages.map((stage) => <button type="button" key={stage} className={previewStage === stage ? 'active' : ''} aria-pressed={previewStage === stage} onClick={() => { setPreviewStage(stage); setPreviewAnswered(false); const first = draft.questions.find((question) => question.number === 1); if (first) setPreviewQuestion(first.number) }}>{VOLUME_LABELS[stage]}<small>Q1〜Q{stage + 2}</small></button>)}</div>
            <article className="manager-volume-preview"><span>{GENRES[draft.genre].label}・{VOLUME_LABELS[previewStage]}</span><h3>{volumeTitle(draft, previewStage)}</h3><p className="manager-preview-keypoint">{previewVolume.keyPoint.trim() ? <ClozeText text={previewVolume.keyPoint.trim()} stage={previewStage} phrases={previewVolume.clozePhrases ?? []} /> : '要点がここに表示されます。'}</p><div className="manager-preview-body"><ClozeBodyPreview body={previewVolume.body} stage={previewStage} phrases={previewVolume.clozePhrases ?? []} /></div>{previewVolume.example && <section><h4>具体例</h4><p>{previewVolume.example}</p></section>}{previewVolume.supplement && <section><h4>補足</h4><p>{previewVolume.supplement}</p></section>}<blockquote>{previewVolume.echoResponse}</blockquote></article>
            <section className="manager-question-preview"><h4>{VOLUME_LABELS[previewStage]}獲得後の出題候補</h4><div className="manager-preview-question-list" role="group" aria-label="プレビューする質問">{previewQuestions.map((question) => <button type="button" key={question.id} className={currentPreviewQuestion?.id === question.id ? 'active' : ''} onClick={() => { setPreviewQuestion(question.number); setPreviewAnswered(false) }}>Q{question.number}</button>)}</div>{currentPreviewQuestion && <div className="manager-preview-answer"><span>Q{currentPreviewQuestion.number}・{EVALUATION_LABELS[currentPreviewQuestion.evaluationKind]}</span><h5>{currentPreviewQuestion.prompt || '問いの本文がここに表示されます。'}</h5><div className="manager-preview-answer-box">自分の言葉で答える記述欄（回答前は確認ポイントを表示しません）</div><button type="button" className="secondary-button" onClick={() => setPreviewAnswered((value) => !value)}>{previewAnswered ? '回答前の表示にもどす' : '回答後の表示を確認'}<ArrowRight size={15} /></button>{previewAnswered && <div className="manager-preview-after"><section><h6>確認ポイント・振り返りの観点</h6><p>{currentPreviewQuestion.confirmation || '未入力'}</p></section>{currentPreviewQuestion.answerExample && <section><h6>回答例</h6><p>{currentPreviewQuestion.answerExample}</p></section>}<section><h6>自己評価・4段階</h6><p>{currentPreviewQuestion.selfEvaluation || '未入力'}</p><div className="manager-preview-rating" aria-label="自己評価4段階">{ratingCodes.map((code) => <span key={code}>{currentPreviewQuestion.ratingLabels?.[code] || code}</span>)}</div></section>{currentPreviewQuestion.echoResponse && <blockquote>{currentPreviewQuestion.echoResponse}</blockquote>}</div>}</div>}</section>
          </section>}
        </div>
        <div className="manager-editor-actions"><button type="button" className="secondary-button" onClick={() => save(false)}><Feather size={18} />下書きを保存</button><button type="button" className="primary-button ink" onClick={() => save(true)}><CheckCircle2 size={18} />公開して保存</button><button type="button" className="text-button light-ink" onClick={onCancel}>編集をやめる</button></div>
      </div>
      <aside className="manager-editor-preview"><span>ページのプレビュー</span><div className={!book?.acquired ? 'is-unacquired' : ''}><PageSheet genre={draft.genre} title={draft.title || '新しい学びのページ'} stage={Math.max(1, book ? acquiredStage(book) : 0)} /></div><strong><CheckCircle2 size={15} />下書きと公開を分けて保存</strong><p>{book?.acquired ? `${VOLUME_LABELS[acquiredStage(book) || 1]}まで獲得済み。教材を公開保存しても獲得・回答・メモ・気づきは変わりません。` : '教材を登録しても獲得扱いにはなりません。初級は会員の初回学習完了で追加されます。'}</p></aside>
    </section>
  )
}

export type ManagerSection = 'pages' | 'videos' | 'gifts'

// 学びのページ管理・動画会員サイト管理は管理者だけ（canManage）。一般の会員には「エコーへの付与」だけを見せる。
// ?book-manager=1&video-manager=1 や &book-editor=new の URL で開いても、一般の会員は付与の画面になる
function firstSection(canManage: boolean, initialSection?: ManagerSection): ManagerSection {
  if (!canManage) return 'gifts'
  if (initialSection) return initialSection
  const params = new URLSearchParams(window.location.search)
  if (params.get('video-manager') === '1') return 'videos'
  if (params.get('echo-gifts') === '1') return 'gifts'
  return 'pages'
}

export default function BookManager({ catalogBooks, ownedBooks, genre, onGenreChange, onSave, reduced, echoGifts, onGiveEchoPages, onGoHome, canManage = true, initialSection }: {
  catalogBooks: Book[]
  ownedBooks: Book[]
  genre: GenreId
  onGenreChange: (genre: GenreId) => void
  onSave: (book: Book, publish: boolean) => boolean
  reduced: boolean
  echoGifts?: EchoGiftState
  onGiveEchoPages?: (giftIds: string[]) => EchoGiftResult | null
  onGoHome: () => void
  /** 学びのページ・動画会員サイトを編集できるか（管理者だけ） */
  canManage?: boolean
  /** 最初に開く画面（「エコーにページを与える」から来たときは gifts） */
  initialSection?: ManagerSection
}) {
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [chosenSection, setSection] = useState<ManagerSection>(() => firstSection(canManage, initialSection))
  const [editor, setEditor] = useState<EditorState>(() => firstSection(canManage, initialSection) === 'pages' && new URLSearchParams(window.location.search).get('book-editor') === 'new' ? { mode: 'create' } : null)
  const section: ManagerSection = canManage ? chosenSection : 'gifts'
  const shared = accountsEnabled()
  const [videoCreate, setVideoCreate] = useState(0)
  const books = useMemo<ManagedBook[]>(() => {
    const ownedIds = new Set(ownedBooks.map((book) => book.id))
    const merged = new Map<string, Book>()
    catalogBooks.forEach((book) => merged.set(book.id, book))
    ownedBooks.forEach((book) => merged.set(book.id, { ...merged.get(book.id), ...book, draft: merged.get(book.id)?.draft }))
    return Array.from(merged.values(), (book) => ({ ...book, acquired: ownedIds.has(book.id) }))
  }, [catalogBooks, ownedBooks])
  const acquiredCount = books.filter((book) => book.acquired).length
  const genreBooks = books.filter((book) => book.genre === genre)
  const genreAcquired = genreBooks.filter((book) => book.acquired).length
  const editingBook = editor?.mode === 'edit' ? books.find((book) => book.id === editor.id) : undefined
  const filtered = genreBooks.filter((book) => {
    if (status === 'acquired' && !book.acquired) return false
    if (status === 'unacquired' && book.acquired) return false
    const keyword = query.trim().toLocaleLowerCase('ja')
    if (!keyword) return true
    const searchable = [book.id, book.title, book.summary, book.source ?? '', book.videoTitle ?? '', ...book.paragraphs, ...(book.volumes ?? []).flatMap((volume) => [volume.keyPoint, volume.body, volume.example, volume.supplement]), ...(book.questions ?? []).flatMap((question) => [question.id, question.prompt])]
    return searchable.join('\n').toLocaleLowerCase('ja').includes(keyword)
  })
  const openEditor = (next: EditorState) => { setEditor(next); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const save = (book: Book, publish: boolean) => { const saved = onSave(book, publish); if (saved) setEditor(null); return saved }

  return (
    <main className="manager-screen screen" id="main-content">
      <section className="manager-heading">
        <div><span className="chapter-label"><span />{section === 'videos' ? 'VIDEO SITE MANAGEMENT' : section === 'gifts' ? 'GIFTS TO ECHO' : 'LEARNING PAGE MANAGEMENT'}</span><h1 tabIndex={-1} data-screen-heading>{section === 'videos' ? '動画会員サイト管理' : section === 'gifts' ? 'エコーへの付与' : '学びのページ管理'}</h1><p>{section === 'videos' ? 'カテゴリ・トピック・タスク（動画）の追加・編集・表示順を、会員側の一覧と同じ内容で管理します。' : section === 'gifts' ? '獲得した学びのページを、エコーに与えたかどうかで一覧にします。まだ与えていないページは、まとめてエコーに与えられます。' : '学びのページ一枚ごとに、初級・中級・上級の書き込みとQ1〜Q5、元動画・出典・公開状態を管理します。'}</p></div>
        {section === 'pages' && <div className="manager-overview" aria-label={`登録${books.length}項目、獲得${acquiredCount}項目`}><span><strong><AnimatedNumber value={books.length} reduced={reduced} /></strong><small>学びのページ</small></span><span><strong><AnimatedNumber value={acquiredCount} reduced={reduced} /></strong><small>獲得済み</small></span><span><strong><AnimatedNumber value={books.filter((book) => book.draft).length} reduced={reduced} /></strong><small>下書きあり</small></span></div>}
        {canManage && section !== 'gifts' && <button className="primary-button manager-new-button" onClick={() => section === 'videos' ? setVideoCreate((count) => count + 1) : openEditor({ mode: 'create' })}><Plus size={18} />{section === 'videos' ? 'タスクを追加' : '新しいページを登録'}</button>}
      </section>
      {canManage && <div className="manager-view-tabs" role="group" aria-label="管理する項目の種類">
        <button type="button" className={section === 'pages' ? 'active' : ''} aria-pressed={section === 'pages'} onClick={() => { setSection('pages'); setEditor(null) }}>学びのページ管理</button>
        <button type="button" className={section === 'videos' ? 'active' : ''} aria-pressed={section === 'videos'} onClick={() => { setSection('videos'); setEditor(null) }}>動画会員サイト管理</button>
        <button type="button" className={section === 'gifts' ? 'active' : ''} aria-pressed={section === 'gifts'} onClick={() => { setSection('gifts'); setEditor(null) }}>エコーへの付与</button>
      </div>}
      {section === 'gifts' ? (echoGifts && onGiveEchoPages
        ? <EchoGiftSection ownedBooks={ownedBooks} gifts={echoGifts} onGive={onGiveEchoPages} onGoHome={onGoHome} reduced={reduced} />
        : <div className="manager-empty"><BookOpen size={32} /><h2>エコーへの付与を確かめられません</h2><p>すみかから学びの書を開き直してください。</p></div>
      ) : section === 'videos' ? <VideoSiteManager books={books} reduced={reduced} createRequest={videoCreate} /> : editor ? <Editor key={editor.mode === 'edit' ? editor.id : `create-${genre}-${section}`} book={editingBook} initialGenre={genre} existingIds={books.map((book) => book.id)} onCancel={() => setEditor(null)} onSave={save} /> : <>
        <section className="manager-asset-tabs" aria-label="資産ごとの獲得状況">{allGenres.map((id) => { const total = books.filter((book) => book.genre === id).length; const acquired = books.filter((book) => book.genre === id && book.acquired).length; const percent = total ? Math.round((acquired / total) * 100) : 0; return <button key={id} className={`manager-asset-tab genre-${id} ${genre === id ? 'active' : ''}`} aria-pressed={genre === id} onClick={() => onGenreChange(id)}><span className="manager-asset-title"><Sigil genre={id} size={23} /><span><b>{GENRES[id].label}</b><small>{GENRES[id].english}</small></span><strong>{acquired}<i>/</i>{total}</strong></span><span className="manager-asset-progress" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span><span className="manager-asset-caption">獲得{acquired}項目・未獲得{total - acquired}項目</span></button> })}</section>
        <section className="manager-catalogue" key={genre} aria-label={`${GENRES[genre].label}の学び`}>
          <div className="manager-catalogue-heading"><div><span className={`asset-english genre-${genre}`}>{GENRES[genre].english} ASSET</span><h2>{GENRES[genre].label}の学びのページ</h2><p>{assetDescriptions[genre]}</p></div><span className="manager-genre-count"><strong>{genreAcquired}</strong><small>獲得済み / 全{genreBooks.length}項目</small></span></div>
          <div className="manager-controls"><div className="manager-status-filters" role="group" aria-label="獲得状況で絞り込み">{([['all', 'すべて'], ['acquired', '獲得済み'], ['unacquired', '未獲得']] as const).map(([value, label]) => <button key={value} className={status === value ? 'active' : ''} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}<span>{value === 'all' ? genreBooks.length : genreBooks.filter((book) => value === 'acquired' ? book.acquired : !book.acquired).length}</span></button>)}</div><label className="manager-search"><Search size={17} /><span className="sr-only">学びを検索</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="名称・ID・本文・元動画で検索" />{query && <button onClick={() => setQuery('')} aria-label="検索語を消す"><X size={15} /></button>}</label></div>
          {filtered.length ? <div className="managed-book-list" aria-live="polite">{filtered.map((book) => <article className={`managed-book-item genre-border-${book.genre} ${book.acquired ? 'is-acquired' : 'is-unacquired'}`} key={book.id}><div className="managed-book-cover"><PageSheet genre={book.genre} title={book.title} stage={book.acquired ? acquiredStage(book) || 1 : 0} />{!book.acquired && <span><LockKeyhole size={15} /></span>}</div><div className="managed-book-main"><div className="managed-book-labels"><span className={`managed-book-status ${book.acquired ? 'acquired' : ''}`}>{book.acquired ? <><CheckCircle2 size={14} />{VOLUME_LABELS[acquiredStage(book) || 1]}まで獲得</> : <><LockKeyhole size={13} />未獲得</>}</span><span>{book.publicationStatus === 'published' ? '公開中' : '下書き・非公開'}</span>{book.draft && <span>編集下書きあり</span>}{hasThreeVolumes(book) && <span>三段階・五問</span>}</div><h3>{book.title || '無題の学び'}</h3><p>{book.summary}</p><div className="manager-book-source"><span>ID・{book.id}</span><span>元動画・{book.videoTitle || '未設定'}</span></div><div className="manager-content-status" aria-label="三段階と五問の入力状況">{stages.map((stage) => <span key={stage} className={volumeIsReady(book, stage) ? 'complete' : ''}>{VOLUME_LABELS[stage]} {volumeInputCount(book, stage)}/5</span>)}<span className={questionNumbers.every((number) => questionIsReady(book, number)) ? 'complete' : ''}>質問 {questionNumbers.filter((number) => questionIsReady(book, number)).length}/5</span></div><small>最終更新・{formatDateTime(book.updatedAt)}{book.acquired ? `　初回獲得・${formatDate(book.discoveredAt)}` : '　初回学習を完了すると、学びの書に挟まれます'}</small></div><div className="managed-book-actions"><button className="manager-edit-button" onClick={() => openEditor({ mode: 'edit', id: book.id })}><PenLine size={15} />内容を編集</button></div></article>)}</div> : <div className="manager-empty"><BookOpen size={32} /><h2>{genreBooks.length ? '条件に合う学びはありません' : `${GENRES[genre].label}の学びはまだありません`}</h2><p>{genreBooks.length ? '獲得状況や検索語を変えて、もう一度確かめてください。' : 'この資産分類で学びの項目を登録できます。'}</p>{genreBooks.length ? <button className="secondary-button" onClick={() => { setStatus('all'); setQuery('') }}>絞り込みを解除</button> : <button className="secondary-button" onClick={() => openEditor({ mode: 'create' })}><Plus size={16} />この資産で学びを登録<ArrowRight size={15} /></button>}</div>}
        </section>
      </>}
      <p className="manager-storage-note">{shared
        ? section === 'gifts'
          ? '獲得したページとエコーに与えた記録は、アカウントに保存されます。ほかの端末でログインしても続きから使えます。'
          : '「公開して保存」した学びのページは、全員の画面に反映されます（下書きは管理者だけに見えます）。獲得・クイズと問いへの回答は、会員ごとにアカウントへ保存されます。保存に失敗した場合は、編集中の入力内容を保持します。'
        : '教材・獲得・クイズと問いへの回答はこのブラウザ内にのみ保存されます。他の端末とは同期されません。保存に失敗した場合は、編集中の入力内容を保持します。'}</p>
    </main>
  )
}
