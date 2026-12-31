// サイトのルート URL。各 HTML の先頭で window.__SITE_ROOT__ を算出しているので、
// サイトをドメイン直下以外（サブディレクトリやアーティファクト配信）に置いても画像・ページへのリンクが壊れない。
declare global {
  interface Window { __SITE_ROOT__?: string }
}

function computeSiteRoot(): string {
  try {
    return window.__SITE_ROOT__ || new URL('/', window.location.href).href
  } catch {
    return '/'
  }
}

export const SITE_ROOT = computeSiteRoot()

/** 'meguru/assets/x.webp' のようなサイト内パスを、現在の配置に合わせた URL にする */
export const siteUrl = (sitePath = ''): string => (/^(blob|data):/.test(sitePath) ? sitePath : SITE_ROOT + sitePath.replace(/^\/+/, ''))

/** React Router の basename（ドメイン直下なら '/'） */
export function siteBasename(): string {
  try {
    return new URL(SITE_ROOT).pathname.replace(/\/+$/, '') || '/'
  } catch {
    return '/'
  }
}

/** サイトルートからの相対 pathname（'/index.html' は '/' とみなす） */
export function sitePathname(): string {
  const base = siteBasename()
  const pathname = window.location.pathname
  const relative = base !== '/' && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname
  return relative === '/index.html' ? '/' : relative
}
