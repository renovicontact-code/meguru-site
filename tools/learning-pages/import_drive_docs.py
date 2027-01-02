"""Googleドライブ「学びのページ｜修正版」の Googleドキュメント（.docx に書き出したもの）と管理表（.xlsx）を読み、
サイトの学びのページ（public/learning-books/）を作る。読み取れない書式や管理表との食い違いは report.json に残す。

使い方（ドライブから書き出したファイルを、作業用のフォルダに置いてから）:
  python3 -I tools/learning-pages/import_drive_docs.py <docx フォルダ> <管理表.xlsx> <ドライブの一覧.json> <作業フォルダ> [public/learning-books]
  - docx フォルダ … <ドキュメントのファイルID>.docx を並べたもの
  - ドライブの一覧.json … [{id, title, mimeType, parentId}] （フォルダ内のファイル一覧）
  - 作業フォルダ … books.json（取り込んだ全ページ）・report.json（不備の一覧）・sheet.json を書く
  - 最後の引数を付けると、サイトのファイル（index.js と pages/<書ID>.json・quizzes/<書ID>.json）を書き直す

ドキュメントの「学びのページ獲得前クイズ」（初級・中級・上級ごとに選択式3問と記述式1問、正解・解説・回答例）は、
ページとは別の quizzes/<書ID>.json に書く（会員の学びの書に写すページの中身を大きくしないため）

サイトに載せるページは、1つの動画に1枚だけ。どのページを載せるかは、管理表の「サイト反映」の列で決める：
  反映済み … サイトに載せる ／ 未反映 … 載せない（books.json には残す）
同じ動画に「反映済み」が2枚以上あるときや、空欄の行があるときは、報告して、番号の小さいページを載せる。
サイトに載せたページと管理表の記入が違う行は reflect.json に書くので、管理表の列をそのとおりに直す
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

import docx
import openpyxl

DOCX_DIR, XLSX, LISTING, OUT = (Path(a) for a in sys.argv[1:5])
SITE = Path(sys.argv[5]) if len(sys.argv) > 5 else None
OUT.mkdir(parents=True, exist_ok=True)

# 物語の最初の学びのページ。中身は public/meguru/learning-pages.js の DEFAULT_BOOK（付箋の言葉つき）を使うので、ファイルは作らない
INITIAL_BOOK_ID = 'ECHO-V1201818908-01'
IMPORTED_AT = '2026-12-31'
# 管理表で、サイトに載せるページを決める列
REFLECT_COLUMN = 'サイト反映'
REFLECTED, NOT_REFLECTED = '反映済み', '未反映'
# 付箋を貼る重要な言葉（{"<ページID>#<段階>": ["言葉", ...]}）。ドキュメントには書かれていないので、ここで持つ。
# 要点と本文の中の、その言葉が出てくる所すべてに付箋が貼られる（題には貼られない）。取り込みなおしても残る。
# 要点にも本文にもない言葉（ドキュメントで文章を書きかえたとき）は外し、報告の notes に書く。言葉が一つもなくなった段階は、選びなおす
#
# 言葉の選び方（それらしい言葉を隠すだけでは意味がない。読み返したときに、大切なことを思い出せる所を隠す）:
#   1. その段階で持ち帰ることを、一文にする（問いの「確認ポイント」も見る）。それを言い切っている文から選ぶ
#   2. 隠す … 考え方や制度の名前、覚えておきたい数字・期限・条件、計算のしかた、結論の芯になる言葉。「あれ、なんだっけ？」と手が止まるもの
#   3. 隠さない … 場面やたとえ話の言葉、どこにでも出てくる言葉（理由・目的・工夫など）、題や隠れていない所に答えが見えている言葉、
#      読まなくても当てられる言葉、長い言葉の一部だけ。一つの文で、名前と説明の両方は隠さない
#   4. 2〜14字（「」や句読点は入れない）、一段階に2〜4個（中身が濃い段階は5個まで）。数を合わせるために、弱い言葉を足さない
KEY_TERMS_FILE = Path(__file__).with_name('key-terms.json')
if not KEY_TERMS_FILE.exists():
    # ないまま取り込むと、すべてのページの付箋が消えてしまうので止める
    sys.exit(f'{KEY_TERMS_FILE.name} が見つかりません（付箋を貼る重要な言葉の一覧）。取り込みを止めました')
KEY_TERMS = json.loads(KEY_TERMS_FILE.read_text(encoding='utf-8'))
# 付箋の言葉が一つもない段階（新しいページや、文章が大きく変わったページ）。サイトに載せるページの分だけ、最後に一覧を出す
WITHOUT_TERMS = []

STAGES = {'初級': 1, '中級': 2, '上級': 3}
STAGES_BY_NUMBER = {number: name for name, number in STAGES.items()}
VOLUME_LABELS = {'表示タイトル': 'displayTitle', '要点': 'keyPoint', '解説': 'body', 'エコーの基本反応': 'echoResponse'}
QUESTION_LABELS = {
    '質問ID': 'id', '解放される難易度': 'stageLabel', '問いの種類': 'kind', 'エコーの質問本文': 'prompt',
    '回答後の確認ポイント': 'confirmation', '回答例': 'answerExample', '自己評価の観点': 'selfEvaluation',
    '回答後のエコーの反応': 'echoResponse',
}
KINDS = {'知識の想起': 'recall', '学びを使った判断': 'judgment', '個人の振り返り': 'reflection'}
# サイトにない問いの種類は、表示はドキュメントの言葉のまま（kindLabel）、自己評価の4段階の文言はサイトの3種類から選ぶ
KIND_FALLBACK = {'応用判断': 'judgment', '場面判断': 'judgment', '理由説明': 'judgment', '理解確認': 'recall', '自分の場面への接続': 'reflection'}
GENRES = {'金融資産': 'financial', '人的資産': 'human', '関係資産': 'relationship', '経験資産': 'experience'}
RATINGS = {
    'recall': {'Again': '思い出せなかった', 'Hard': '難しかったが思い出せた', 'Good': '思い出せた', 'Easy': 'すぐに思い出せた'},
    'judgment': {'Again': '判断の視点を挙げられなかった', 'Hard': '難しかったが判断の視点を挙げられた', 'Good': '場面に合わせて考えられた', 'Easy': 'すぐに場面へ応用できた'},
    'reflection': {'Again': 'まだ考えをまとめられなかった', 'Hard': '難しかったが自分の考えを整理できた', 'Good': '自分の考えを整理できた', 'Easy': 'すぐに自分の考えを言葉にできた'},
}
KIND_LABELS = {'recall': '知識の想起', 'judgment': '学びを使った判断', 'reflection': '個人の振り返り'}
EXPECTED_STAGE = {1: '初級', 2: '初級', 3: '初級', 4: '中級', 5: '上級'}

ALL_LABELS = set(VOLUME_LABELS) | set(QUESTION_LABELS)

# 学びのページ獲得前クイズ
QUIZ_HEADING = '学びのページ獲得前クイズ'
QUIZ_ANSWERS_HEADING = '正解と解説、記述式の回答例（回答後に表示）'
# クイズの説明文の書き出し。「初級は学びの直後」の書式は、クイズが開く時期（1週間後・1か月後）も書いてある。
# サイトの解放条件（初級＝動画の再生、中級・上級＝前の級のクリア）には日数がないので、時期は取り込まず、報告の notes に書く
QUIZ_TIMED_INTRO_START = '初級は学びの直後'
QUIZ_INTRO_STARTS = ('動画を見たら', QUIZ_TIMED_INTRO_START)
QUIZ_LINK_TEXT = '対象動画を開く'
QUIZ_LETTERS = ('A', 'B', 'C')
QUIZ_CHOICES = 3


def clean(text):
    text = unicodedata.normalize('NFC', str(text or ''))
    text = text.replace(' ', ' ').replace('​', '').replace('﻿', '')
    return text.strip()


def paragraphs_of(path):
    document = docx.Document(str(path))
    lines = []
    for block in document.element.body.iterchildren():
        tag = block.tag.rsplit('}', 1)[-1]
        if tag == 'p':
            lines.append(''.join(node.text or '' for node in block.iter() if node.tag.endswith('}t')))
        elif tag == 'tbl':
            lines.append('\x00TABLE')
    return [clean(line) for line in lines]


def label_of(line):
    bare = re.sub(r'\s+', '', line)
    if bare in ALL_LABELS or bare in ('テーマID', '共通タイトル'):
        return bare, ''
    match = re.match(r'^([^：:]{1,20})[：:]\s*(.*)$', line)
    if not match:
        return None, None
    return match.group(1).strip(), match.group(2).strip()


def parse_doc(path):
    issues = []
    lines = paragraphs_of(path)
    if '\x00TABLE' in lines:
        issues.append('表（テーブル）が含まれています。表の中身は取り込んでいません')
    volumes = {}
    questions = {}
    section = None          # ('volume', stage) / ('questions',)
    current_q = None
    field = None            # name of the field that collects the following paragraphs
    target = None           # dict that receives the field
    unknown = []
    meta = {}
    quiz = {'stages': {}, 'intro': [], 'issues': []}
    qstate = {'part': None, 'stage': None, 'choice': None, 'field': None}
    for raw in lines:
        if raw == '\x00TABLE':
            continue
        line = re.sub(r'^#+\s*', '', raw)
        if not line:
            continue
        if line == QUIZ_HEADING:
            if section == ('quiz',):
                issues.append(f'「{QUIZ_HEADING}」が2回あります')
            section = ('quiz',)
            field = target = None
            current_q = None
            qstate.update(part='intro', stage=None, choice=None, field=None)
            continue
        if section == ('quiz',):
            quiz_line(line, quiz, qstate)
            continue
        heading = re.match(r'^■\s*(初級|中級|上級|共通の質問一覧)\s*$', line)
        if heading:
            name = heading.group(1)
            if name == '共通の質問一覧':
                section = ('questions',)
            else:
                stage = STAGES[name]
                if stage in volumes:
                    issues.append(f'「■ {name}」が2回あります')
                volumes[stage] = {'stage': stage}
                section = ('volume', stage)
            field = target = None
            current_q = None
            continue
        # 学びのページ以外の節（「■ 実践プランニング」など）は取り込まない。次の「■ 初級」などまで読み飛ばす
        other = re.match(r'^■\s*(.+?)\s*$', line)
        if other:
            section = ('other', other.group(1))
            meta.setdefault('skipped', []).append(other.group(1))
            field = target = None
            current_q = None
            continue
        if section and section[0] == 'other':
            continue
        qhead = re.match(r'^[【\[]?\s*Q\s*(\d)\s*[】\]]?\s*$', line)
        if qhead:
            number = int(qhead.group(1))
            if section != ('questions',):
                issues.append(f'【Q{number}】が「■ 共通の質問一覧」の外にあります')
            if number in questions:
                issues.append(f'【Q{number}】が2回あります')
            current_q = questions.setdefault(number, {'number': number})
            field = target = None
            continue
        label, rest = label_of(line)
        if label in ('テーマID', '書ID', '共通タイトル') and section is None:
            meta[label] = rest
            continue
        if label in ALL_LABELS:
            if section is None:
                issues.append(f'見出し（■ 初級など）より前に「{label}」があります')
                continue
            if section[0] == 'volume':
                key = VOLUME_LABELS.get(label)
                if not key:
                    issues.append(f'■ {list(STAGES)[section[1]-1]} に質問用の項目「{label}」があります')
                    continue
                target = volumes[section[1]]
            else:
                key = QUESTION_LABELS.get(label)
                if not key or current_q is None:
                    issues.append(f'質問一覧の中に位置の分からない「{label}」があります')
                    continue
                target = current_q
            if key in target:
                issues.append(f'{describe(section, current_q)}の「{label}」が2回あります')
            target[key] = [rest] if rest else []
            field = key
            continue
        if label and len(label) <= 12 and not re.search(r'[。、]', label):
            unknown.append(line[:40])
        if field is None or target is None:
            if section is None and line in ('学びのページ',):
                continue
            issues.append(f'どの項目にも属さない文があります：「{line[:40]}」')
            continue
        target[field].append(line)
    unknown = [u for u in unknown if not u.startswith('仮の一例')]
    if unknown:
        # A body sentence can contain "：" legitimately; only report it once, as a check request
        issues.append('本文中に「○○：」で始まる行があります（項目名の誤りでないか確認）：' + ' / '.join(f'「{u}」' for u in unknown[:3]))
    return volumes, questions, issues, meta, quiz


def quiz_digit(text):
    return int(unicodedata.normalize('NFKC', text))


def quiz_letter(text):
    return unicodedata.normalize('NFKC', text).upper()


def quiz_line(line, quiz, state):
    """「学びのページ獲得前クイズ」の1行を読む。state … part（intro / questions / answers）・stage・choice・field"""
    stage_name = STAGES_BY_NUMBER.get(state['stage'], '')
    if line == QUIZ_LINK_TEXT:
        return
    if line.startswith(QUIZ_INTRO_STARTS) and state['part'] == 'intro':
        quiz['intro'].append(line)
        return
    if line in STAGES and state['part'] in ('intro', 'questions'):
        stage = STAGES[line]
        if stage in quiz['stages']:
            quiz['issues'].append(f'クイズの「{line}」が2回あります')
        quiz['stages'][stage] = {'stage': stage, 'choices': {}, 'written': {'prompt': [], 'examples': {}}}
        state.update(part='questions', stage=stage, choice=None, field=None)
        return
    if line == QUIZ_ANSWERS_HEADING:
        state.update(part='answers', stage=None, choice=None, field=None)
        return
    answers_head = re.match(r'^(初級|中級|上級)の正解と解説・回答例$', line)
    if answers_head and state['part'] == 'answers':
        stage = STAGES[answers_head.group(1)]
        if stage not in quiz['stages']:
            quiz['issues'].append(f'クイズの「{answers_head.group(1)}」の問題がないのに、正解と解説があります')
            quiz['stages'][stage] = {'stage': stage, 'choices': {}, 'written': {'prompt': [], 'examples': {}}}
        state.update(stage=stage, choice=None, field=None)
        return
    current = quiz['stages'].get(state['stage'])
    if current is None:
        quiz['issues'].append(f'クイズの級（初級・中級・上級）が分からない行があります：「{line[:40]}」')
        return
    if state['part'] == 'questions':
        match = re.match(r'^選択式\s*([0-9０-９])\s+(.+)$', line)
        if match:
            number = quiz_digit(match.group(1))
            if number in current['choices']:
                quiz['issues'].append(f'クイズ{stage_name}の選択式{number}が2回あります')
            current['choices'][number] = {'prompt': [match.group(2).strip()], 'options': {}}
            state.update(choice=number, field=('prompt',))
            return
        match = re.match(r'^([A-Za-zＡ-Ｚａ-ｚ])\s+(.+)$', line)
        if match and state['choice'] is not None:
            letter = quiz_letter(match.group(1))
            options = current['choices'][state['choice']]['options']
            if letter in options:
                quiz['issues'].append(f'クイズ{stage_name}の選択式{state["choice"]}に選択肢{letter}が2つあります')
            options[letter] = [match.group(2).strip()]
            state.update(field=('option', letter))
            return
        match = re.match(r'^記述式\s+(.+)$', line)
        if match:
            if current['written']['prompt']:
                quiz['issues'].append(f'クイズ{stage_name}の記述式が2つあります')
            current['written']['prompt'] = [match.group(1).strip()]
            state.update(choice=None, field=('written',))
            return
    elif state['part'] == 'answers':
        match = re.match(r'^選択式\s*([0-9０-９])\s+([A-Za-zＡ-Ｚａ-ｚ])\s+(.+)$', line)
        if match:
            number = quiz_digit(match.group(1))
            choice = current['choices'].setdefault(number, {'prompt': [], 'options': {}})
            if 'answer' in choice:
                quiz['issues'].append(f'クイズ{stage_name}の選択式{number}の正解が2回あります')
            choice['answer'] = quiz_letter(match.group(2))
            choice['answerText'] = match.group(3).strip()
            state.update(choice=number, field=('answerText',))
            return
        match = re.match(r'^解説\s+(.+)$', line)
        if match and state['choice'] is not None:
            choice = current['choices'][state['choice']]
            if choice.get('explanation'):
                quiz['issues'].append(f'クイズ{stage_name}の選択式{state["choice"]}の解説が2回あります')
            choice['explanation'] = [match.group(1).strip()]
            state.update(field=('explanation',))
            return
        match = re.match(r'^記述式\s*回答例\s*([0-9０-９])\s+(.+)$', line)
        if match:
            number = quiz_digit(match.group(1))
            if number in current['written']['examples']:
                quiz['issues'].append(f'クイズ{stage_name}の記述式の回答例{number}が2回あります')
            current['written']['examples'][number] = [match.group(2).strip()]
            state.update(choice=None, field=('example', number))
            return
    # 上のどれでもない行は、直前の項目の続き（段落が分かれた文）として読む
    field = state['field']
    holder = None
    if field == ('prompt',) and state['choice'] is not None:
        holder = current['choices'][state['choice']]['prompt']
    elif field and field[0] == 'option' and state['choice'] is not None:
        holder = current['choices'][state['choice']]['options'][field[1]]
    elif field == ('written',):
        holder = current['written']['prompt']
    elif field == ('explanation',) and state['choice'] is not None:
        holder = current['choices'][state['choice']]['explanation']
    elif field and field[0] == 'example':
        holder = current['written']['examples'][field[1]]
    if holder is None:
        quiz['issues'].append(f'クイズ{stage_name}に、どの項目にも属さない文があります：「{line[:40]}」')
        return
    holder.append(line)
    quiz['issues'].append(f'クイズ{stage_name}に、項目の続きとして読んだ段落があります（確認）：「{line[:40]}」')


def build_quiz(quiz, entry):
    """読み取ったクイズを、サイトに置く形にする。足りないところは entry['issues'] に書く"""
    entry['issues'].extend(quiz['issues'])
    stages = []
    for stage, name in ((1, '初級'), (2, '中級'), (3, '上級')):
        source = quiz['stages'].get(stage)
        if not source:
            entry['issues'].append(f'クイズの「{name}」がありません')
            continue
        complete = True
        choices = []
        for number in range(1, QUIZ_CHOICES + 1):
            choice = source['choices'].get(number)
            if not choice or not joined(choice.get('prompt', []), ''):
                entry['issues'].append(f'クイズ{name}の選択式{number}がありません')
                complete = False
                continue
            letters = sorted(choice['options'])
            if tuple(letters) != QUIZ_LETTERS:
                entry['issues'].append(f'クイズ{name}の選択式{number}の選択肢が {"・".join(letters) or "なし"} です（A・B・Cの3つのはず）')
                complete = False
                continue
            options = [joined(choice['options'][letter], '\n') for letter in QUIZ_LETTERS]
            if not all(options):
                entry['issues'].append(f'クイズ{name}の選択式{number}に空の選択肢があります')
                complete = False
            answer = choice.get('answer')
            if answer not in QUIZ_LETTERS:
                entry['issues'].append(f'クイズ{name}の選択式{number}の正解がありません')
                complete = False
                continue
            answer_text = joined(choice.get('answerText', []) if isinstance(choice.get('answerText'), list) else [choice.get('answerText', '')], '')
            if re.sub(r'\s+', '', answer_text) != re.sub(r'\s+', '', options[QUIZ_LETTERS.index(answer)]):
                entry['issues'].append(f'クイズ{name}の選択式{number}：正解「{answer}　{answer_text[:30]}」が選択肢{answer}の文「{options[QUIZ_LETTERS.index(answer)][:30]}」と違います')
            explanation = joined(choice.get('explanation', []), '\n')
            if not explanation:
                entry['issues'].append(f'クイズ{name}の選択式{number}の解説がありません')
            choices.append({'prompt': joined(choice['prompt'], '\n'), 'options': options, 'answer': answer, 'explanation': explanation})
        written_prompt = joined(source['written']['prompt'], '\n')
        if not written_prompt:
            entry['issues'].append(f'クイズ{name}の記述式がありません')
            complete = False
        examples = [joined(source['written']['examples'][n], '\n') for n in sorted(source['written']['examples'])]
        if not examples:
            entry['issues'].append(f'クイズ{name}の記述式の回答例がありません')
        elif len(examples) != 3:
            entry['notes'].append(f'クイズ{name}の記述式の回答例が{len(examples)}つ')
        if complete:
            stages.append({'stage': stage, 'choices': choices, 'written': {'prompt': written_prompt, 'examples': examples}})
    return stages


def quiz_video_link(path):
    """「対象動画を開く」のリンク先（なければ空）"""
    document = docx.Document(str(path))
    namespace = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
    for hyperlink in document.element.body.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}hyperlink'):
        text = ''.join(node.text or '' for node in hyperlink.iter() if node.tag.endswith('}t'))
        if clean(text) != QUIZ_LINK_TEXT:
            continue
        rel = document.part.rels.get(hyperlink.get(namespace))
        return rel.target_ref if rel is not None else ''
    return ''


def describe(section, question):
    if section and section[0] == 'volume':
        return f'■ {list(STAGES)[section[1]-1]} '
    if question:
        return f'【Q{question["number"]}】'
    return ''


def joined(values, sep='\n\n'):
    return sep.join(v for v in values if v)


QUOTE_STRIPPED = []
QUIZ_INTROS = set()


def unquote(text, where):
    if text.startswith('「') and text.endswith('」') and text.count('「') == 1 and text.count('」') == 1:
        QUOTE_STRIPPED.append(where)
        return text[1:-1]
    return text


def load_sheet_rows():
    workbook = openpyxl.load_workbook(str(XLSX), data_only=True)
    rows = {}
    duplicates = []
    for sheet in workbook.worksheets:
        header = None
        for row in sheet.iter_rows(values_only=True):
            cells = [clean(c) if c is not None else '' for c in row]
            if '書ID' in cells and header is None:
                header = cells
                continue
            if header is None or not cells or not re.match(r'^ECHO-V\d+-\d+$', cells[header.index('書ID')] if '書ID' in header else ''):
                continue
            record = {name: cells[i] if i < len(cells) else '' for i, name in enumerate(header) if name}
            record['sheet'] = sheet.title
            book_id = record['書ID']
            if '資産ジャンル' not in header:
                continue  # 補助の表（フォーム出典確認など）。カテゴリーの表の行を使う
            if book_id in rows:
                duplicates.append((book_id, rows[book_id]['sheet'], sheet.title))
                continue
            rows[book_id] = record
    return rows, duplicates


def reflected_books(books, sheet_rows, report):
    """サイトに載せるページ（1つの動画に1枚）を、管理表の「サイト反映」の列で選ぶ"""
    if not any(REFLECT_COLUMN in row for row in sheet_rows.values()):
        sys.exit(f'管理表に「{REFLECT_COLUMN}」の列が見つかりません。どのページを載せるか分からないので、取り込みを止めました')
    entries = {entry['id']: entry for entry in report if entry.get('id')}
    videos = {}
    for book in sorted(books, key=lambda b: b['id']):
        videos.setdefault(book['videoId'], []).append(book)
    chosen, mismatches = [], []
    for video, pages in videos.items():
        status = {}
        for book in pages:
            status[book['id']] = sheet_rows.get(book['id'], {}).get(REFLECT_COLUMN, '')
            if status[book['id']] not in (REFLECTED, NOT_REFLECTED):
                entries[book['id']]['issues'].append(f'管理表の「{REFLECT_COLUMN}」が「{status[book["id"]]}」です（{REFLECTED}／{NOT_REFLECTED} のどちらかにする）')
        marked = [book for book in pages if status[book['id']] == REFLECTED]
        if len(marked) > 1:
            entries[marked[0]['id']]['issues'].append(f'同じ動画に「{REFLECTED}」のページが{len(marked)}枚あります。1枚目だけを載せました：' + '、'.join(b['id'] for b in marked))
        # 「反映済み」がなく、まだ記入のないページがあるとき（新しく足した動画など）は、そのうち番号の小さいページを載せる
        page = (marked or [book for book in pages if status[book['id']] != NOT_REFLECTED] or [None])[0]
        initial = next((book for book in pages if book['id'] == INITIAL_BOOK_ID), None)
        if initial and page is not initial:
            entries[INITIAL_BOOK_ID]['issues'].append('物語の最初の動画は、このページを載せます（物語で使うため、ほかのページには替えられません）')
            page = initial
        if page:
            chosen.append(page)
        else:
            entries[pages[0]['id']]['notes'].append('この動画は、管理表ですべて「未反映」なので、サイトに学びのページがありません')
        for book in pages:
            want = REFLECTED if book is page else NOT_REFLECTED
            if status[book['id']] != want:
                mismatches.append({'id': book['id'], 'sheet': sheet_rows.get(book['id'], {}).get('sheet', ''), 'now': status[book['id']], 'want': want})
    return chosen, mismatches


def write_reflected_exceptions(books):
    """番号 01 以外のページを載せた動画を、learning-pages.js の REFLECTED_PAGES に書く（会員の学びの書を1つの動画に1枚にまとめるため）"""
    script = SITE.parent / 'meguru' / 'learning-pages.js'
    if not script.exists():
        return
    exceptions = {book['videoId']: book['id'] for book in books if not book['id'].endswith('-01')}
    text = script.read_text(encoding='utf-8')
    literal = '{' + ', '.join(f"'{video}': '{book_id}'" for video, book_id in sorted(exceptions.items())) + '}'
    updated, count = re.subn(r'(const REFLECTED_PAGES = )\{[^}]*\}', lambda m: m.group(1) + literal, text)
    if count != 1:
        raise SystemExit(f'{script} で REFLECTED_PAGES が {count} 件見つかりました（1件のはず）')
    if updated != text:
        script.write_text(updated, encoding='utf-8')
        print('REFLECTED_PAGES を書き直しました。learning-pages.js を読み込む HTML の ?v= も変えてください：', literal)


def site_book(book, rev):
    """サイトに置く形。会員の学びの書に写しが入るので、画面で使わない項目は持たせない"""
    questions = []
    for question in book['questions']:
        item = {k: question[k] for k in ('id', 'number', 'evaluationKind', 'prompt', 'confirmation', 'answerExample', 'selfEvaluation', 'echoResponse', 'source')}
        if question['kindLabel'] != KIND_LABELS[question['evaluationKind']]:
            item['kindLabel'] = question['kindLabel']
        questions.append(item)
    return {
        'id': book['id'],
        'title': book['title'],
        'genre': book['genre'],
        'summary': book['summary'],
        'paragraphs': [],
        'source': '学びのページ（修正版）',
        'origin': 'chest',
        'discoveredAt': f'{IMPORTED_AT}T00:00:00.000Z',
        'echoResponse': book['echoResponse'],
        'reflections': [],
        'volumes': book['volumes'],
        'questions': questions,
        'videoTitle': book['videoTitle'],
        'videoUrl': book['videoUrl'],
        'publicationStatus': 'published',
        'catalog': 'drive',
        'catalogRev': rev,
    }


def write_site(books):
    import hashlib
    pages = SITE / 'pages'
    pages.mkdir(parents=True, exist_ok=True)
    for old in pages.glob('*.json'):
        old.unlink()
    quizzes = SITE / 'quizzes'
    quizzes.mkdir(parents=True, exist_ok=True)
    for old in quizzes.glob('*.json'):
        old.unlink()
    entries = []
    for book in sorted(books, key=lambda b: b['id']):
        body = site_book(book, '')
        rev = hashlib.sha256(json.dumps(body, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]
        entry = {'id': book['id'], 'title': book['title'], 'genre': book['genre'], 'video': book['videoId'], 'rev': rev}
        if len(book['quiz']) == 3:
            quiz = {'format': 'meguru-learning-quiz', 'version': 1, 'id': book['id'], 'stages': book['quiz']}
            quiz_text = json.dumps(quiz, ensure_ascii=False, separators=(',', ':'))
            entry['quiz'] = hashlib.sha256(quiz_text.encode()).hexdigest()[:10]
            (quizzes / f"{book['id']}.json").write_text(quiz_text + '\n', encoding='utf-8')
        if book['id'] == INITIAL_BOOK_ID:
            entry['builtIn'] = True
        else:
            body['catalogRev'] = rev
            (pages / f"{book['id']}.json").write_text(json.dumps(body, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        entries.append(entry)
    lines = ',\n'.join('    ' + json.dumps(entry, ensure_ascii=False, separators=(',', ':')) for entry in entries)
    (SITE / 'index.js').write_text(
        '// 学びのページの一覧（Googleドライブ「学びのページ｜修正版」から取り込み。tools/learning-pages/import_drive_docs.py で作る。手で書き換えない）\n'
        '// 1つの動画に1枚だけ（管理表の「サイト反映」が「反映済み」のページ）。「未反映」のページは、ここにも pages・quizzes にもない\n'
        '// video … そのページを獲得できる動画（Vimeo の動画ID）。動画会員サイトは、「タスクを完了する」を押したあと、ページごとにクイズに答えて提出すると渡す\n'
        '// rev … ページの中身の版。中身が変わると変わり、獲得済みのページも新しい中身に置き換わる\n'
        '// 中身（初級・中級・上級と5つの質問）は pages/<id>.json にあり、獲得するときに読み込む。builtIn は learning-pages.js に入っている物語の最初のページ\n'
        '// quiz … 学びのページ獲得前クイズ（quizzes/<id>.json）の版。初級・中級・上級のクイズがそろっているページだけにある\n'
        f"window.MEGURU_LEARNING_CATALOG = {{\n  format: 'meguru-learning-catalog',\n  version: 1,\n  importedAt: '{IMPORTED_AT}',\n  books: [\n{lines},\n  ],\n}}\n",
        encoding='utf-8')
    # 一覧は7日間キャッシュされるので、中身が変わったら、読み込む側の ?v= も変える（変えないと、古い一覧が残る）
    version = hashlib.sha256((SITE / 'index.js').read_bytes()).hexdigest()[:10]
    html = SITE.parent / 'video-learning' / 'index.html'
    if html.exists():
        text = html.read_text(encoding='utf-8')
        updated, count = re.subn(r'(learning-books/index\.js\?v=)[^"\']*', rf'\g<1>{version}', text)
        if count != 1:
            raise SystemExit(f'{html} で learning-books/index.js の読み込みが {count} 件見つかりました（1件のはず）')
        if updated != text:
            html.write_text(updated, encoding='utf-8')
        print('catalog version', version, 'set in', html)
    print('site files', len(entries), 'written to', SITE)


def main():
    listing = json.load(open(LISTING))
    folders = {item['id']: item['title'] for item in listing if item['mimeType'].endswith('folder')}
    docs = [item for item in listing if item['mimeType'] == 'application/vnd.google-apps.document']
    sheet_rows, sheet_duplicates = load_sheet_rows()
    books = []
    report = []
    for item in sorted(docs, key=lambda d: d['title']):
        title_match = re.search(r'(ECHO-V(\d+)-(\d+))\s*(.*)$', item['title'])
        if not title_match:
            # 書IDのないドキュメント（メモ・ひな形など）は取り込まず、報告だけする
            report.append({'id': '', 'fileId': item['id'], 'docTitle': item['title'], 'issues': ['ドキュメント名に書ID（ECHO-V…-01 など）がないため、取り込んでいません']})
            continue
        book_id, video_id, common_title = title_match.group(1), title_match.group(2), clean(title_match.group(4))
        path = DOCX_DIR / f"{item['id']}.docx"
        entry = {'id': book_id, 'fileId': item['id'], 'docTitle': item['title'], 'folder': folders.get(item.get('parentId'), '（直下）'), 'issues': []}
        report.append(entry)
        if not path.exists():
            entry['issues'].append('ドキュメントを取得できませんでした')
            continue
        volumes, questions, issues, meta, quiz = parse_doc(path)
        entry['issues'].extend(issues)
        entry['notes'] = []
        quiz_stages = build_quiz(quiz, entry)
        QUIZ_INTROS.update(quiz['intro'])
        if any(text.startswith(QUIZ_TIMED_INTRO_START) for text in quiz['intro']):
            entry['notes'].append('クイズが開く時期（中級は1週間後、上級は1か月後）が書いてありますが、サイトの解放条件には入っていません')
        link = quiz_video_link(path)
        if not link:
            entry['issues'].append('クイズの「対象動画を開く」のリンクがありません')
        elif f'/{video_id}' not in link:
            entry['issues'].append(f'クイズの「対象動画を開く」のリンクが動画{video_id}を指していません：{link}')
        theme_id = meta.get('テーマID') or meta.get('書ID')
        if theme_id and theme_id != book_id:
            entry['issues'].append(f'冒頭のテーマID「{theme_id}」がドキュメント名の書ID（{book_id}）と違います')
        if meta.get('共通タイトル') and clean(meta['共通タイトル']) != common_title:
            entry['issues'].append(f'冒頭の共通タイトル「{meta["共通タイトル"]}」がドキュメント名と違います')
        if meta.get('skipped'):
            entry['notes'].append('学びのページ以外の節を取り込んでいません：' + '、'.join(f'「■ {name}」' for name in meta['skipped']))
        if {'テーマID', '書ID', '共通タイトル'} & set(meta):
            entry['notes'].append('冒頭にテーマID・共通タイトルの行がある書式')
        sheet = sheet_rows.get(book_id)
        if not sheet:
            entry['issues'].append('管理表に同じ書IDの行がありません')
            sheet = {}
        # volumes
        built_volumes = []
        for stage, name in ((1, '初級'), (2, '中級'), (3, '上級')):
            volume = volumes.get(stage)
            if not volume:
                entry['issues'].append(f'「■ {name}」がありません')
                continue
            for label, key in VOLUME_LABELS.items():
                if not joined(volume.get(key, [])):
                    entry['issues'].append(f'■ {name} の「{label}」が空です')
            display = joined(volume.get('displayTitle', []), ' ')
            base = re.sub(rf'\s*[｜|]?\s*[（(]?{name}[）)]?\s*$', '', display)
            # 「タイトル｜初級」の区切り記号が残らないようにする
            base = re.sub(r'\s*[｜|]\s*$', '', base)
            if base and base != common_title:
                entry['notes'].append(f'段階ごとの表示タイトル（{name}：「{base}」）')
            if len(volume.get('keyPoint', [])) > 1:
                pass  # multi-paragraph key point is fine; joined with a newline
            key_point = joined(volume.get('keyPoint', []), '\n')
            body_text = joined(volume.get('body', []))
            terms = [term for term in KEY_TERMS.get(f'{book_id}#{stage}', []) if isinstance(term, str) and term]
            # 付箋は、要点にも本文にも貼られる（public/meguru/learning-pages.js の clozeSegments）
            kept = [term for term in terms if term in key_point or term in body_text]
            if len(kept) != len(terms):
                entry['notes'].append(f'{name}の付箋の言葉のうち、要点にも本文にもない言葉を外しました（' + '・'.join(term for term in terms if term not in kept) + '）')
            if not kept:
                entry['notes'].append(f'{name}に付箋の言葉が一つもありません。{KEY_TERMS_FILE.name} に選んでください')
                WITHOUT_TERMS.append((book_id, stage))
            built_volumes.append({
                'stage': stage,
                'displayTitle': base or common_title,
                'keyPoint': key_point,
                'body': body_text,
                'example': '',
                'supplement': '',
                'echoResponse': unquote(joined(volume.get('echoResponse', []), '\n'), book_id),
                'clozePhrases': kept,
            })
        # questions
        built_questions = []
        for number in range(1, 6):
            question = questions.get(number)
            if not question:
                entry['issues'].append(f'【Q{number}】がありません')
                continue
            for label, key in QUESTION_LABELS.items():
                if not joined(question.get(key, [])):
                    entry['issues'].append(f'【Q{number}】の「{label}」が空です')
            qid = joined(question.get('id', []), '')
            expected_id = f'{book_id}-Q0{number}'
            if qid and qid != expected_id and not re.fullmatch(rf'{re.escape(book_id)}-Q{number}', qid):
                entry['issues'].append(f'【Q{number}】の質問IDが「{qid}」です（期待：{expected_id}）')
            stage_label = joined(question.get('stageLabel', []), '')
            if stage_label and stage_label != EXPECTED_STAGE[number]:
                entry['issues'].append(f'【Q{number}】の解放される難易度が「{stage_label}」です（サイトの仕組みでは{EXPECTED_STAGE[number]}）')
            kind_text = joined(question.get('kind', []), '')
            kind = KINDS.get(kind_text)
            custom_label = None
            if kind_text and not kind:
                kind = KIND_FALLBACK.get(kind_text)
                if kind:
                    custom_label = kind_text
                    entry['notes'].append(f'問いの種類「{kind_text}」（サイトの3種類以外。表示はそのまま、自己評価は「{KIND_LABELS[kind]}」の4段階）')
                else:
                    entry['issues'].append(f'【Q{number}】の問いの種類「{kind_text}」はサイトの3種類（知識の想起・学びを使った判断・個人の振り返り）にありません')
            if qid and qid != expected_id and re.fullmatch(rf'{re.escape(book_id)}-Q{number}', qid):
                entry['notes'].append('質問IDが「-Q1」の形（ほかは「-Q01」）')
            kind = kind or 'judgment'
            built_questions.append({
                'id': expected_id,
                'number': number,
                'evaluationKind': kind,
                'kindLabel': custom_label or KIND_LABELS[kind],
                'prompt': joined(question.get('prompt', []), '\n'),
                'confirmation': joined(question.get('confirmation', []), '\n'),
                'answerExample': joined(question.get('answerExample', []), '\n'),
                'selfEvaluation': joined(question.get('selfEvaluation', []), '\n'),
                'ratingLabels': RATINGS[kind],
                'echoResponse': unquote(joined(question.get('echoResponse', []), '\n'), book_id),
                'source': f'共通の質問一覧 Q{number}',
            })
        extra = sorted(set(questions) - set(range(1, 6)))
        if extra:
            entry['issues'].append('Q1〜Q5以外の質問があります：' + '、'.join(f'Q{n}' for n in extra))
        # sheet cross-checks
        genre_text = sheet.get('資産ジャンル', '')
        genre = GENRES.get(genre_text)
        if sheet and not genre:
            entry['issues'].append(f'管理表の資産ジャンル「{genre_text}」が4つの資産のどれでもありません')
        if sheet and sheet.get('共通タイトル') and sheet['共通タイトル'] != common_title:
            entry['issues'].append(f'管理表の共通タイトルがドキュメント名と違います：「{sheet["共通タイトル"]}」')
        if sheet and sheet.get('動画ID') and sheet['動画ID'] != video_id:
            entry['issues'].append(f'管理表の動画ID「{sheet["動画ID"]}」が書IDの動画（{video_id}）と違います')
        doc_url = sheet.get('Googleドキュメント', '')
        if sheet and doc_url and item['id'] not in doc_url:
            entry['issues'].append('管理表のGoogleドキュメントのリンクが、このドキュメントを指していません')
        if sheet and sheet.get('制作状態') and sheet['制作状態'] != '受入済み':
            entry['issues'].append(f'管理表の制作状態が「{sheet["制作状態"]}」です')
        vimeo_url = sheet.get('Vimeo URL', '')
        if sheet and vimeo_url and f'/{video_id}' not in vimeo_url:
            entry['issues'].append(f'管理表のVimeo URLが動画{video_id}を指していません：{vimeo_url}')
        first = next((v for v in built_volumes if v['stage'] == 1), None)
        book = {
            'id': book_id,
            'title': common_title,
            'genre': genre or 'financial',
            'summary': sheet.get('中心的な学び') or (first['keyPoint'] if first else ''),
            'paragraphs': [p for p in (first['body'].split('\n\n') if first else []) if p],
            'source': f'Googleドライブ「{item["title"]}」',
            'origin': 'chest',
            'discoveredAt': (item.get('modifiedTime') or '2026-12-12T00:00:00.000Z'),
            'echoResponse': first['echoResponse'] if first else '',
            'reflections': [],
            'volumes': built_volumes,
            'questions': built_questions,
            'videoId': video_id,
            'videoTitle': sheet.get('動画タイトル', ''),
            'videoUrl': vimeo_url,
            'publicationStatus': 'published',
            'adminMemo': f'Googleドライブの修正版ドキュメントから取り込み（{entry["folder"]}）',
            'learningType': sheet.get('学びの型', ''),
            'category': sheet.get('sheet', ''),
            'quiz': quiz_stages,
        }
        books.append(book)
    for book_id, first_sheet, second_sheet in sheet_duplicates:
        report.append({'id': book_id, 'issues': [f'管理表で書IDが重複しています（{first_sheet}／{second_sheet}）'], 'docTitle': ''})
    doc_ids = {b['id'] for b in books} | {r['id'] for r in report}
    for book_id, row in sheet_rows.items():
        if book_id not in doc_ids:
            report.append({'id': book_id, 'docTitle': '', 'issues': [f'管理表（{row["sheet"]}）にあるのに、ドキュメントがフォルダにありません']})
    json.dump(books, open(OUT / 'books.json', 'w'), ensure_ascii=False, indent=1)
    json.dump(report, open(OUT / 'report.json', 'w'), ensure_ascii=False, indent=1)
    json.dump(sheet_rows, open(OUT / 'sheet.json', 'w'), ensure_ascii=False, indent=1)
    chosen = [book for book in books if sheet_rows.get(book['id'], {}).get(REFLECT_COLUMN) == REFLECTED]
    if SITE:
        # 初級・中級・上級とQ1〜Q5がそろっていないページは、サイトに書き出さない（書き出すと、その動画を完了できなくなる）
        incomplete = [b['id'] for b in books if len(b['volumes']) != 3 or len(b['questions']) != 5]
        if incomplete:
            print('サイトに書き出さないページ（段階か質問が足りない）：', '、'.join(incomplete))
        chosen, mismatches = reflected_books([b for b in books if b['id'] not in incomplete], sheet_rows, report)
        json.dump(mismatches, open(OUT / 'reflect.json', 'w'), ensure_ascii=False, indent=1)
        json.dump(report, open(OUT / 'report.json', 'w'), ensure_ascii=False, indent=1)
        write_site(chosen)
        write_reflected_exceptions(chosen)
        print(f'サイトに載せたページ {len(chosen)}　管理表の「{REFLECT_COLUMN}」と違う行 {len(mismatches)}')
    with_issues = [r for r in report if r['issues']]
    print('quote-stripped books', len(set(QUOTE_STRIPPED)))
    print('quiz intros', len(QUIZ_INTROS), [text[:60] for text in QUIZ_INTROS][:3])
    print('books with full quiz', sum(1 for b in books if len(b['quiz']) == 3))
    # 「未反映」のページの分は、数だけ（サイトに出ないので、選ばなくてよい。一覧は report.json の notes）
    on_site = {book['id'] for book in chosen}
    missing = [f'{book_id}#{stage}' for book_id, stage in WITHOUT_TERMS if book_id in on_site]
    if missing:
        print(f'付箋の言葉が一つもない段階 {len(missing)}（{KEY_TERMS_FILE.name} に選ぶ）：', '、'.join(missing))
    if len(WITHOUT_TERMS) > len(missing):
        print(f'（サイトに載せないページの、付箋の言葉がない段階 {len(WITHOUT_TERMS) - len(missing)}。載せるときに選ぶ）')
    print(f'books {len(books)}  docs-with-issues {len(with_issues)}  sheet-rows {len(sheet_rows)}')
    for r in with_issues[:40]:
        print(r['id'], '|', ' / '.join(r['issues'])[:300])


main()
