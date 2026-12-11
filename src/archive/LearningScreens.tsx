import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2,
  Clock3, Lock, MessageCircleQuestion, PenLine, RotateCcw,
} from 'lucide-react'
import { formatDate } from './data'
import { EVALUATION_LABELS, VOLUME_LABELS, acquiredStage, questionFor, questionsThrough } from './learning'
import { learningPages, stagesLockedMessage } from '../lib/learning-pages'
import { useEchoText } from '../lib/echo-name'
import { PageSheet } from './components/Artwork'
import type { AnswerRecord, AppState, Book, LearningQuestion, QuestionPurpose } from './types'

const RATING_CODES = ['Again', 'Hard', 'Good', 'Easy'] as const

export function QuestionScreen({ book, question: liveQuestion, purpose, assignmentId, savedAnswer, onSubmit, onUpdate, onBack, onReview, backLabel, canReview = true }: {
  book: Book
  question: LearningQuestion
  purpose: QuestionPurpose
  assignmentId?: string
  savedAnswer?: AnswerRecord
  onSubmit: (answer: string) => string
  onUpdate: (patch: Partial<Pick<AnswerRecord, 'ratingCode' | 'memo'>>) => boolean
  onBack: () => void
  onReview: () => void
  /** 復習を始められるか（中級・上級が解放される前は、まだ復習できないページがある） */
  canReview?: boolean
  backLabel?: string
}) {
  const echoText = useEchoText()
  const question = savedAnswer?.questionSnapshot ?? liveQuestion
  const [answer, setAnswer] = useState('')
  const [memo, setMemo] = useState(savedAnswer?.memo ?? '')
  const [error, setError] = useState('')
  const [memoError, setMemoError] = useState('')
  const submittedRef = useRef(false)
  const submitted = Boolean(savedAnswer)
  const earnedStage = savedAnswer?.earnedStage
  const labels = learningPages().ratingLabels(question)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (submittedRef.current || submitted) return
    if (!answer.trim()) {
      setError('回答を自分の言葉で入力してください')
      return
    }
    setError('')
    submittedRef.current = true
    const id = onSubmit(answer.trim())
    if (!id) submittedRef.current = false
  }

  const saveMemo = () => {
    if (!savedAnswer || memo === (savedAnswer.memo ?? '')) return
    const saved = onUpdate({ memo })
    setMemoError(saved ? '' : 'メモを保存できませんでした。入力内容はこの画面に残っています。もう一度お試しください。')
  }

  return (
    <main className="question-screen screen" id="main-content">
      <button className="back-button" onClick={onBack}><ArrowLeft size={18} />{backLabel ?? (purpose === 'review' ? '学びの詳細にもどる' : '日々の問いかけにもどる')}</button>
      <div className="question-layout">
        <article className="question-sheet">
          <div className="question-topline"><span>{purpose === 'review' ? '次の段階への復習' : '日々の問いかけ'}</span><span>{book.title}</span></div>
          <div className="question-number">Q{question.number}</div>
          <span className="question-kind">{question.kindLabel ?? EVALUATION_LABELS[question.evaluationKind]}</span>
          <h1 tabIndex={-1} data-screen-heading>{question.prompt}</h1>

          {!submitted ? <form className="answer-form" onSubmit={submit} noValidate>
            <label htmlFor="learning-answer">自分の言葉で答える <span>記述式</span></label>
            <textarea id="learning-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} rows={8} maxLength={6000} aria-invalid={Boolean(error)} aria-describedby={error ? 'answer-error' : undefined} placeholder="思い出したことや考えたことを、自由に書いてください" autoFocus />
            <small className="answer-form-note">確認ポイント・回答例・振り返りの観点は、回答を保存したあとに表示されます。</small>
            {error && <p className="form-error" id="answer-error" role="alert">{error}</p>}
            <button type="submit" className="primary-button ink"><PenLine size={18} />回答を保存する</button>
          </form> : <div className="answer-result">
            {earnedStage && <section className={`stage-earned tier-${earnedStage}`} role="status"><span className="stage-earned-page" aria-hidden="true"><PageSheet genre={book.genre} title={book.title} stage={earnedStage} /></span><div><span>{VOLUME_LABELS[earnedStage]}の学びのページを獲得しました</span><h2>{book.title} {VOLUME_LABELS[earnedStage]}</h2><p>Q{earnedStage + 2}も日々の問いかけの候補に加わりました。自己評価やメモは獲得条件ではありません。</p></div></section>}
            <section className="saved-answer"><span><Check size={15} />保存した回答</span><p>{savedAnswer?.answer}</p><small>{formatDate(savedAnswer?.answeredAt)}に保存{assignmentId ? '・この出題枠の回答として記録' : purpose === 'review' ? '・再学習と復習回答を記録' : ''}</small></section>
            <section className="answer-confirmation"><h2>確認ポイント・振り返りの観点</h2><p>{question.confirmation}</p>{question.answerExample && <div><h3>回答例</h3><p>{question.answerExample}</p></div>}<div><h3>振り返りの観点</h3><p>{question.selfEvaluation}</p></div></section>
            {question.echoResponse && <blockquote className="question-echo-response">{echoText(question.echoResponse)}</blockquote>}
            <fieldset className="self-rating"><legend>自己評価 <span>4段階・任意</span></legend><p>回答を確認する前に、どのくらい答えられたかを振り返ってください。生活や価値観の良し悪しを採点するものではありません。</p><div role="group" aria-label="自己評価を4段階で選択">{RATING_CODES.map((code) => <button type="button" key={code} aria-pressed={savedAnswer?.ratingCode === code} className={savedAnswer?.ratingCode === code ? 'active' : ''} onClick={() => { if (!onUpdate({ ratingCode: code })) setError('自己評価を保存できませんでした。もう一度お試しください。') }}>{labels[code]}</button>)}</div><small>選んだ評価は保存されます。抽選の重みや段階獲得の条件には使いません。</small></fieldset>
            {savedAnswer?.selfRating === 5 && <p className="legacy-rating-note">旧方式の自己評価「5/5」を履歴として保持しています。</p>}
            <label className="answer-memo" htmlFor="answer-memo"><span><PenLine size={16} />質問ごとのメモ <small>任意</small></span><textarea id="answer-memo" value={memo} onChange={(event) => setMemo(event.target.value)} onBlur={saveMemo} rows={4} maxLength={2000} placeholder="評価理由、間違えたところ、今回気づいたことなどを残せます。" /><small>入力欄から移動すると保存します。{canReview ? 'メモがなくても次の段階を獲得できます。' : 'メモは任意です。'}</small>{memoError && <span className="form-error" role="alert">{memoError}</span>}</label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="question-result-actions">
              {canReview ? <button className="primary-button ink" onClick={onReview}><RotateCcw size={17} />復習する</button> : <p className="question-result-sealed"><Lock size={14} aria-hidden="true" />{stagesLockedMessage(acquiredStage(book))}</p>}
              <button className="secondary-button" onClick={onBack}>{backLabel ?? 'もどる'}<ArrowRight size={17} /></button>
            </div>
          </div>}
        </article>
        <aside className="question-aside"><MessageCircleQuestion size={28} /><span>ONE QUESTION AT A TIME</span><p>正しさを競うためではなく、自分がどう理解したかを確かめる時間です。{canReview ? '復習は、答えられたときにも使えます。' : ''}</p></aside>
      </div>
    </main>
  )
}

export function DailyQuestions({ state, onAnswer, onBack, onLibrary }: {
  state: AppState
  onAnswer: (assignmentId: string) => void
  onBack: () => void
  onLibrary: () => void
}) {
  const slot = useMemo(() => learningPages().currentSlot(), [])
  const assignment = state.dailyAssignments.find((item) => item.slotKey === slot.key)
  const book = assignment ? state.books.find((item) => item.id === assignment.bookId) : undefined
  const question = assignment?.questionSnapshot ?? (book && assignment ? questionFor(book, assignment.questionId) : undefined)
  const answer = assignment ? state.answers.find((item) => item.assignmentId === assignment.id) : undefined
  const hasEligible = state.books.some((item) => acquiredStage(item) > 0 && item.publicationStatus !== 'draft' && questionsThrough(item).length > 0)
  const labels = question ? learningPages().ratingLabels(question) : undefined

  return (
    <main className="daily-screen screen" id="main-content">
      <button className="back-button" onClick={onBack}><ArrowLeft size={18} />ページの一覧にもどる</button>
      <section className="daily-heading"><span className="chapter-label"><span /> DAILY QUESTIONS</span><h1 tabIndex={-1} data-screen-heading>日々の問いかけ</h1><p>獲得済みページの解放済み質問から、全分類をまたいで一様ランダムに一問を提示します。日本時間03:00〜15:00・15:00〜翌03:00の各枠で一問です。</p></section>

      <section className="daily-slots" aria-label="現在の出題枠">
        <article className="daily-slot">
          <div className="daily-slot-time"><Clock3 size={17} /><span><b>現在の枠・{slot.period}</b><small>{slot.label}開始・日本時間</small></span>{answer && <span className="daily-answered"><CheckCircle2 size={14} />回答済み</span>}</div>
          {book && question && assignment ? <div className="daily-question"><span>{book.title}・Q{question.number}</span><h2>{question.prompt}</h2><div className="daily-question-footer"><small>{answer ? `回答を保存済み${answer.selfRating ? `・旧評価 ${answer.selfRating}/5` : answer.ratingCode && labels ? `・${labels[answer.ratingCode]}` : ''}` : 'まだ回答していません'}</small><button className="primary-button" onClick={() => onAnswer(assignment.id)}>{answer ? '回答と確認ポイントを見る' : 'この問いに答える'}<ArrowRight size={16} /></button></div></div> : <div className="daily-no-assignment"><p>{hasEligible ? 'この枠の問いを準備しています。' : '出題できる質問がまだありません。'}</p><small>{hasEligible ? '同じ枠で一度確定した問いは、再読み込みしても変わりません。' : '対象教材の初回学習を完了すると、Q1〜Q3が候補に加わります。'}</small>{!hasEligible && <button className="secondary-button" onClick={onLibrary}><BookOpen size={16} />学びのページを確認する</button>}</div>}
        </article>
      </section>
      <p className="daily-storage-note">出題と回答はこのブラウザに保存されます。同じ枠の再読み込み・再ログイン・別タブで引き直さず、未使用の枠の繰り越しや積み増しもしません。未回答を不正解として保存しません。</p>
    </main>
  )
}
