#!/usr/bin/env python3
"""
Kiểm tra dữ liệu trong thư mục data/ trước khi upload.

Cách chạy (từ thư mục gốc của app):
    python3 tools/check_data.py            # kiểm tra ./data
    python3 tools/check_data.py duong/dan  # kiểm tra thư mục khác

Mức độ:
    [LỖI]   app sẽ bỏ qua dòng/file đó hoặc không đọc được -> nên sửa
    [CHÚ Ý] nghi vấn về nội dung -> nên xem lại
    [THÔNG TIN] chỉ để bạn biết
Thoát với mã 1 nếu có [LỖI].
"""
import json
import os
import re
import sys
from collections import defaultdict, Counter

DATA = sys.argv[1] if len(sys.argv) > 1 else 'data'

LEVELS = {'LỖI': 0, 'CHÚ Ý': 1, 'THÔNG TIN': 2}
issues = defaultdict(list)   # (mức, mã, mô tả) -> [vị trí...]


def add(level, code, desc, where):
    issues[(level, code, desc)].append(where)


# ---------------------------------------------------------------- đọc JSON có báo vị trí lỗi
def load_json(path):
    try:
        raw = open(path, encoding='utf-8-sig').read()
    except OSError as e:
        return None, f'không đọc được file: {e}'
    try:
        return json.loads(raw), None
    except json.JSONDecodeError as e:
        hint = ''
        if re.search(r'[［］｛｝“”]', raw):
            hint = ' · có ký tự full-width (［］｛｝“”), hãy đổi sang [ ] { } " " thường'
        elif re.search(r',\s*[\]}]', raw):
            hint = ' · có dấu phẩy thừa trước ] hoặc }'
        return None, f'JSON sai định dạng ở dòng {e.lineno}, cột {e.colno}: {e.msg}{hint}'


# ---------------------------------------------------------------- từ vựng
KANA = re.compile(r'^[\u3040-\u30ffー・\s/、,~～〜]+$')
VOCAB_KEYS = {
    'id', 'lang', 'topic', 'tag', 'term', 'word', 'reading', 'meaning', 'level', 'example', 'example_meaning',
    'exampleVi', 'note',
    'transitive', 'transitive_reading', 'transitive_meaning', 'transitive_example', 'transitive_example_meaning',
    'antonym', 'antonym_reading', 'antonym_meaning', 'antonym_example', 'antonym_example_meaning',
}
NEGATION_END = re.compile(r'(ない|ません|なかった|ず)$')
CAUSATIVE_END = re.compile(r'(させる|せる|らせる|らす)$')


def blank(v):
    return v is None or (isinstance(v, str) and not v.strip())


def check_vocab_file(fname, rows):
    seen_full = {}
    ids = Counter()
    antonym_use = defaultdict(list)
    for i, r in enumerate(rows, 1):
        w = f'{fname} dòng #{i}'
        if not isinstance(r, dict):
            add('LỖI', 'v-row', 'dòng không phải object {...}', w)
            continue
        term = r.get('term') if not blank(r.get('term')) else r.get('word')
        tag = f"{w} ({term or r.get('id')})"

        if blank(term):
            add('LỖI', 'v-term', 'thiếu "term" (app sẽ bỏ qua dòng này)', w)
            continue
        if blank(r.get('meaning')):
            add('LỖI', 'v-meaning', 'thiếu "meaning" (app sẽ bỏ qua dòng này)', tag)
        lang = str(r.get('lang') or 'ja').lower()
        if lang not in ('ja', 'en'):
            add('CHÚ Ý', 'v-lang', '"lang" không phải ja/en (app coi là ja)', tag)
        if blank(r.get('topic')):
            add('CHÚ Ý', 'v-topic', 'thiếu "topic" (app xếp vào "Chung")', tag)
        if lang == 'ja':
            rd = r.get('reading')
            if blank(rd):
                add('CHÚ Ý', 'v-reading', 'từ tiếng Nhật thiếu "reading"', tag)
            elif not KANA.match(str(rd)):
                add('CHÚ Ý', 'v-kana', '"reading" có ký tự không phải kana', f'{tag}: {rd}')
        if r.get('id') is not None:
            ids[r['id']] += 1
        for k in r:
            if k not in VOCAB_KEYS:
                add('CHÚ Ý', 'v-key', 'trường lạ (có gõ nhầm tên không?)', f'{tag}: "{k}"')

        full = (lang, str(r.get('topic') or '').strip(), str(term).strip(), str(r.get('reading') or '').strip())
        if full in seen_full:
            add('CHÚ Ý', 'v-dup', 'trùng cùng topic+term+reading (app chỉ giữ dòng đầu)',
                f'{fname} #{seen_full[full]} và #{i}: {term}')
        else:
            seen_full[full] = i

        # --- tự/tha động
        t3 = [k for k in ('transitive', 'transitive_reading', 'transitive_meaning') if k in r]
        if t3:
            if len(t3) < 3:
                add('LỖI', 't-three', 'thiếu trường: cần đủ transitive, transitive_reading, transitive_meaning', tag)
            if any(blank(r.get(k)) for k in t3):
                add('CHÚ Ý', 't-null', 'transitive* rỗng/null: nếu không có cặp thì bỏ hẳn trường', tag)
            tr = r.get('transitive')
            if not blank(tr):
                if tr == term:
                    add('LỖI', 't-same', 'tha động trùng với term', tag)
                if CAUSATIVE_END.search(str(tr)):
                    add('CHÚ Ý', 't-causative',
                        'tha động đuôi せる/らせる/らす: có thể là dạng sai khiến, hãy kiểm tra từ điển', f'{tag} → {tr}')
        else:
            if any(not blank(r.get(k)) for k in ('transitive_example', 'transitive_example_meaning')):
                add('CHÚ Ý', 't-orphan', 'có transitive_example nhưng không có transitive', tag)

        # --- trái nghĩa
        a_keys = [k for k in ('antonym', 'antonym_reading', 'antonym_meaning') if k in r]
        if a_keys:
            if blank(r.get('antonym')):
                if any(not blank(r.get(k)) for k in a_keys):
                    add('LỖI', 'a-partial', 'antonym rỗng nhưng antonym_reading/meaning còn dữ liệu', tag)
            else:
                if blank(r.get('antonym_reading')) or blank(r.get('antonym_meaning')):
                    add('LỖI', 'a-missing', 'có antonym nhưng thiếu antonym_reading hoặc antonym_meaning', tag)
                if r['antonym'] == term:
                    add('LỖI', 'a-same', 'từ trái nghĩa trùng với term', tag)
                if NEGATION_END.search(str(r['antonym'])):
                    add('CHÚ Ý', 'a-negation',
                        'từ trái nghĩa là dạng phủ định (không phải trái nghĩa thật; nếu không có thì để null)',
                        f'{tag} → {r["antonym"]}')
                antonym_use[r['antonym']].append(str(term))

    for k, n in ids.items():
        if n > 1:
            add('CHÚ Ý', 'v-id', 'id trùng trong cùng file', f'{fname}: id {k} ({n} lần)')
    for ant, terms in antonym_use.items():
        if len(terms) >= 4:
            add('THÔNG TIN', 'a-shared', 'một từ trái nghĩa được dùng cho ≥4 từ khác nhau (xem có hợp lý không)',
                f'{fname}: {ant} ← {", ".join(terms[:6])}{"…" if len(terms) > 6 else ""}')


def check_vocab():
    base = os.path.join(DATA, 'vocab')
    idx_path = os.path.join(base, 'index.json')
    if not os.path.isdir(base):
        print(f'(bỏ qua) không có thư mục {base}')
        return
    idx, err = load_json(idx_path)
    if err:
        add('LỖI', 'idx', 'data/vocab/index.json', f'{err}')
        return
    entries = idx if isinstance(idx, list) else idx.get('files', [])
    listed = set()
    total = 0
    for e in entries:
        f = e if isinstance(e, str) else (e or {}).get('file')
        if not f:
            add('LỖI', 'idx', 'dòng trong index.json không có "file"', 'data/vocab/index.json')
            continue
        listed.add(f)
        if isinstance(e, dict) and e.get('enabled') is False:
            continue
        p = os.path.join(base, f)
        if not os.path.exists(p):
            add('LỖI', 'idx', 'file có trong index.json nhưng không tồn tại', f)
            continue
        data, err = load_json(p)
        if err:
            add('LỖI', 'json', 'JSON không hợp lệ (app không đọc được file này)', f'{f}: {err}')
            continue
        rows = data if isinstance(data, list) else data.get('items') if isinstance(data, dict) else None
        if not isinstance(rows, list):
            add('LỖI', 'json', 'file phải là một mảng [ ... ] các dòng từ vựng', f)
            continue
        total += len(rows)
        check_vocab_file(f, rows)
    on_disk = []
    for root, _, fs in os.walk(base):
        for fn in fs:
            on_disk.append(os.path.relpath(os.path.join(root, fn), base).replace(os.sep, '/'))
    for f in sorted(on_disk):
        if f.endswith('.json') and f != 'index.json' and f not in listed:
            add('CHÚ Ý', 'idx', 'file có trong thư mục nhưng chưa khai báo trong index.json (app sẽ không nạp)', f)
        elif not f.endswith('.json') and f != 'index.json':
            add('CHÚ Ý', 'ext', 'file không có đuôi .json (app không nạp)', f)
    print(f'Từ vựng: {len(listed)} file, {total} dòng')


# ---------------------------------------------------------------- ngữ pháp
def check_bunpo():
    base = os.path.join(DATA, 'bunpo')
    if not os.path.isdir(base):
        print(f'(bỏ qua) không có thư mục {base}')
        return
    idx, err = load_json(os.path.join(base, 'index.json'))
    if err:
        add('LỖI', 'b-idx', 'data/bunpo/index.json', err)
        return
    cats = idx if isinstance(idx, list) else idx.get('categories', [])
    listed = set()
    patterns = defaultdict(list)
    total = 0
    cat_ids = Counter()
    for e in cats:
        f = (e or {}).get('file')
        if not f:
            add('LỖI', 'b-idx', 'nhóm trong index.json thiếu "file"', str(e)[:60])
            continue
        listed.add(f)
        cat_ids[e.get('category_id')] += 1
        p = os.path.join(base, f)
        if not os.path.exists(p):
            add('LỖI', 'b-idx', 'file có trong index.json nhưng không tồn tại', f)
            continue
        data, err = load_json(p)
        if err:
            add('LỖI', 'b-json', 'JSON không hợp lệ (app không đọc được file này)', f'{f}: {err}')
            continue
        cat = data[0] if isinstance(data, list) and data else data
        if not isinstance(cat, dict) or not isinstance(cat.get('items'), list):
            add('LỖI', 'b-struct', 'file nhóm cần là object có "items": [...]', f)
            continue
        if isinstance(data, list):
            add('THÔNG TIN', 'b-array', 'file đang bọc trong mảng [ { ... } ] (vẫn đọc được, nhưng nên là một object)', f)
        if cat.get('category_id') != e.get('category_id'):
            add('CHÚ Ý', 'b-id', 'category_id trong file khác với index.json', f)
        if e.get('count') is not None and e['count'] != len(cat['items']):
            add('CHÚ Ý', 'b-count', f'index.json ghi count={e["count"]} nhưng file có {len(cat["items"])} mẫu', f)
        ids = Counter()
        for i, it in enumerate(cat['items'], 1):
            w = f'{f} mẫu #{i} ({it.get("pattern") if isinstance(it, dict) else "?"})'
            if not isinstance(it, dict):
                add('LỖI', 'b-row', 'mẫu không phải object', w)
                continue
            total += 1
            if blank(it.get('pattern')):
                add('LỖI', 'b-pattern', 'thiếu "pattern" (app bỏ qua mẫu này)', w)
                continue
            if blank(it.get('meaning')):
                add('LỖI', 'b-meaning', 'thiếu "meaning" (app bỏ qua mẫu này)', w)
            if blank(it.get('reading')):
                add('CHÚ Ý', 'b-reading', 'thiếu "reading"', w)
            if it.get('level') not in ('N1', 'N2', 'N3', 'N4', 'N5'):
                add('CHÚ Ý', 'b-level', '"level" nên là N1…N5', f'{w}: {it.get("level")!r}')
            ids[it.get('id')] += 1
            patterns[it['pattern']].append(f)
            exs = it.get('examples')
            if not isinstance(exs, list) or not exs:
                add('CHÚ Ý', 'b-ex', 'mẫu chưa có câu ví dụ (không dùng được trong bài điền chỗ trống)', w)
                continue
            for j, ex in enumerate(exs, 1):
                if not isinstance(ex, dict) or blank(ex.get('jp')):
                    add('LỖI', 'b-exjp', 'ví dụ thiếu "jp"', f'{w} ví dụ #{j}')
                    continue
                if blank(ex.get('vi')):
                    add('CHÚ Ý', 'b-exvi', 'ví dụ thiếu "vi"', f'{w} ví dụ #{j}')
                bl = ex.get('blank')
                if bl:
                    segs = bl if isinstance(bl, list) else [bl]
                    pos = 0
                    for s in segs:
                        k = ex['jp'].find(s, pos)
                        if k == -1:
                            add('CHÚ Ý', 'b-blank', '"blank" không nằm (đúng thứ tự) trong câu "jp"', f'{w} ví dụ #{j}: {s}')
                            break
                        pos = k + len(s)
        for k, n in ids.items():
            if n > 1:
                add('CHÚ Ý', 'b-dupid', 'id trùng trong cùng nhóm', f'{f}: id {k}')
    for k, n in cat_ids.items():
        if n > 1:
            add('LỖI', 'b-catid', 'category_id trùng trong index.json', str(k))
    for p, files in patterns.items():
        if len(files) > 1:
            add('THÔNG TIN', 'b-dup', 'cùng một pattern xuất hiện nhiều lần (tiến độ sẽ tính riêng cho từng lần)',
                f'{p}: {", ".join(files)}')
    for f in sorted(os.listdir(base)):
        if f.endswith('.json') and f != 'index.json' and f not in listed:
            add('CHÚ Ý', 'b-idx', 'file có trong thư mục nhưng chưa khai báo trong index.json', f)
    print(f'Ngữ pháp: {len(listed)} nhóm, {total} mẫu')



# ---------------------------------------------------------------- tiếng Anh
ROAD_TYPES = {'lesson', 'review', 'practice', 'mixed', 'weak', 'exam', 'reflect'}
BLOCK_TYPES = {'heading', 'text', 'tip', 'caution', 'list', 'table'}


def irv_pattern(base, past, pp):
    f = lambda s: s.split('/')[0].strip()
    b, p, q = base, f(past), f(pp)
    if b == p == q:
        return 'AAA'
    if b == p:
        return 'AAB'
    if b == q:
        return 'ABA'
    if p == q:
        return 'ABB'
    return 'ABC'


def check_irregular(entry, base):
    f = entry.get('file')
    data, err = load_json(os.path.join(base, f))
    if err:
        add('LỖI', 'e-json', 'JSON không hợp lệ (app không đọc được file này)', f'{f}: {err}')
        return
    rows = data if isinstance(data, list) else data.get('items') if isinstance(data, dict) else None
    if not isinstance(rows, list):
        add('LỖI', 'e-irv', 'file động từ bất quy tắc phải là một mảng [ ... ]', f)
        return
    seen = {}
    for i, r in enumerate(rows, 1):
        if not isinstance(r, dict):
            add('LỖI', 'e-irv', 'dòng không phải object {...}', f'{f} #{i}')
            continue
        w = f'{f} #{i} ({r.get("base")})'
        for k in ('base', 'past', 'pp', 'meaning'):
            if blank(r.get(k)):
                add('LỖI' if k != 'meaning' else 'CHÚ Ý', 'e-irv-' + k, f'thiếu "{k}"' + (' (app bỏ qua dòng này)' if k != 'meaning' else ''), w)
        if blank(r.get('base')):
            continue
        b = r['base']
        if b in seen:
            add('CHÚ Ý', 'e-irv-dup', 'động từ trùng "base" (khóa tiến độ sẽ có hậu tố)', f'{f}: {b} (#{seen[b]} và #{i})')
        seen[b] = i
        if not blank(r.get('past')) and not blank(r.get('pp')):
            pat = irv_pattern(b, r['past'], r['pp'])
            if r.get('pattern') and r['pattern'] != pat:
                add('CHÚ Ý', 'e-irv-pat', '"pattern" khác với kết quả tính từ V1/V2/V3', f'{w}: ghi {r["pattern"]}, tính ra {pat}')
        if r.get('pattern') and r['pattern'] not in ('AAA', 'AAB', 'ABB', 'ABA', 'ABC'):
            add('CHÚ Ý', 'e-irv-pat2', '"pattern" nên là AAA, AAB, ABB, ABA hoặc ABC', w)
    add('THÔNG TIN', 'e-irv-count', 'số động từ bất quy tắc trong file (mục tiêu của bạn: 360)', f'{f}: {len(rows)} động từ')
    print(f'Động từ bất quy tắc: {len(rows)} động từ')


def check_exercise(ex, where):
    if not isinstance(ex, dict):
        add('LỖI', 'e-ex', 'bài tập không phải object', where)
        return
    typ = ex.get('type', 'fill')
    q = ex.get('q')
    if blank(q):
        add('LỖI', 'e-ex', 'bài tập thiếu "q"', where)
        return
    ans = ex.get('answers')
    if typ == 'fill':
        n = str(q).count('___')
        if n == 0:
            add('LỖI', 'e-ex-blank', 'bài điền chỗ trống không có "___" trong "q"', f'{where}: {q[:40]}')
        if not isinstance(ans, list) or len(ans) != n:
            add('LỖI', 'e-ex-count', 'số chỗ trống "___" khác số nhóm đáp án trong "answers"', f'{where}: {q[:40]} ({n} chỗ trống, {len(ans) if isinstance(ans, list) else 0} đáp án)')
        elif any(not isinstance(a, list) or not a or any(not isinstance(x, str) for x in a) for a in ans):
            add('LỖI', 'e-ex-ans', 'mỗi chỗ trống cần một danh sách đáp án chấp nhận, ví dụ [["goes"]]', f'{where}: {q[:40]}')
    elif typ == 'transform':
        if not isinstance(ans, list) or not ans or any(not isinstance(x, str) or not x.strip() for x in ans):
            add('LỖI', 'e-ex-ans', 'bài viết lại câu cần "answers" là danh sách chuỗi', f'{where}: {q[:40]}')
    else:
        add('LỖI', 'e-ex-type', '"type" của bài tập phải là fill hoặc transform', f'{where}: {typ}')


def check_roadmap(entry, base):
    f = entry.get('file')
    data, err = load_json(os.path.join(base, f))
    if err:
        add('LỖI', 'e-json', 'JSON không hợp lệ (app không đọc được file này)', f'{f}: {err}')
        return
    if not isinstance(data, dict) or not isinstance(data.get('days'), list):
        add('LỖI', 'e-road', 'file lộ trình phải là object có "days": [...]', f)
        return
    days = data['days']
    nums = [d.get('day') for d in days if isinstance(d, dict)]
    for n in range(1, 31):
        if n not in nums:
            add('CHÚ Ý', 'e-road-missing', 'thiếu ngày trong lộ trình (cần đủ 1-30)', f'{f}: ngày {n}')
    for n, c in Counter(nums).items():
        if c > 1:
            add('LỖI', 'e-road-dup', 'ngày bị lặp', f'{f}: ngày {n}')
    lesson_days = {d['day'] for d in days if isinstance(d, dict) and d.get('type') == 'lesson'}
    total_ex = 0
    for d in days:
        if not isinstance(d, dict):
            add('LỖI', 'e-road', 'một ngày không phải object', f)
            continue
        w = f'{f} ngày {d.get("day")}'
        if d.get('type') not in ROAD_TYPES:
            add('LỖI', 'e-road-type', '"type" không hợp lệ (lesson, review, practice, mixed, weak, exam, reflect)', f'{w}: {d.get("type")}')
        if blank(d.get('title')):
            add('CHÚ Ý', 'e-road-title', 'ngày thiếu "title"', w)
        if d.get('type') == 'lesson':
            for bi, b in enumerate(d.get('blocks') or [], 1):
                if not isinstance(b, dict) or b.get('type') not in BLOCK_TYPES:
                    add('LỖI', 'e-block', 'khối nội dung có "type" không hợp lệ (heading, text, tip, caution, list, table)', f'{w} khối #{bi}')
                    continue
                if b['type'] == 'table':
                    hdr = b.get('headers') or []
                    for ri, row in enumerate(b.get('rows') or [], 1):
                        if len(row) != len(hdr):
                            add('CHÚ Ý', 'e-table', 'bảng có hàng với số cột khác tiêu đề', f'{w} khối #{bi} hàng {ri}')
            exs = d.get('exercises') or []
            total_ex += len(exs)
            if not exs:
                add('CHÚ Ý', 'e-noex', 'ngày bài học chưa có bài tập', w)
            for ei, ex in enumerate(exs, 1):
                check_exercise(ex, f'{w} bài {ei}')
        else:
            for tp in d.get('topics') or []:
                if tp not in lesson_days:
                    add('LỖI', 'e-topic', '"topics" tham chiếu tới ngày không phải bài học', f'{w}: {tp}')
            if d.get('type') == 'exam' and not isinstance(d.get('timed_minutes'), (int, float)):
                add('CHÚ Ý', 'e-exam', 'ngày kiểm tra nên có "timed_minutes" (số phút)', w)
    add('THÔNG TIN', 'e-pool', 'ngân hàng bài tập của các ngày bài học (dùng cho đề ôn tổng hợp)', f'{total_ex} câu')
    print(f'Lộ trình: {len(days)} ngày, {total_ex} câu bài tập')


def check_english():
    base = os.path.join(DATA, 'english')
    if not os.path.isdir(base):
        print(f'(bỏ qua) không có thư mục {base}')
        return
    idx, err = load_json(os.path.join(base, 'index.json'))
    if err:
        add('LỖI', 'e-idx', 'data/english/index.json', err)
        return
    listed = set()
    for key, fn in (('irregular_verbs', check_irregular), ('roadmap', check_roadmap)):
        e = (idx or {}).get(key)
        if not e:
            add('THÔNG TIN', 'e-idx', f'index.json chưa khai báo mục "{key}"', 'data/english/index.json')
            continue
        f = e.get('file')
        if not f or not os.path.exists(os.path.join(base, f)):
            add('LỖI', 'e-idx', f'file của mục "{key}" không tồn tại', str(f))
            continue
        listed.add(f)
        fn(e, base)
    for f in sorted(os.listdir(base)):
        if f.endswith('.json') and f != 'index.json' and f not in listed:
            add('CHÚ Ý', 'e-idx', 'file có trong thư mục nhưng chưa khai báo trong index.json', f)

# ---------------------------------------------------------------- báo cáo
def main():
    if not os.path.isdir(DATA):
        print(f'Không thấy thư mục "{DATA}". Hãy chạy lệnh ở thư mục gốc của app.')
        sys.exit(2)
    print(f'Đang kiểm tra: {os.path.abspath(DATA)}\n')
    check_vocab()
    check_bunpo()
    check_english()
    print()
    counts = Counter()
    for (level, code, desc), wheres in sorted(issues.items(), key=lambda kv: (LEVELS[kv[0][0]], kv[0][1])):
        counts[level] += len(wheres)
        print(f'[{level}] {desc}  ({len(wheres)})')
        for w in wheres[:6]:
            print(f'    - {w}')
        if len(wheres) > 6:
            print(f'    … và {len(wheres) - 6} chỗ nữa')
        print()
    if not issues:
        print('✅ Không phát hiện vấn đề nào.')
    else:
        print(f'Tổng: {counts["LỖI"]} lỗi · {counts["CHÚ Ý"]} chú ý · {counts["THÔNG TIN"]} thông tin')
    sys.exit(1 if counts['LỖI'] else 0)


if __name__ == '__main__':
    main()
