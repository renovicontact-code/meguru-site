// サイト全体を「どの階層に置いても動く」形に書き換える。
// - public/ と index.html: ルート絶対パス (/meguru/... など) を、HTML/CSS は配置階層に応じた相対パスへ、
//   JS は実行時に算出するサイトルート (window.__SITE_ROOT__) 基準へ置き換える。
// - src/: 文字列リテラルを siteUrl('...') 呼び出しへ置き換える（ルーター遷移は除外）。
// 使い方: node tools/relativize.mjs <appDir>
import fs from 'node:fs'
import path from 'node:path'

const appDir = path.resolve(process.argv[2] || '.')
const publicDir = path.join(appDir, 'public')

// echo-archive/ はビルド時に生成される（vite.config.ts の archiveShellCopy）
const tops = [...fs.readdirSync(publicDir).filter((n) => !n.startsWith('.')), 'echo-archive']
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
// 公開ディレクトリ直下の名前で始まるパスだけを対象にする
const T = `(?:${tops.join('|')})(?=[/?#"'\`)\\s]|$)`

const R = "(window.__SITE_ROOT__||'/')"
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const counts = {}
const bump = (file, n) => { if (n) counts[file] = (counts[file] || 0) + n }
const relPrefix = (depth) => depth ? '../'.repeat(depth) : './'
const shim = (rel) => `<script>window.__SITE_ROOT__=new URL('${rel}',location.href).href</script>`

function sub(s, re, fn, file) {
  let n = 0
  const out = s.replace(re, (...m) => { n++; return typeof fn === 'function' ? fn(...m) : fn })
  bump(file, n)
  return out
}

// 外部 JS（どの階層のページからも読み込まれうる）: 実行時ルート基準
function rewriteJs(s, file, { inlineRel } = {}) {
  // HTML 文字列中の属性 (src="/x") : 外部 JS ではテンプレートリテラル内のみ想定
  s = sub(s, new RegExp(`(\\w=)(\\\\?")/(${T})`, 'g'),
    (_, a, q, t) => inlineRel != null ? `${a}${q}${inlineRel}${t}` : `${a}${q}\${${R}}${t}`, file)
  // location.assign('/') / replace('/') / href = '/'
  s = sub(s, /(location\.(?:assign|replace)\(\s*|location\.href\s*=\s*)(['"])\/\2/g, (_, a) => `${a}${R}`, file)
  // 'ルート絶対パス' / "ルート絶対パス"
  s = sub(s, new RegExp(`(['"])/(${T}[^'"\\n]*?)\\1`, 'g'), (_, q, p) => `(${R}+${q}${p}${q})`, file)
  // `ルート絶対パス${...}`
  s = sub(s, new RegExp(`\`/(${T})`, 'g'), (_, t) => `\`\${${R}}${t}`, file)
  return s
}

function rewriteCss(s, file, rel) {
  return sub(s, new RegExp(`url\\(\\s*(['"]?)/(${T})`, 'g'), (_, q, t) => `url(${q}${rel}${t}`, file)
}

function rewriteHtml(s, file, depth) {
  const rel = relPrefix(depth)
  // <script> 内と外で処理を分ける
  const parts = s.split(/(<script\b[^>]*>[\s\S]*?<\/script>)/i)
  s = parts.map((part) => {
    if (/^<script\b/i.test(part)) {
      const m = part.match(/^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/i)
      let open = m[1]
      open = sub(open, new RegExp(`(\\ssrc=)(["'])/(${T})`, 'g'), (_, a, q, t) => `${a}${q}${rel}${t}`, file)
      return open + rewriteJs(m[2], file, { inlineRel: rel }) + m[3]
    }
    part = sub(part, new RegExp(`(\\s(?:href|src|srcset|poster|content|action|data-[\\w-]+)=)(["'])/(${T})`, 'g'),
      (_, a, q, t) => `${a}${q}${rel}${t}`, file)
    part = sub(part, /(\shref=)(["'])\/\2/g, (_, a, q) => `${a}${q}${rel}${q}`, file)
    part = rewriteCss(part, file, rel)
    return part
  }).join('')
  // サイトルート算出スクリプトを <head> の先頭に差し込む
  if (!s.includes('window.__SITE_ROOT__=new URL(')) {
    s = s.replace(/<head([^>]*)>/i, (h) => `${h}\n  ${shim(rel)}`)
    bump(file, 1)
  }
  return s
}

// ---- public/ ----
for (const f of walk(publicDir)) {
  const rel = path.relative(publicDir, f)
  const depth = rel.split(path.sep).length - 1
  const ext = path.extname(f)
  if (!['.html', '.js', '.css'].includes(ext)) continue
  // 圧縮済みの three.js バンドルは対象外（パス参照なし）
  if (/scene8\/hatch\/assets\//.test(rel)) continue
  const before = fs.readFileSync(f, 'utf8')
  let after = before
  if (ext === '.html') after = rewriteHtml(before, 'public/' + rel, depth)
  else if (ext === '.js') after = rewriteJs(before, 'public/' + rel)
  else if (ext === '.css') after = rewriteCss(before, 'public/' + rel, relPrefix(depth))
  if (after !== before) fs.writeFileSync(f, after)
}

// ---- index.html (アプリのエントリ) ----
{
  const f = path.join(appDir, 'index.html')
  const before = fs.readFileSync(f, 'utf8')
  // アプリ本体の <script type="module" src="/src/main.tsx"> は Vite の管理なので触らない
  let after = before.replace(/(<script type="module" src=")\/src\//, '$1__KEEP__/src/')
  after = rewriteHtml(after, 'index.html', 0).replace('__KEEP__/src/', '/src/')
  // ルートを index.html 付きで開かれた場合はディレクトリ表記にそろえる（ルーターの判定用）
  after = after.replace(shim('./'), shim('./') +
    `\n  <script>try{if(/\\/index\\.html$/.test(location.pathname))history.replaceState(history.state,'',location.pathname.replace(/index\\.html$/,'')+location.search+location.hash)}catch(e){}</script>`)
  if (after !== before) fs.writeFileSync(f, after)
}

// ---- src/ (React) ----
for (const f of walk(path.join(appDir, 'src'))) {
  const rel = path.relative(appDir, f)
  if (!/\.(tsx?|css)$/.test(f) || rel.includes('components/ui/')) continue
  if (f.endsWith('.css')) continue // CSS の @import はビルド時に解決・内包される
  const before = fs.readFileSync(f, 'utf8')
  let s = before
  if (f.endsWith('.tsx')) {
    s = sub(s, new RegExp(`(\\s[A-Za-z][\\w-]*)="/(${T}[^"]*)"`, 'g'), (_, a, p) => `${a}={siteUrl('${p}')}`, rel)
  }
  s = sub(s, new RegExp(`(routerNavigate\\(\\s*)?(['"])/(${T}[^'"\\n]*?)\\2`, 'g'),
    (m, nav, q, p) => nav ? m : `siteUrl(${q}${p}${q})`, rel)
  s = sub(s, new RegExp(`\`/(${T}[^\`]*)\``, 'g'), (_, p) => `siteUrl(\`${p}\`)`, rel)
  if (s !== before) {
    if (!/from '@\/lib\/site-root'/.test(s)) s = `import { siteUrl } from '@/lib/site-root'\n` + s
    fs.writeFileSync(f, s)
  }
}

for (const [k, v] of Object.entries(counts).sort()) console.log(String(v).padStart(4), k)
console.log('total', Object.values(counts).reduce((a, b) => a + b, 0))
