import path from "path"
import fs from "node:fs"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"
import { inspectAttr } from 'kimi-plugin-inspect-react'

// 配信先で dist/assets が欠落しても画面が真っ白にならないよう、JS/CSS はすべて HTML に内包する。
// 回廊の単独ページも同じアプリをパスで切り替えるだけなので、内包済み HTML を複製して用意する。
function archiveShellCopy(): Plugin {
  return {
    name: 'archive-shell-copy',
    closeBundle() {
      const source = path.resolve(__dirname, 'dist/index.html')
      if (!fs.existsSync(source)) return
      const html = fs.readFileSync(source, 'utf8')
        .replace('<title>めぐるマネーサロン — エコーと学びの書</title>', '<title>めぐるマネーサロン — 記憶の回廊</title>')
        .replace('学びの書を作り、エコーに教え、成長と記憶を見返す体験試作。', '四つの資産の宝箱から学びの書を見つけ、エコーと記憶を育てる回廊。')
        // 1 階層下に置くので、サイトルートの算出と相対パスを ../ 基準にする
        .replace("window.__SITE_ROOT__=new URL('./',location.href)", "window.__SITE_ROOT__=new URL('../',location.href)")
        .replace('href="./favicon.png"', 'href="../favicon.png"')
        .replaceAll('href="./meguru/', 'href="../meguru/')
        .replaceAll('src="./meguru/', 'src="../meguru/')
      fs.mkdirSync(path.resolve(__dirname, 'dist/echo-archive'), { recursive: true })
      fs.writeFileSync(path.resolve(__dirname, 'dist/echo-archive/index.html'), html)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [inspectAttr(), react(), viteSingleFile(), archiveShellCopy()],
  server: {
    port: 3000,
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
