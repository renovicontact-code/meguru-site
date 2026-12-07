// 動画会員サイト（public/meguru/video-site.js）を管理画面から使うための型と入口
export type VideoSiteAssetId = 'financial' | 'human' | 'relationship' | 'experience'
export type VideoSiteId = number | string

export type VideoSiteCategory = {
  id: VideoSiteId
  name: string
  asset: VideoSiteAssetId
  description: string
  headerText: string
  iconColor: string
  sortOrder: number
}

export type VideoSiteTopic = {
  id: VideoSiteId
  categoryId: VideoSiteId | null
  name: string
  description: string
  sortOrder: number
}

export type VideoSiteTask = {
  id: VideoSiteId
  categoryId: VideoSiteId | null
  topicId: VideoSiteId | null
  title: string
  description: string
  vimeoEmbedCode: string
  estimatedTimeLabel: string
  googleFormEmbedCode: string
  planningTitle: string
  planningSubtitle: string
  planningButtonLabel: string
  showPlanningTitle: boolean
  showPlanningSubtitle: boolean
  showPlanningButton: boolean
  showNextGuide: boolean
  nextGuideText: string
  showVideoBadge: boolean
  showPlanningBadge: boolean
  showCompletionBadge: boolean
  learningBookId: string
  sortOrder: number
}

export type VideoSiteData = {
  format: 'meguru-video-site'
  version: 1
  updatedAt?: string
  categories: VideoSiteCategory[]
  topics: VideoSiteTopic[]
  tasks: VideoSiteTask[]
  durations: Record<string, number>
}

export type VideoSiteImportResult = {
  data: VideoSiteData
  replaced: Array<'categories' | 'topics' | 'tasks'>
  counts: { categories: number; topics: number; tasks: number }
  notes: string[]
}

type VimeoInfo = { id: string; hash: string; pageUrl: string; embedUrl: string }

export type VideoSiteApi = {
  DRAFT_KEY: string
  PROGRESS_KEY: string
  ASSETS: ReadonlyArray<{ id: VideoSiteAssetId; label: string; english: string; color: string }>
  DEFAULTS: { planningTitle: string; planningSubtitle: string; planningButtonLabel: string; nextGuideText: string }
  read: () => VideoSiteData
  write: (data: VideoSiteData) => VideoSiteData
  published: () => VideoSiteData
  hasDraft: () => boolean
  discardDraft: () => void
  normalize: (input: unknown) => VideoSiteData
  nextId: (rows: Array<{ id: VideoSiteId }>) => number
  guessAsset: (name: string) => VideoSiteAssetId
  topicsForCategory: (data: VideoSiteData, categoryId: VideoSiteId) => VideoSiteTopic[]
  orderedTasks: (data: VideoSiteData, categoryId: VideoSiteId) => VideoSiteTask[]
  findCategory: (data: VideoSiteData, id: VideoSiteId | null) => VideoSiteCategory | null
  findTopic: (data: VideoSiteData, id: VideoSiteId | null) => VideoSiteTopic | null
  sameId: (a: VideoSiteId | null | undefined, b: VideoSiteId | null | undefined) => boolean
  vimeo: (code: string) => VimeoInfo | null
  formUrl: (code: string) => string
  embedSrc: (code: string) => string
  sanitizeHtml: (value: string) => string
  plainText: (value: string) => string
  durationFor: (data: VideoSiteData, task: VideoSiteTask) => number
  estimatedDisplay: (data: VideoSiteData, task: VideoSiteTask) => string
  importFiles: (files: Array<{ name: string; text: string }>, base?: VideoSiteData) => VideoSiteImportResult
  exportJson: (data?: VideoSiteData) => string
  exportPublishedScript: (data?: VideoSiteData) => string
}

export function videoSite(): VideoSiteApi {
  const api = (window as Window & { MeguruVideoSite?: VideoSiteApi }).MeguruVideoSite
  if (!api) throw new Error('動画会員サイトのデータを読み込めませんでした')
  return api
}
