export type VideoCatalogGroup = { id: string; name: string }
export type VideoCatalogLayout = {
  version: 1
  order: string[]
  groups: VideoCatalogGroup[]
  assignments: Record<string, string>
  updatedAt?: string
}
export type VideoLayoutEntry = { key: string; group?: string; groupName?: string }

type VideoCatalogLayoutApi = {
  KEY: string
  read: () => VideoCatalogLayout
  write: (layout: VideoCatalogLayout) => VideoCatalogLayout
  normalize: (input?: Partial<VideoCatalogLayout>) => VideoCatalogLayout
  apply: <T extends VideoLayoutEntry>(entries: T[], unlocked: boolean) => T[]
}

export function videoCatalogLayout(): VideoCatalogLayoutApi {
  const api = (window as Window & { MeguruVideoLayout?: VideoCatalogLayoutApi }).MeguruVideoLayout
  if (!api) throw new Error('動画一覧の設定を読み込めませんでした')
  return api
}
