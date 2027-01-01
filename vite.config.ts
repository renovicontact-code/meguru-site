import path from "path"
import fs from "node:fs"
import { createHash } from "node:crypto"
import { build as bundle } from "esbuild"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"

// 記憶の回廊（/echo-archive/）はトップと同じ React アプリを、1 階層下の URL で開くページ。
// トップの index.html から、タイトルと「サイトルートの算出・相対パス」だけを書き換えて作る。
function toArchiveHtml(html: string): string {
  return html
    .replace('<title>めぐるマネーサロン — エコーと学びのページ</title>', '<title>めぐるマネーサロン — 記憶の回廊</title>')
    .replace('<title>めぐるマネーサロン — エコーと学びの書</title>', '<title>めぐるマネーサロン — 記憶の回廊</title>')
    .replace('動画で学び、学びのページをエコーの本に蓄え、日々の問いかけで思い出す体験。', '四つの資産の宝箱から学びの書を見つけ、エコーと記憶を育てる回廊。')
    .replace('学びの書を作り、エコーに教え、成長と記憶を見返す体験試作。', '四つの資産の宝箱から学びの書を見つけ、エコーと記憶を育てる回廊。')
    // 1 階層下に置くので、サイトルートの算出と相対パスを ../ 基準にする
    .replace("window.__SITE_ROOT__=new URL('./',location.href)", "window.__SITE_ROOT__=new URL('../',location.href)")
    .replace(/href="\.\/(favicon\.png|manifest\.webmanifest|apple-touch-icon\.png)"/g, 'href="../$1"')
    .replaceAll('href="./meguru/', 'href="../meguru/')
    .replaceAll('src="./meguru/', 'src="../meguru/')
    .replace(/imagesrcset="[^"]*"/g, (list) => list.replaceAll('./meguru/', '../meguru/'))
}

const publicDir = path.resolve(__dirname, 'public')
const hasPublicIndex = (pathname: string) => fs.existsSync(path.join(publicDir, pathname, 'index.html'))

function sitePages(): Plugin {
  return {
    name: 'meguru-site-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        // 静的ホスティングと同じく、末尾 / のない階層 URL は / 付きへ転送する
        if (url.pathname === '/echo-archive' || (url.pathname !== '/' && !path.extname(url.pathname) && !url.pathname.endsWith('/') && hasPublicIndex(url.pathname))) {
          res.statusCode = 301
          res.setHeader('Location', url.pathname + '/' + url.search)
          res.end()
          return
        }
        // public/ 内の各ページ（/video-learning/ など）は、その階層の index.html をそのまま返す
        if (url.pathname !== '/' && url.pathname.endsWith('/') && hasPublicIndex(url.pathname)) {
          req.url = url.pathname + 'index.html' + url.search
          return next()
        }
        // 記憶の回廊: /echo-archive/ と /echo-archive/index.html にトップのアプリを返す
        if (url.pathname !== '/echo-archive/' && url.pathname !== '/echo-archive/index.html') return next()
        try {
          const source = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8')
          const html = await server.transformIndexHtml(req.url || '/echo-archive/', toArchiveHtml(source), req.originalUrl)
          res.statusCode = 200
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch (error) {
          next(error)
        }
      })
    },
    // ビルド: JS/CSS を内包した dist/index.html を複製して dist/echo-archive/index.html を作る
    closeBundle() {
      const source = path.resolve(__dirname, 'dist/index.html')
      if (!fs.existsSync(source)) return
      const html = toArchiveHtml(fs.readFileSync(source, 'utf8'))
      fs.mkdirSync(path.resolve(__dirname, 'dist/echo-archive'), { recursive: true })
      fs.writeFileSync(path.resolve(__dirname, 'dist/echo-archive/index.html'), html)
    },
  }
}

// 使うときにだけ読みこむもの。アプリ本体は 1 枚の HTML に内包するため、ふつうの import() では HTML の中に入ってしまうので、別のファイルにする。
// ・立体の学びの書（three.js ごと）… 学びの書の画面でだけ読みこむ
// ・「ホーム画面に追加する方法」の動画 … その画面をひらいたときに読みこむ（設定をひらいたときに、ファイルだけを先に取ってくる）
// アプリからは virtual:〜 の load〜() で読みこむ。fetch〜() は、動かさずに、ファイルだけを先に端末へ取ってくる。
// load〜(2) のように数をわたすと、届かなかったファイルを、もう一度取りに行く（同じ住所のままでは、ブラウザが取りなおさない）。
// （?v= は、端末に残してよいという印。worker/index.js の withFileCache。中身が変われば、ファイルの名前が変わる）
const SEPARATE_FILES = [
  { id: 'virtual:solid-book', name: 'SolidBook', file: 'book3d', entry: 'src/archive/book3d/index.ts' },
  { id: 'virtual:home-film', name: 'HomeFilm', file: 'home-film', entry: 'src/home-guide/film.ts' },
]

function separateFiles(): Plugin {
  let building = false
  const made = new Map<string, { path: string; code: Uint8Array }>()
  return {
    name: 'meguru-separate-files',
    configResolved(config) { building = config.command === 'build' },
    async buildStart() {
      if (!building) return
      await Promise.all(SEPARATE_FILES.map(async ({ id, file, entry }) => {
        const result = await bundle({
          entryPoints: [path.resolve(__dirname, entry)],
          bundle: true, format: 'esm', minify: true, target: 'es2022', charset: 'utf8', legalComments: 'eof', write: false,
        })
        const code = result.outputFiles[0].contents
        made.set(id, { code, path: `meguru/${file}-${createHash('sha256').update(code).digest('hex').slice(0, 10)}.js` })
      }))
    },
    resolveId: (id) => (SEPARATE_FILES.some((item) => item.id === id) ? '\0' + id : undefined),
    load(id) {
      const item = SEPARATE_FILES.find((each) => id === '\0' + each.id)
      if (!item) return
      return building
        ? `import { siteUrl } from '@/lib/site-root'\nconst url = siteUrl(${JSON.stringify(`${made.get(item.id)?.path}?v=1`)})\nexport const load${item.name} = (again) => import(/* @vite-ignore */ again ? url + '&again=' + again : url)\nexport const fetch${item.name} = () => fetch(url).then((response) => response.arrayBuffer())`
        : `export const load${item.name} = () => import('/${item.entry}')\nexport const fetch${item.name} = () => Promise.resolve()`
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist')
      if (!made.size || !fs.existsSync(outDir)) return
      fs.mkdirSync(path.resolve(outDir, 'meguru'), { recursive: true })
      for (const { path: file, code } of made.values()) fs.writeFileSync(path.resolve(outDir, file), code)
    },
  }
}

// 動画・音声のファイルの大きさを dist/media-sizes.json に書き出す（キーはサイト内のパス）。
// Worker は Range リクエスト（iPhone の Safari などの部分読み込み）に、ファイル全体をメモリに読まずに
// 必要な範囲だけを流して返すため、この大きさを使う（静的アセットの応答からは大きさが分からないことがある）。
// 拡張子は worker/index.js の MEDIA_PATTERN とそろえる。
const MEDIA_FILE_PATTERN = /\.(mp4|webm|mp3)$/i

function mediaSizes(): Plugin {
  return {
    name: 'meguru-media-sizes',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist')
      if (!fs.existsSync(outDir)) return
      const sizes: Record<string, number> = {}
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) walk(full)
          else if (MEDIA_FILE_PATTERN.test(entry.name)) sizes['/' + path.relative(outDir, full).split(path.sep).join('/')] = fs.statSync(full).size
        }
      }
      walk(outDir)
      fs.writeFileSync(path.join(outDir, 'media-sizes.json'), JSON.stringify(sizes))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // 相対パスで出力するので、ドメイン直下でもサブディレクトリでも dist/ をそのまま置ける
  base: './',
  // JS/CSS はすべて HTML に内包する（配信先で dist/assets が欠落しても画面が真っ白にならないように）
  plugins: [react(), separateFiles(), viteSingleFile(), sitePages(), mediaSizes()],
  server: {
    // Claude Code のプレビューなどが空きポートを PORT で渡してきたら、それに従う
    port: Number(process.env.PORT) || 3000,
  },
  preview: {
    port: Number(process.env.PORT) || 4173,
  },
  build: {
    // 公開配信で音声ファイルだけが欠落しても再生できるよう、MP3 もHTMLへ内包する。
    assetsInlineLimit: 1_000_000,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
