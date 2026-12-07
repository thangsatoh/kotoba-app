// =====================================================================
// TIẾNG ANH: ĐỘNG TỪ BẤT QUY TẮC
// Dữ liệu: data/english/irregular-verbs.json (khai báo trong data/english/index.json)
// Tiến độ lưu với khóa "irv_<base>", dùng chung engine SRS với các phần khác.
// =====================================================================
const ENGLISH_CACHE_KEY = 'kotoba_english_cache_v1';
const IRV_PAGE = 60;
const IRV_PATTERNS = {
    AAA: { label: 'A-A-A', hint: 'V1 = V2 = V3 (cut – cut – cut)' },
    AAB: { label: 'A-A-B', hint: 'V1 = V2 (beat – beat – beaten)' },
    ABB: { label: 'A-B-B', hint: 'V2 = V3 (buy – bought – bought)' },
    ABA: { label: 'A-B-A', hint: 'V1 = V3 (come – came – come)' },
    ABC: { label: 'A-B-C', hint: 'Ba dạng khác nhau (go – went – gone)' }
};

const englishData = { index: null, irregular: null, roadmap: null, msg: '' };
let irvList = [];
const irvByKey = new Map();
const irvUi = {
    view: 'list',          // 'list' | 'study' | 'quiz'
    pattern: 'ALL',
    status: 'all',
    search: '',
    hide: { past: false, pp: false },
    reveal: new Set(),
    open: new Set(),
    limit: IRV_PAGE,
    queue: [],
    flipped: false,
    studyAll: false
};
const irvQuiz = { mode: 'TYPE', streak: 0, correctCount: 0, total: 0, q: null, empty: '' };

// ---------------------------------------------------------------- nạp dữ liệu tiếng Anh (dùng chung với lộ trình)
function loadEnglishCache() {
    try {
        const c = JSON.parse(lsGet(ENGLISH_CACHE_KEY) || 'null');
        if (c) {
            englishData.irregular = c.irregular || null;
            englishData.roadmap = c.roadmap || null;
        }
    } catch (e) { /* bỏ qua */ }
}

function saveEnglishCache() {
    lsSet(ENGLISH_CACHE_KEY, JSON.stringify({ irregular: englishData.irregular, roadmap: englishData.roadmap }));
}

async function fetchEnglishData(manual = false) {
    const names = [];
    try {
        const r = await fetch(`./data/english/index.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const idx = await r.json();
        englishData.index = idx;
        const load = async (entry, label) => {
            if (!entry || !entry.file) return undefined;
            try {
                const fr = await fetch(`./data/english/${entry.file}?t=${Date.now()}`, { cache: 'no-store' });
                if (!fr.ok) throw new Error(`HTTP ${fr.status}`);
                return await fr.json();
            } catch (e) {
                names.push(`${entry.file} (${e instanceof SyntaxError ? 'JSON sai định dạng' : String(e.message || e)})`);
                return undefined;
            }
        };
        const [irv, road] = await Promise.all([load(idx.irregular_verbs), load(idx.roadmap)]);
        if (irv !== undefined) englishData.irregular = irv;
        if (road !== undefined) englishData.roadmap = road;
        saveEnglishCache();
        englishData.msg = names.length
            ? `❌ Không đọc được: ${names.join(', ')}`
            : '✅ Đã đồng bộ dữ liệu tiếng Anh từ data/english/.';
        if (manual) showToast(names.length ? 'Một số file tiếng Anh bị lỗi' : 'Đã cập nhật dữ liệu tiếng Anh', names.length ? '⚠️' : '📙');
    } catch (e) {
        englishData.msg = (englishData.irregular || englishData.roadmap)
            ? 'ℹ️ Đang dùng dữ liệu tiếng Anh lưu trên máy.' + dataAccessHint()
            : 'ℹ️ Chưa tìm thấy data/english/index.json trên server.' + dataAccessHint();
        if (manual) showToast('Không tải được dữ liệu tiếng Anh', '⚠️');
    }
    buildIrv();
    if (typeof onRoadmapData === 'function') onRoadmapData();
}

async function initEnglish() {
    loadEnglishCache();
    buildIrv();
    if (typeof onRoadmapData === 'function') onRoadmapData();
    await fetchEnglishData(false);
}

// ---------------------------------------------------------------- chuẩn hóa
function irvFirst(s) {
    return String(s).split('/')[0].trim();
}

function irvVariants(s) {
    return String(s).split('/').map(x => x.trim()).filter(Boolean);
}

function irvPatternOf(base, past, pp) {
    const b = base, p = irvFirst(past), q = irvFirst(pp);
    if (b === p && p === q) return 'AAA';
    if (b === p) return 'AAB';
    if (b === q) return 'ABA';
    if (p === q) return 'ABB';
    return 'ABC';
}

// ---------------------------------------------------------------- đọc nhiều dạng dữ liệu
// Dạng chuẩn: {base, past, pp, meaning}. Dạng từ vựng: {term, reading: "V2 – V3", meaning}.
function irvParseForms(reading) {
    const parts = String(reading || '').trim().split(/\s*[–—]\s*|\s+-\s+/);
    if (parts.length !== 2) return null;
    const clean = p => p.trim().split(/\s*\/\s*/).filter(Boolean).join('/');
    const past = clean(parts[0]), pp = clean(parts[1]);
    return past && pp ? { past, pp } : null;
}

function irvRowFields(r) {
    const pick = (...ks) => {
        for (const k of ks) {
            if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '') return String(r[k]).trim();
        }
        return '';
    };
    const base = pick('base', 'term', 'v1', 'infinitive');
    let past = pick('past', 'v2');
    let pp = pick('pp', 'v3', 'past_participle');
    if ((!past || !pp) && r.reading) {
        const f = irvParseForms(r.reading);
        if (f) { past = past || f.past; pp = pp || f.pp; }
    }
    return { base, past, pp };
}

function irvPlainRow(r) {
    const f = irvRowFields(r);
    return {
        base: f.base, past: f.past, pp: f.pp,
        meaning: String(r.meaning || '').trim(),
        example: String(r.example || '').trim(),
        example_meaning: String(r.example_meaning || '').trim(),
        note: String(r.note || '').trim()
    };
}

function irvLooksLikeIrregular(rows) {
    if (!Array.isArray(rows) || rows.length < 3) return false;
    const objs = rows.filter(r => r && typeof r === 'object');
    if (!objs.length) return false;
    const ok = objs.filter(r => { const f = irvRowFields(r); return f.base && f.past && f.pp; }).length;
    return ok / objs.length >= 0.8;
}

function detectEnglishPayload(parsed) {
    if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.days) && parsed.days.length) return 'roadmap';
    const rows = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.items) ? parsed.items : null);
    if (rows && irvLooksLikeIrregular(rows)) return 'irregular';
    return null;
}

function mergeIrregularRows(existing, incoming) {
    const map = new Map(existing.map(r => [r.base, r]));
    incoming.forEach(r => {
        const old = map.get(r.base);
        const clean = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '' && v !== undefined));
        map.set(r.base, old ? Object.assign({}, old, clean) : r);
    });
    return [...map.values()].sort((a, b) => a.base.localeCompare(b.base)).map((r, i) => Object.assign(r, { id: i + 1 }));
}

function applyEnglishPayload(parsed, label) {
    const kind = detectEnglishPayload(parsed);
    if (kind === 'roadmap') {
        englishData.roadmap = parsed;
        saveEnglishCache();
        if (typeof onRoadmapData === 'function') onRoadmapData();
        showToast(`Đã nạp lộ trình ${parsed.days.length} ngày từ ${label}`, '📆');
        return 'roadmap';
    }
    if (kind === 'irregular') {
        const rows = (Array.isArray(parsed) ? parsed : parsed.items)
            .filter(r => r && typeof r === 'object').map(irvPlainRow).filter(r => r.base && r.past && r.pp);
        let result = rows;
        if (irvList.length > 0) {
            if (confirm(`Nhập ${rows.length} động từ từ file ${label}.\n\nOK = GỘP vào danh sách hiện có (động từ trùng được cập nhật)\nHủy = chọn cách khác`)) {
                result = mergeIrregularRows(irvList.map(irvPlainRow), rows);
            } else if (!confirm('THAY THẾ toàn bộ danh sách động từ hiện có bằng file này?')) {
                return 'cancel';
            }
        }
        englishData.irregular = result;
        saveEnglishCache();
        buildIrv();
        showToast(`Đã nạp ${result.length} động từ bất quy tắc từ ${label}`, '📙');
        return 'irregular';
    }
    return null;
}

// Dùng cho nút "Nhập file" ngay trong tab Bất quy tắc / Lộ trình
function importEnglishFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const parsed = JSON.parse(String(e.target.result).replace(/^\uFEFF/, ''));
            if (applyEnglishPayload(parsed, file.name) === null) {
                showToast('File chưa đúng dạng: cần lộ trình (có "days") hoặc danh sách động từ (base/past/pp, hoặc term + reading "V2 – V3")', '❌');
            }
        } catch (err) {
            showToast(err instanceof SyntaxError
                ? 'File JSON sai định dạng (dấu phẩy thừa? ngoặc full-width?). Chạy tools/check_data.py để biết dòng lỗi'
                : 'Không đọc được file', '❌');
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

// Dùng cho nút nhập từ vựng ở tab Cài đặt: nhận ra file tiếng Anh và chuyển đúng chỗ
function routeEnglishImport(parsed, label) {
    const kind = detectEnglishPayload(parsed);
    if (!kind) return false;
    if (kind === 'irregular') {
        const rows = Array.isArray(parsed) ? parsed : parsed.items;
        const vocabLike = rows.some(r => r && r.term !== undefined && r.base === undefined);
        if (vocabLike && !confirm('File này trông như danh sách động từ bất quy tắc (cột "reading" dạng "V2 – V3").\n\nOK = nạp vào tab Bất quy tắc\nHủy = nạp như từ vựng thông thường')) return false;
    }
    applyEnglishPayload(parsed, label);
    return true;
}

function enImportBox(text) {
    return `<div class="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-3.5 space-y-2 mt-1">
        <p class="text-[11px] text-slate-400 leading-relaxed">${esc(englishData.msg || '')}</p>
        <label class="block w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-xs font-semibold text-amber-400 border border-slate-700 text-center cursor-pointer active:scale-95 transition">
            ⬆ ${esc(text)}
            <input type="file" accept=".json,.txt,application/json,text/plain" onchange="importEnglishFile(event)" class="hidden">
        </label>
    </div>`;
}

function buildIrv() {
    irvList = [];
    irvByKey.clear();
    const raw = englishData.irregular;
    const rows = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
    const seen = new Map();
    rows.forEach((r, i) => {
        if (!r || typeof r !== 'object') return;
        const { base, past, pp } = irvRowFields(r);
        if (!base || !past || !pp) return;
        const n = seen.get(base) || 0;
        seen.set(base, n + 1);
        const key = n === 0 ? `irv_${base}` : `irv_${base}_${r.id || n}`;
        const it = {
            id: r.id !== undefined ? r.id : i + 1,
            base, past, pp,
            meaning: String(r.meaning || '').trim(),
            pattern: IRV_PATTERNS[r.pattern] ? r.pattern : irvPatternOf(base, past, pp),
            example: String(r.example || '').trim(),
            example_meaning: String(r.example_meaning || '').trim(),
            note: String(r.note || '').trim(),
            key
        };
        keyCache.set(it, key);
        irvByKey.set(key, it);
        irvList.push(it);
    });
    irvUi.open = new Set([...irvUi.open].filter(k => irvByKey.has(k)));
    if (state.activeTab === 'irv') renderIrv();
}

// ---------------------------------------------------------------- lọc
function irvMatchesSearch(it) {
    const q = foldText(irvUi.search).trim();
    if (!q) return true;
    if (it._hay === undefined) it._hay = foldText(`${it.base} ${it.past} ${it.pp} ${it.meaning}`);
    return it._hay.includes(q);
}

function irvMatchesStatus(it) {
    switch (irvUi.status) {
        case 'unmastered': return getItemStatus(it) !== 'mastered';
        case 'mastered': return getItemStatus(it) === 'mastered';
        case 'starred': return isStarred(it);
        default: return true;
    }
}

function irvVisible(it) {
    return (irvUi.pattern === 'ALL' || it.pattern === irvUi.pattern) && irvMatchesStatus(it) && irvMatchesSearch(it);
}

function irvIsDue(it) {
    const p = getProgress(it);
    return !!p && p.status !== 'new' && (p.nextReview || 0) <= Date.now() && getItemStatus(it) !== 'mastered';
}

// ---------------------------------------------------------------- thao tác
function setIrvPattern(p) { irvUi.pattern = p; irvUi.limit = IRV_PAGE; renderIrv(); if (irvUi.view === 'quiz') newIrvQuestion(); }
function setIrvStatus(s) { irvUi.status = s; irvUi.limit = IRV_PAGE; renderIrv(); }
function showMoreIrv() { irvUi.limit += IRV_PAGE; renderIrvBody(); }

function onIrvSearch(value) {
    clearTimeout(window.irvSearchTimeout);
    window.irvSearchTimeout = setTimeout(() => {
        irvUi.search = value;
        irvUi.limit = IRV_PAGE;
        renderIrvBody();
    }, 180);
}

function toggleIrvHide(col) {
    irvUi.hide[col] = !irvUi.hide[col];
    irvUi.reveal.clear();
    renderIrv();
}

function revealIrvCell(key, col) {
    irvUi.reveal.add(`${key}|${col}`);
    renderIrvBody();
}

function speakIrvCell(key, col) {
    const it = irvByKey.get(key);
    if (it) speakText(String(it[col]).replace(/\//g, ', '), 'en');
}

function toggleIrvOpen(key) {
    if (irvUi.open.has(key)) irvUi.open.delete(key); else irvUi.open.add(key);
    renderIrvBody();
}

function toggleIrvStar(key) {
    const starred = toggleStarKey(key);
    showToast(starred ? 'Đã gắn sao ⭐' : 'Đã bỏ gắn sao', '⭐');
    renderIrv();
}

function toggleIrvMastered(key) {
    const it = irvByKey.get(key);
    if (!it) return;
    if (getItemStatus(it) === 'mastered') {
        unmarkMasteredKey(key);
        showToast('Đã đưa về Chưa thuộc', '↩️');
    } else {
        markMasteredKey(key);
        showToast('Đã đánh dấu Đã thuộc ✓', '✅');
    }
    if (irvUi.view === 'study') { irvUi.queue = irvUi.queue.filter(x => x !== it); irvUi.flipped = false; }
    renderIrv();
}

function backIrv() {
    irvUi.view = 'list';
    renderIrv();
    window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- giao diện
function enChip(label, active, onclick) {
    return `<button onclick="${onclick}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition active:scale-95 ${active ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'bg-slate-800 text-slate-300 border-slate-700'}">${label}</button>`;
}

const IRV_TONE = { base: 'text-white', past: 'text-sky-300', pp: 'text-amber-300' };

function renderIrvCell(it, col) {
    const masked = (col === 'past' && irvUi.hide.past) || (col === 'pp' && irvUi.hide.pp);
    if (masked && !irvUi.reveal.has(`${it.key}|${col}`)) {
        return `<button onclick="revealIrvCell(${jsArg(it.key)}, '${col}')" class="text-left text-sm font-bold text-slate-600 tracking-widest active:scale-95" title="Bấm để hiện">• • •</button>`;
    }
    return `<button onclick="speakIrvCell(${jsArg(it.key)}, '${col}')" class="text-left text-sm font-bold ${IRV_TONE[col]} break-words active:scale-95" title="Nghe phát âm">${esc(it[col])}</button>`;
}

function renderIrvRow(it) {
    const open = irvUi.open.has(it.key);
    const starred = isStarred(it);
    const mastered = getItemStatus(it) === 'mastered';
    return `
    <div data-ikey="${esc(it.key)}" class="bg-slate-800 border ${open ? 'border-emerald-500/40' : 'border-slate-700/80'} rounded-xl px-3 py-2">
        <div class="grid items-start gap-2" style="grid-template-columns: 1fr 1fr 1fr auto">
            ${renderIrvCell(it, 'base')}${renderIrvCell(it, 'past')}${renderIrvCell(it, 'pp')}
            <div class="flex items-center gap-1">
                <button onclick="toggleIrvStar(${jsArg(it.key)})" class="w-7 h-7 rounded-lg ${starred ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} text-xs flex items-center justify-center active:scale-90" title="Gắn sao">${starred ? '⭐' : '☆'}</button>
                <button onclick="toggleIrvMastered(${jsArg(it.key)})" class="w-7 h-7 rounded-lg ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-400'} text-xs font-bold flex items-center justify-center active:scale-90" title="Đã thuộc">✓</button>
            </div>
        </div>
        <p onclick="toggleIrvOpen(${jsArg(it.key)})" class="text-xs text-emerald-300 mt-1 cursor-pointer leading-snug">${esc(it.meaning)}${irvIsDue(it) ? ' <span class="text-amber-400 font-bold">⏰</span>' : ''}</p>
        ${open ? `
        <div class="mt-2 space-y-1.5">
            <p class="text-[10px] text-slate-500">${esc(IRV_PATTERNS[it.pattern].label)} · ${esc(IRV_PATTERNS[it.pattern].hint)}</p>
            ${it.note ? `<p class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">💡 ${esc(it.note)}</p>` : ''}
            ${it.example ? `<div class="flex items-start gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <div class="flex-1 min-w-0"><p class="text-sm text-slate-100 leading-snug">${esc(it.example)}</p>${it.example_meaning ? `<p class="text-[11px] text-slate-400">${esc(it.example_meaning)}</p>` : ''}</div>
                <button onclick="speakText(${jsArg(it.example)}, 'en')" class="shrink-0 w-7 h-7 rounded-full bg-slate-800 border border-slate-700 text-xs flex items-center justify-center active:scale-90">🔊</button></div>` : '<p class="text-[11px] text-slate-500">Chưa có câu ví dụ.</p>'}
        </div>` : ''}
    </div>`;
}

function renderIrvToolbar() {
    const tb = document.getElementById('irv-toolbar');
    const searchWrap = document.getElementById('irv-search-wrap');
    if (!tb) return;
    searchWrap.classList.toggle('hidden', irvUi.view !== 'list');

    if (irvUi.view === 'list') {
        const visible = irvList.filter(irvVisible).length;
        const patChips = [enChip(`Tất cả (${irvList.length})`, irvUi.pattern === 'ALL', "setIrvPattern('ALL')")]
            .concat(Object.keys(IRV_PATTERNS).map(k => enChip(`${IRV_PATTERNS[k].label} (${irvList.filter(x => x.pattern === k).length})`, irvUi.pattern === k, `setIrvPattern('${k}')`)));
        const stDefs = [['all', 'Tất cả'], ['unmastered', 'Chưa thuộc'], ['mastered', 'Đã thuộc'], ['starred', '⭐ Gắn sao']];
        tb.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-bold text-white">📙 Động từ bất quy tắc</h2>
                <span class="text-[11px] text-slate-500">${visible}/${irvList.length} động từ</span>
            </div>
            <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${patChips.join('')}</div>
            ${irvUi.pattern !== 'ALL' ? `<p class="text-[11px] text-slate-500">${esc(IRV_PATTERNS[irvUi.pattern].hint)}</p>` : ''}
            <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${stDefs.map(([k, l]) => enChip(l, irvUi.status === k, `setIrvStatus('${k}')`)).join('')}</div>
            <div class="flex items-center gap-1.5">
                <span class="text-[11px] text-slate-400 shrink-0">Che cột:</span>
                ${enChip('V2', irvUi.hide.past, "toggleIrvHide('past')")}${enChip('V3', irvUi.hide.pp, "toggleIrvHide('pp')")}
            </div>
            <div class="grid grid-cols-2 gap-2">
                <button onclick="startIrvStudy()" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500 text-slate-950 border-emerald-500 transition active:scale-95">🎴 Học thẻ</button>
                <button onclick="startIrvQuiz()" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/50 transition active:scale-95">📝 Trắc nghiệm</button>
            </div>`;
        return;
    }

    const back = `<button onclick="backIrv()" class="shrink-0 w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-90" title="Quay lại">←</button>`;
    const title = `<p class="text-sm font-bold text-white">${irvUi.view === 'quiz' ? '📝 Trắc nghiệm' : '🎴 Học thẻ'} · Động từ bất quy tắc</p>`;
    const patChips = [enChip('Tất cả', irvUi.pattern === 'ALL', "setIrvPattern('ALL')")]
        .concat(Object.keys(IRV_PATTERNS).map(k => enChip(IRV_PATTERNS[k].label, irvUi.pattern === k, `setIrvPattern('${k}')`)));
    let extra = '';
    if (irvUi.view === 'quiz') {
        extra = `<div class="flex gap-1.5">${[['TYPE', '⌨️ Gõ V2, V3'], ['CHOICE', '🔘 Chọn đáp án']].map(([m, l]) => enChip(l, irvQuiz.mode === m, `setIrvQuizMode('${m}')`)).join('')}</div>`;
    }
    tb.innerHTML = `<div class="flex items-center gap-2.5">${back}${title}</div>
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${patChips.join('')}</div>${extra}`;
}

function renderIrvListBody() {
    if (irvList.length === 0) {
        return `<div class="text-center py-8 space-y-2">
            <p class="text-3xl">📙</p>
            <p class="text-sm text-slate-300 font-semibold">Chưa có dữ liệu động từ bất quy tắc</p>
            <p class="text-[11px] text-slate-500 leading-relaxed px-4">Đặt file <b>irregular-verbs.json</b> vào <b>data/english/</b> và khai báo trong <b>index.json</b> (xem <b>data/README.md</b>), hoặc nhập thẳng một file bên dưới.</p>
        </div>${enImportBox('Nhập file động từ bất quy tắc (.json / .txt)')}`;
    }
    const items = irvList.filter(irvVisible);
    if (items.length === 0) return '<p class="text-center text-sm text-slate-400 py-10">Không có động từ nào khớp bộ lọc hiện tại.</p>';
    const header = `
        <div class="grid px-3 gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500" style="grid-template-columns: 1fr 1fr 1fr 4.2rem">
            <span class="text-slate-300">V1</span><span class="text-sky-400">V2</span><span class="text-amber-400">V3</span><span></span>
        </div>`;
    const more = items.length > irvUi.limit
        ? `<button onclick="showMoreIrv()" class="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 active:scale-95">Hiện thêm (${items.length - irvUi.limit} động từ nữa)</button>` : '';
    return header + items.slice(0, irvUi.limit).map(renderIrvRow).join('') + more +
        `<p class="text-[10px] text-slate-500 text-center px-3 leading-relaxed">Bấm vào từng dạng để nghe phát âm, bấm vào dòng nghĩa để xem ví dụ. Dùng "Che cột" để tự kiểm tra.</p>` +
        enImportBox('Nhập thêm file động từ bất quy tắc (.json / .txt)');
}

function renderIrvBody() {
    const body = document.getElementById('irv-body');
    if (!body) return;
    if (irvUi.view === 'quiz') body.innerHTML = renderIrvQuizBody();
    else if (irvUi.view === 'study') body.innerHTML = renderIrvStudyBody();
    else body.innerHTML = renderIrvListBody();
}

function renderIrv() {
    if (state.activeTab !== 'irv') return;
    renderIrvToolbar();
    renderIrvBody();
}

// ---------------------------------------------------------------- học thẻ SRS
function irvScope() {
    return irvList.filter(it => irvUi.pattern === 'ALL' || it.pattern === irvUi.pattern);
}

function buildIrvQueue() {
    const now = Date.now();
    const due = [], fresh = [], rest = [];
    irvScope().forEach(it => {
        const p = getProgress(it);
        if (!p || p.status === 'new') fresh.push(it);
        else if ((p.nextReview || 0) <= now && getItemStatus(it) !== 'mastered') due.push(it);
        else rest.push(it);
    });
    due.sort((a, b) => getProgress(a).nextReview - getProgress(b).nextReview);
    irvUi.queue = irvUi.studyAll ? [...due, ...fresh, ...rest] : [...due, ...fresh];
}

function startIrvStudy(all = false) {
    irvUi.view = 'study';
    irvUi.studyAll = all;
    irvUi.flipped = false;
    buildIrvQueue();
    renderIrv();
    window.scrollTo(0, 0);
}

function irvFlip() {
    if (!irvUi.queue.length) return;
    irvUi.flipped = !irvUi.flipped;
    renderIrvBody();
}

function rateIrvCard(rating) {
    if (!irvUi.queue.length || !irvUi.flipped) return;
    const it = irvUi.queue.shift();
    const res = applyRating(it, rating);
    const day = getDay();
    day.irvReviewed = (day.irvReviewed || 0) + 1;
    saveStats();
    if (rating === 'again') irvUi.queue.splice(Math.min(2, irvUi.queue.length), 0, it);
    else if (rating === 'hard') irvUi.queue.push(it);
    else if (res.status === 'mastered') showToast(`Đã thuộc ✓ Ôn lại sau ${formatInterval(res.nextReview - Date.now())}`, '✅');
    irvUi.flipped = false;
    renderIrvBody();
}

function renderIrvStudyBody() {
    const q = irvUi.queue;
    if (!q.length) {
        let next = Infinity;
        const now = Date.now();
        irvScope().forEach(it => { const p = getProgress(it); if (p && p.status === 'learning' && p.nextReview > now) next = Math.min(next, p.nextReview); });
        return `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-6 text-center space-y-3">
            <p class="text-4xl">🎉</p>
            <p class="text-base font-bold text-white">Hết động từ cần ôn lúc này</p>
            <p class="text-xs text-slate-400 leading-relaxed">${next === Infinity ? 'Bạn đã học xong các động từ trong mục này.' : `Động từ tiếp theo đến hạn ôn sau khoảng ${formatInterval(next - now)}.`}</p>
            <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="startIrvStudy(true)" class="py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95">🔁 Ôn lại tất cả</button>
                <button onclick="backIrv()" class="py-2.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold active:scale-95">← Về danh sách</button>
            </div>
        </div>`;
    }
    const it = q[0];
    const starred = isStarred(it);
    const mastered = getItemStatus(it) === 'mastered';
    const top = `
        <div class="flex items-center justify-between mb-2">
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-slate-700/40 text-slate-300 border-slate-600">${esc(IRV_PATTERNS[it.pattern].label)}</span>
            <div class="flex items-center gap-1.5">
                <button onclick="event.stopPropagation(); toggleIrvStar(${jsArg(it.key)})" class="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 text-base flex items-center justify-center active:scale-90">${starred ? '⭐' : '☆'}</button>
                <button onclick="event.stopPropagation(); toggleIrvMastered(${jsArg(it.key)})" class="h-9 px-3 rounded-full ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-300'} text-xs font-bold active:scale-90">${mastered ? '✓ Đã thuộc' : '✓ Thuộc'}</button>
            </div>
        </div>`;
    if (!irvUi.flipped) {
        return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} động từ</p>
        <div onclick="irvFlip()" class="bg-slate-800 border border-slate-700/80 rounded-3xl p-5 min-h-[300px] flex flex-col cursor-pointer active:scale-[0.99] transition">
            ${top}
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-2">
                <p class="text-4xl font-bold text-white">${esc(it.base)}</p>
                <p class="text-sm text-emerald-300">${esc(it.meaning)}</p>
                <p class="text-[11px] text-slate-500 mt-3">Nhớ V2 và V3 là gì?</p>
            </div>
            <p class="text-[11px] text-slate-500 text-center">Chạm để xem đáp án</p>
        </div>`;
    }
    const now = Date.now();
    const prev = getProgress(it);
    const hint = r => formatInterval(calcSrs(prev, r, now).nextReview - now);
    const btn = (r, label, cls) => `
        <button onclick="rateIrvCard('${r}')" class="flex flex-col items-center py-2.5 rounded-2xl border ${cls} active:scale-95 transition">
            <span class="text-xs font-bold">${label}</span><span class="text-[10px] opacity-80 mt-0.5">${hint(r)}</span>
        </button>`;
    const form = (label, col, tone) => `
        <div class="flex items-center justify-between bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2.5">
            <div><p class="text-[10px] font-bold ${tone}">${label}</p><p class="text-xl font-bold text-white break-words">${esc(it[col])}</p></div>
            <button onclick="event.stopPropagation(); speakIrvCell(${jsArg(it.key)}, '${col}')" class="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center active:scale-90">🔊</button>
        </div>`;
    return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} động từ</p>
        <div onclick="irvFlip()" class="bg-slate-800 border border-emerald-500/30 rounded-3xl p-5 space-y-2.5 cursor-pointer">
            ${top}
            ${form('V1', 'base', 'text-slate-300')}${form('V2 (quá khứ)', 'past', 'text-sky-400')}${form('V3 (phân từ II)', 'pp', 'text-amber-400')}
            <p class="text-sm text-emerald-300 text-center">${esc(it.meaning)}</p>
            ${it.example ? `<p class="text-sm text-slate-200 text-center leading-snug">${esc(it.example)}${it.example_meaning ? `<span class="block text-[11px] text-slate-400">${esc(it.example_meaning)}</span>` : ''}</p>` : ''}
        </div>
        <div class="grid grid-cols-4 gap-2">
            ${btn('again', 'Quên', 'bg-rose-500/15 text-rose-300 border-rose-500/40')}
            ${btn('hard', 'Khó', 'bg-amber-500/15 text-amber-300 border-amber-500/40')}
            ${btn('good', 'Nhớ', 'bg-sky-500/15 text-sky-300 border-sky-500/40')}
            ${btn('easy', 'Dễ', 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40')}
        </div>`;
}

// ---------------------------------------------------------------- trắc nghiệm
function irvNorm(s) {
    return String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
}

function irvAccepts(formStr, answer) {
    const a = irvNorm(answer).replace(/\s*\/\s*/g, '/');
    if (!a) return false;
    const vars = irvVariants(formStr).map(irvNorm);
    return a.split('/').every(x => vars.includes(x));
}

function irvRegular(base) {
    if (/e$/.test(base)) return base + 'd';
    if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ied';
    return base + 'ed';
}

function irvShuffle(arr) {
    return arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

function startIrvQuiz() {
    irvUi.view = 'quiz';
    irvQuiz.streak = 0;
    irvQuiz.correctCount = 0;
    irvQuiz.total = 0;
    renderIrvToolbar();
    newIrvQuestion();
    window.scrollTo(0, 0);
}

function setIrvQuizMode(m) {
    irvQuiz.mode = m;
    renderIrvToolbar();
    newIrvQuestion();
}

function newIrvQuestion() {
    const prevItem = irvQuiz.q && irvQuiz.q.item;
    irvQuiz.q = null;
    irvQuiz.empty = '';
    const pool = irvScope();
    if (pool.length < 2) {
        irvQuiz.empty = 'Cần ít nhất 2 động từ trong mục này để làm trắc nghiệm.';
        renderIrvBody();
        return;
    }
    const weak = pool.filter(it => { const p = getProgress(it); return p && p.status !== 'new' && ((p.lapses || 0) > 0 || irvIsDue(it)); });
    let cand = (weak.length && Math.random() < 0.4) ? weak : pool;
    const last = prevItem;
    cand = cand.filter(x => x !== last);
    if (!cand.length) cand = pool.filter(x => x !== last);
    if (!cand.length) cand = pool;
    const it = cand[Math.floor(Math.random() * cand.length)];
    const q = { item: it, mode: irvQuiz.mode, answered: false, ok: null, wrongCounted: false, picked: -1, options: [] };

    if (irvQuiz.mode === 'CHOICE') {
        const correct = `${it.past} – ${it.pp}`;
        const v2 = irvFirst(it.past), v3 = irvFirst(it.pp), reg = irvRegular(it.base);
        const cands = new Set();
        const add = s => { if (s !== correct) cands.add(s); };
        if (v2 !== v3) add(`${it.pp} – ${it.past}`);
        add(`${v2} – ${v2}`); add(`${v3} – ${v3}`);
        add(`${reg} – ${v3}`); add(`${v2} – ${reg}`); add(`${reg} – ${reg}`);
        irvShuffle(pool.filter(o => o !== it && o.pattern === it.pattern)).slice(0, 3).forEach(o => add(`${o.past} – ${o.pp}`));
        const picked = irvShuffle([...cands]).slice(0, 3);
        q.options = irvShuffle([{ label: correct, correct: true }, ...picked.map(label => ({ label, correct: false }))]);
    }
    irvQuiz.q = q;
    renderIrvBody();
    if (irvQuiz.mode === 'TYPE') setTimeout(() => { const el = document.getElementById('irv-in-past'); if (el) el.focus(); }, 60);
}

function irvRecordResult(ok) {
    const q = irvQuiz.q;
    irvQuiz.total++;
    if (ok) { irvQuiz.streak++; irvQuiz.correctCount++; } else { irvQuiz.streak = 0; }
    recordQuiz(ok);
    const day = getDay();
    day.irvQuizTotal = (day.irvQuizTotal || 0) + 1;
    if (ok) day.irvQuizCorrect = (day.irvQuizCorrect || 0) + 1;
    saveStats();
    if (!ok) penalizeLapse(q.item);
}

function answerIrvChoice(i) {
    const q = irvQuiz.q;
    if (!q || q.answered) return;
    q.answered = true;
    q.picked = i;
    q.ok = !!q.options[i].correct;
    irvRecordResult(q.ok);
    renderIrvBody();
    speakText(`${irvFirst(q.item.base)}, ${irvFirst(q.item.past)}, ${irvFirst(q.item.pp)}`, 'en');
}

function submitIrvTyped() {
    const q = irvQuiz.q;
    if (!q || q.answered) return;
    const i2 = document.getElementById('irv-in-past');
    const i3 = document.getElementById('irv-in-pp');
    if (!i2.value.trim() && !i3.value.trim()) return;
    const ok2 = irvAccepts(q.item.past, i2.value);
    const ok3 = irvAccepts(q.item.pp, i3.value);
    q.f2 = ok2; q.f3 = ok3; q.v2 = i2.value; q.v3 = i3.value;
    if (ok2 && ok3) {
        q.answered = true;
        q.ok = !q.wrongCounted;
        if (!q.wrongCounted) irvRecordResult(true);
        renderIrvBody();
        speakText(`${q.item.base}, ${irvFirst(q.item.past)}, ${irvFirst(q.item.pp)}`, 'en');
    } else {
        if (!q.wrongCounted) { q.wrongCounted = true; irvRecordResult(false); }
        renderIrvBody();
    }
}

function revealIrvTyped() {
    const q = irvQuiz.q;
    if (!q || q.answered) return;
    if (!q.wrongCounted) { q.wrongCounted = true; irvRecordResult(false); }
    q.answered = true;
    q.ok = false;
    q.revealed = true;
    renderIrvBody();
}

function renderIrvQuizBody() {
    const q = irvQuiz.q;
    const score = `<div class="flex items-center justify-between text-[11px] text-slate-400"><span>🔥 Chuỗi đúng: <b class="text-white">${irvQuiz.streak}</b></span><span>Đúng ${irvQuiz.correctCount}/${irvQuiz.total}</span></div>`;
    if (!q) return `${score}<p class="text-center text-sm text-slate-400 py-10 px-3">${esc(irvQuiz.empty || 'Đang tạo câu hỏi...')}</p>`;
    const it = q.item;
    const prompt = `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-4 text-center space-y-1">
            <p class="text-[11px] text-slate-400">${q.mode === 'TYPE' ? 'Gõ V2 và V3 của động từ' : 'Chọn V2 – V3 đúng của động từ'}</p>
            <p class="text-3xl font-bold text-white">${esc(it.base)}</p>
            <p class="text-sm text-emerald-300">${esc(it.meaning)}</p>
        </div>`;
    const answerBox = `
        <div class="bg-slate-800/70 border ${q.ok ? 'border-emerald-500/40' : 'border-rose-500/40'} rounded-2xl p-3.5 space-y-1.5">
            <p class="text-xs font-bold ${q.ok ? 'text-emerald-400' : 'text-rose-400'}">${q.ok ? 'Chính xác!' : 'Đáp án:'}</p>
            <p class="text-base font-bold text-white break-words">${esc(it.base)} – <span class="text-sky-300">${esc(it.past)}</span> – <span class="text-amber-300">${esc(it.pp)}</span></p>
            <p class="text-[11px] text-slate-500">${esc(IRV_PATTERNS[it.pattern].label)} · ${esc(IRV_PATTERNS[it.pattern].hint)}</p>
            ${it.example ? `<p class="text-xs text-slate-300">${esc(it.example)}</p>` : ''}
            ${!q.ok ? '<p class="text-[10px] text-slate-500">Động từ này đã được đưa lại vào hàng đợi ôn.</p>' : ''}
        </div>
        <button onclick="newIrvQuestion()" class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95 transition">Câu tiếp theo →</button>`;

    if (q.mode === 'CHOICE') {
        const opts = q.options.map((o, i) => {
            let cls = 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100', icon = '';
            if (q.answered) {
                if (o.correct) { cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-300'; icon = '✅'; }
                else if (i === q.picked) { cls = 'bg-rose-500/20 border-rose-500 text-rose-300'; icon = '❌'; }
                else cls = 'bg-slate-800/60 border-slate-700/60 text-slate-400';
            }
            return `<button onclick="answerIrvChoice(${i})" ${q.answered ? 'disabled' : ''} class="w-full text-left p-3.5 rounded-2xl border-2 text-base font-bold flex items-center justify-between gap-2 transition active:scale-[0.99] ${cls}"><span class="break-words">${esc(o.label)}</span><span>${icon}</span></button>`;
        }).join('');
        return `${score}${prompt}<div class="grid grid-cols-1 gap-2">${opts}</div>${q.answered ? answerBox : ''}`;
    }

    // chế độ gõ
    const mark = (ok) => ok === undefined ? '' : (ok ? '✅' : '❌');
    const field = (id, label, tone, val, ok) => `
        <label class="block text-[11px] ${tone} font-bold">${label} ${mark(ok)}
            <input id="${id}" type="text" value="${esc(val || '')}" ${q.answered ? 'disabled' : ''} autocomplete="off" autocapitalize="off" spellcheck="false"
                onkeydown="if(event.key==='Enter'){ ${id === 'irv-in-past' ? "document.getElementById('irv-in-pp').focus()" : 'submitIrvTyped()'} }"
                class="mt-1 w-full bg-slate-800 border ${ok === false ? 'border-rose-500' : (ok ? 'border-emerald-500' : 'border-slate-700')} rounded-2xl px-4 py-3 text-base text-white focus:outline-none focus:border-emerald-500">
        </label>`;
    return `${score}${prompt}
        <div class="space-y-2.5">
            ${field('irv-in-past', 'V2 (quá khứ)', 'text-sky-400', q.v2, q.f2)}
            ${field('irv-in-pp', 'V3 (phân từ II)', 'text-amber-400', q.v3, q.f3)}
            ${q.answered ? '' : `<div class="grid grid-cols-2 gap-2">
                <button onclick="submitIrvTyped()" class="py-3 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-sm font-bold active:scale-95">Kiểm tra</button>
                <button onclick="revealIrvTyped()" class="py-3 rounded-2xl bg-slate-800 text-slate-300 border border-slate-700 text-sm font-semibold active:scale-95">Hiện đáp án</button>
            </div>`}
            ${!q.answered && q.wrongCounted ? '<p class="text-xs text-rose-400 text-center">Chưa đúng, thử lại hoặc bấm "Hiện đáp án". Dạng kép (dreamed/dreamt) gõ một trong hai đều được.</p>' : ''}
        </div>
        ${q.answered ? answerBox : ''}`;
}

// ---------------------------------------------------------------- thống kê (tab Cài đặt)
function renderIrvStats() {
    const el = document.getElementById('stats-irv');
    if (!el) return;
    if (!irvList.length) { el.innerHTML = '<p class="text-slate-500">Chưa có dữ liệu động từ bất quy tắc.</p>'; return; }
    const d = peekDay();
    const mastered = irvList.filter(it => getItemStatus(it) === 'mastered').length;
    const due = irvList.filter(irvIsDue).length;
    const pct = Math.round((mastered / irvList.length) * 100);
    const qt = d.irvQuizTotal || 0;
    el.innerHTML = `
        <div>
            <div class="flex items-center justify-between text-[11px] mb-1"><span class="text-slate-200 font-semibold">Động từ bất quy tắc</span><span class="text-slate-400">${mastered}/${irvList.length} đã thuộc${due ? ` · <span class="text-amber-400">${due} đến hạn</span>` : ''}</span></div>
            <div class="h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
        </div>
        <p class="text-[11px] text-slate-400">Hôm nay: <b class="text-white">${d.irvReviewed || 0}</b> lượt ôn · trắc nghiệm <b class="text-white">${qt ? `${d.irvQuizCorrect || 0}/${qt} đúng` : 'chưa làm'}</b></p>`;
}
