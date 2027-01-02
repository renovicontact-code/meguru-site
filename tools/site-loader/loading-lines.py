"""読み込み画面（めぐるマネーサロンのロード画面）に、下のことばのどれかを毎回ランダムに出す。

読み込み画面は、すぐ出せるように各ページの <head> に直接書きこんである（19 ページ）。
同じものを public/meguru/site-loader.js も持っている。ことばを足したり直したりしたら、
このファイルの LINES を書きかえて、次を実行する（何度実行しても同じ結果になる）。

    python3 -I tools/site-loader/loading-lines.py

前の回と同じことばは続けて出さない（前の番号はこの端末の localStorage に覚えておく）。

site-loader.js を書きかえたら、各ページの site-loader.js?v=… の版も上げること
（?v= 付きのスクリプトは端末に 7 日残るので、版が同じだと古いロード画面が出つづける）。
ロード画面（meguru-site-loader-boot）は各ページの <head> のいちばん上（<meta charset> のすぐあと）に置く。
Worker は会員の記録とスクリプトをそのすぐあとに入れるので、読み込みのあいだもことばの入ったロード画面が見える。
"""
import glob
import json
import os
import re
import sys

LINES = [
    '今日という一日を大切に生きる。',
    '昨日の自分より、一つ成長する。',
    '毎日の積み重ねが未来を変える。',
    '1日プラス1％は、365日で約37倍。',
    '時間を作って取り組むのが、第2象限。',
    '「できる・できない」ではなく、「やるかどうか」。',
    '学びはゴールではなく、始まり。',
    '結果は、先に積み重ねた代価のレシートである。',
    '限界を越えるのではなく、限界値を上げよう。',
    '一日一勝が、未来をつくる。',
    '今この時間にできる一歩を、大切にしよう。',
    '小さな行動が、自信になる。',
    '完璧を待たずに、まず一歩。',
    '未来のために、今できることを一つ。',
    '第2象限に、未来を変える時間を入れよう。',
    '今日の行動は、未来の資産になる。',
    '学んだら、少しだけやってみよう。',
    '自分との約束を、今日も一つ守ろう。',
    '今の一歩が、次の景色を変えていく。',
    '成功は、毎日の小さな行動から育つ。',
    '忙しい日ほど、自分のための時間をつくろう。',
    '迷ったら、まず5分だけ始めよう。',
    '今日を積み重ねた先に、なりたい自分がいる。',
    '未来は、今日の選択から変えていける。',
    '今日の自分にできることを、丁寧に重ねよう。',
]

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, '..', '..'))
SITE_LOADER = os.path.join(APP, 'public', 'meguru', 'site-loader.js')
STORE_KEY = 'meguru-loading-line'

# ことばの見た目（もとの「読み込んでいます…」の小さな字より、少し大きく読みやすく）。
# 高さは、1 行のときも 2 行のときも同じ：上の絵の場所が、ことばの長さで変わらない（音の置き場の、待っているあいだの絵と同じ場所になる）
QUOTE_RULE = ('.meguru-site-loader__copy > small { justify-self: center; max-width: min(24em, 86vw); height: 2.6em; margin-top: 6px; '
              'color: #d9e6dd; font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif; '
              'font-size: 14px; line-height: 1.8; letter-spacing: .08em; text-wrap: balance; word-break: auto-phrase; }')
# 各ページの <head> の中では、CSS は JS の "…" の文字列の中に入っているので、" を \" にする
QUOTE_RULE_INLINE = QUOTE_RULE.replace('"', '\\"')
RULE_RE = re.compile(r'\.meguru-site-loader__copy > small \{[^}]*\}')


def picker_js(lines_js, target):
    """ことばを一つ選んで target（<small>）に入れる JS。前の回と同じものは避ける。

    読み込み画面が出ているあいだにページが次のページへ移ったとき（すぐ転送されるページなど）は、
    ひとつの読み込みとして見えるので、次のページでも同じことばを続けて出す（途中で入れ替わらない）。
    """
    return (f"var q={lines_js},k='{STORE_KEY}',p=NaN,i=-1,c;"
            "try{c=JSON.parse(sessionStorage.getItem(k+'-carry')||'null');sessionStorage.removeItem(k+'-carry');"
            "if(c&&Date.now()-c.t<3000&&q[c.i])i=c.i}catch(e){}"
            "if(i<0){try{p=parseInt(localStorage.getItem(k),10)}catch(e){}"
            "i=Math.floor(Math.random()*q.length);"
            "if(i===p&&q.length>1)i=(i+1+Math.floor(Math.random()*(q.length-1)))%q.length;"
            "try{localStorage.setItem(k,String(i))}catch(e){}}"
            "addEventListener('pagehide',function(){if(document.querySelector('.meguru-site-loader:not(.is-leaving)'))"
            "try{sessionStorage.setItem(k+'-carry',JSON.stringify({i:i,t:Date.now()}))}catch(e){}});"
            f"if({target})({target}).textContent=q[i];")


def pages():
    found = [os.path.join(APP, 'index.html')] + sorted(glob.glob(os.path.join(APP, 'public', '**', 'index.html'), recursive=True))
    return [path for path in found if "if(d.querySelector('.meguru-site-loader'))return" in open(path, encoding='utf-8').read()]


def patch_page(path):
    text = open(path, encoding='utf-8').read()
    start = text.index("if(d.querySelector('.meguru-site-loader'))return")
    end = text.index('</script>', start)
    snippet = text[start:end]
    new = RULE_RE.sub(lambda _: QUOTE_RULE_INLINE, snippet, count=1)
    # 「読み込んでいます…」の行は空にして、下の JS でことばを入れる
    new = re.sub(r'<small>[^<]*</small>', '<small></small>', new, count=1)
    lines_js = json.dumps(LINES, ensure_ascii=True)
    code = '/*loading-lines*/' + picker_js(lines_js, "l.querySelector('small')") + '/*/loading-lines*/'
    if '/*loading-lines*/' in new:
        new = re.sub(r'/\*loading-lines\*/.*?/\*/loading-lines\*/', lambda _: code, new, count=1, flags=re.S)
    else:
        anchor = 'd.appendChild(l);window.__meguruSiteLoaderBootedAt'
        if anchor not in new:
            raise SystemExit(f'読み込み画面の書きこみ場所が見つからない：{path}')
        new = new.replace(anchor, code + anchor, 1)
    if new.count('<small></small>') != 1 or QUOTE_RULE_INLINE not in new:
        raise SystemExit(f'読み込み画面の形が思っていたものとちがう：{path}')
    if new != snippet:
        with open(path, 'w', encoding='utf-8') as handle:
            handle.write(text[:start] + new + text[end:])
        return True
    return False


def patch_site_loader():
    text = open(SITE_LOADER, encoding='utf-8').read()
    new = RULE_RE.sub(lambda _: QUOTE_RULE, text, count=1)
    new = re.sub(r'<small>[^<]*</small>', '<small></small>', new, count=1)
    lines_js = json.dumps(LINES, ensure_ascii=False)
    block = ('  // loading-lines:start（tools/site-loader/loading-lines.py が書く。ことばはそちらで直す）\n'
             '  if (!loader.dataset.line) {\n'
             '    loader.dataset.line = \'1\'\n'
             f"    const quote = loader.querySelector('.meguru-site-loader__copy > small')\n"
             f"    if (quote && !quote.textContent.trim()) {{ {picker_js(lines_js, 'quote')} }}\n"
             '  }\n'
             '  // loading-lines:end\n')
    if '// loading-lines:start' in new:
        new = re.sub(r'  // loading-lines:start.*?// loading-lines:end\n', lambda _: block, new, count=1, flags=re.S)
    else:
        anchor = "  root.classList.add('meguru-site-loading', 'meguru-content-waiting')\n"
        if anchor not in new:
            raise SystemExit('site-loader.js の書きこみ場所が見つからない')
        new = new.replace(anchor, block + anchor, 1)
    if new != text:
        with open(SITE_LOADER, 'w', encoding='utf-8') as handle:
            handle.write(new)
        return True
    return False


def main():
    found = pages()
    if not found:
        raise SystemExit('読み込み画面のあるページが見つからない')
    changed = [os.path.relpath(path, APP) for path in found if patch_page(path)]
    if patch_site_loader():
        changed.append(os.path.relpath(SITE_LOADER, APP))
    print(f'ことば {len(LINES)} 個／読み込み画面のあるページ {len(found)} 個／書きかえ {len(changed)} 個')
    for path in changed:
        print(' ', path)


if __name__ == '__main__':
    sys.exit(main())
