// =====================================================================
// BUNPO – HỌC NGỮ PHÁP THEO NHÓM (CATEGORY)
// Dữ liệu: ./data/bunpo/index.json  +  mỗi nhóm một file (vd I_doutai_taishou.json)
// Tiến độ dùng chung engine SRS với từ vựng, khóa lưu: "bunpo_<pattern>"
// =====================================================================
const BUNPO_CACHE_KEY = 'kotoba_bunpo_cache_v1';
const BUNPO_LEVEL_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1']; // từ dễ đến khó, đổi thứ tự ở đây nếu muốn

const BUNPO_BASES = ['./data/bunpo', './bunpo']; // thư mục mới trước, thư mục cũ làm dự phòng
let bunpoBase = BUNPO_BASES[0];
let bunpoIndex = [];                 // [{category_id, category, category_vi, file}]
const bunpoStore = new Map();        // String(category_id) -> category object (đã chuẩn hóa)
const bunpoByKey = new Map();        // key tiến độ -> mẫu ngữ pháp
const bunpoUi = {
    view: 'list',                    // 'list' | 'category' | 'study'
    catId: null,
    level: 'ALL',
    status: 'all',                   // all | unmastered | mastered | starred
    group: false,                    // nhóm theo level
    expand: false,                   // mở hết ví dụ
    search: '',
    open: new Set(),
    queue: [],
    flipped: false,
    studyAll: false,
    loadMsg: ''
};

// ---------------------------------------------------------------- chuẩn hóa dữ liệu
// Trường tùy chọn "blank": đoạn chữ trong câu ví dụ cần che khi làm bài điền chỗ trống
function normalizeBunpoBlank(b) {
    if (!b) return [];
    return (Array.isArray(b) ? b : [b]).map(s => String(s).trim()).filter(Boolean);
}

function normalizeBunpoItem(raw, idx, cat) {
    let examples = [];
    if (Array.isArray(raw.examples)) examples = raw.examples;
    else if (raw.example) examples = [{ jp: raw.example, vi: raw.example_vi || raw.example_meaning || '' }];
    return {
        id: raw.id !== undefined && raw.id !== null ? raw.id : idx + 1,
        pattern: String(raw.pattern || raw.grammar || '').trim(),
        reading: String(raw.reading || '').trim(),
        level: String(raw.level || '').trim().toUpperCase(),
        meaning: String(raw.meaning || '').trim(),
        note: raw.note ? String(raw.note).trim() : '',
        examples: examples
            .map(e => ({
                jp: String(e.jp || e.ja || '').trim(),
                vi: String(e.vi || e.meaning || '').trim(),
                blank: normalizeBunpoBlank(e.blank !== undefined ? e.blank : e.cloze)
            }))
            .filter(e => e.jp),
        categoryId: cat.category_id
    };
}

function normalizeBunpoCategory(raw, fallbackId) {
    const id = raw.category_id !== undefined && raw.category_id !== null ? raw.category_id : fallbackId;
    const cat = {
        category_id: id,
        category: String(raw.category || `Nhóm ${id}`),
        category_vi: String(raw.category_vi || ''),
        items: []
    };
    cat.items = (Array.isArray(raw.items) ? raw.items : [])
        .map((it, i) => normalizeBunpoItem(it, i, cat))
        .filter(it => it.pattern && it.meaning);
    return cat;
}

// File có thể là 1 object (khuyên dùng) hoặc mảng các category
function extractBunpoCategories(payload) {
    const arr = Array.isArray(payload) ? payload : [payload];
    return arr.filter(x => x && typeof x === 'object').map((x, i) => normalizeBunpoCategory(x, i + 1));
}

function sortedBunpoCategories() {
    return [...bunpoStore.values()].sort((a, b) => {
        const na = Number(a.category_id), nb = Number(b.category_id);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return String(a.category_id).localeCompare(String(b.category_id));
    });
}

function getBunpoCat(id) {
    return bunpoStore.get(String(id)) || null;
}

// Khóa tiến độ theo chữ pattern; trùng pattern ở nhóm khác thì thêm hậu tố
function rebuildBunpoKeys() {
    bunpoByKey.clear();
    const seen = new Map();
    sortedBunpoCategories().forEach(cat => {
        cat.items.forEach(it => {
            const base = `bunpo_${it.pattern}`;
            const n = seen.get(base) || 0;
            seen.set(base, n + 1);
            const key = n === 0 ? base : `${base}_${cat.category_id}_${it.id}`;
            it.key = key;
            keyCache.set(it, key);
            bunpoByKey.set(key, it);
        });
    });
}

// ---------------------------------------------------------------- nạp dữ liệu
function saveBunpoCache() {
    lsSet(BUNPO_CACHE_KEY, JSON.stringify({ index: bunpoIndex, categories: [...bunpoStore.values()] }));
}

function loadBunpoCache() {
    try {
        const c = JSON.parse(lsGet(BUNPO_CACHE_KEY) || 'null');
        if (c && Array.isArray(c.categories)) {
            bunpoIndex = Array.isArray(c.index) ? c.index : [];
            c.categories.forEach(raw => {
                const cat = normalizeBunpoCategory(raw, raw.category_id);
                cat.file = raw.file;
                cat.source = raw.source || 'server';
                bunpoStore.set(String(cat.category_id), cat);
            });
        }
    } catch (e) { /* bỏ qua */ }
}

async function fetchBunpoFromServer(manual = false) {
    try {
        let res = null;
        for (const base of BUNPO_BASES) {
            try {
                const r = await fetch(`${base}/index.json?t=${Date.now()}`, { cache: 'no-store' });
                if (r.ok) { res = r; bunpoBase = base; break; }
            } catch (e) { /* thử đường dẫn tiếp theo */ }
        }
        if (!res) throw new Error('không tìm thấy index.json');
        const data = await res.json();
        const list = Array.isArray(data) ? data : (Array.isArray(data.categories) ? data.categories : []);
        const entries = list.filter(e => e && e.file);
        if (entries.length === 0) throw new Error('index rỗng');
        bunpoIndex = entries.map(e => ({
            category_id: e.category_id,
            category: e.category || '',
            category_vi: e.category_vi || '',
            file: e.file
        }));

        let loaded = 0, failed = 0;
        const failedNames = [];
        const loadedIds = new Set();
        await Promise.all(bunpoIndex.map(async e => {
            try {
                const r = await fetch(`${bunpoBase}/${e.file}?t=${Date.now()}`, { cache: 'no-store' });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const payload = await r.json();
                const cats = extractBunpoCategories(payload);
                // File có thể là mảng; nếu index chỉ định category_id thì chọn đúng nhóm đó
                const picked = (Array.isArray(payload) && e.category_id !== undefined)
                    ? cats.filter(c => String(c.category_id) === String(e.category_id)) : cats;
                (picked.length ? picked : cats).forEach(c => {
                    c.file = e.file;
                    c.source = 'server';
                    bunpoStore.set(String(c.category_id), c);
                    loadedIds.add(String(c.category_id));
                });
                loaded++;
            } catch (err) { failed++; failedNames.push(e.file); }
        }));

        if (failed === 0) {
            // Bỏ các nhóm từ server đã bị xóa khỏi index (giữ nhóm nhập tay)
            [...bunpoStore.entries()].forEach(([id, c]) => {
                if (c.source === 'server' && !loadedIds.has(id)) bunpoStore.delete(id);
            });
        }
        rebuildBunpoKeys();
        saveBunpoCache();
        bunpoUi.loadMsg = `✅ Đã đồng bộ ${loaded}/${bunpoIndex.length} nhóm từ thư mục data/bunpo/` + (failed ? ` ❌ Không đọc được: ${failedNames.join(', ')}` : '');
        if (manual) showToast(`Đã cập nhật ${loaded} nhóm Bunpo`, '📘');
    } catch (err) {
        bunpoUi.loadMsg = bunpoStore.size
            ? `ℹ️ Đang dùng dữ liệu Bunpo lưu trên máy (${bunpoStore.size} nhóm).` + dataAccessHint()
            : 'ℹ️ Chưa tìm thấy data/bunpo/index.json trên server.' + dataAccessHint();
        if (manual) showToast('Không tải được data/bunpo/index.json', '⚠️');
    }
    if (state.activeTab === 'bunpo') renderBunpo();
}

async function initBunpo() {
    loadBunpoCache();
    rebuildBunpoKeys();
    await fetchBunpoFromServer(false);
}

function importBunpoFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const payload = JSON.parse(String(e.target.result).replace(/^\uFEFF/, ''));
            const cats = extractBunpoCategories(payload);
            const total = cats.reduce((n, c) => n + c.items.length, 0);
            if (!cats.length || total === 0) throw new Error('empty');
            cats.forEach(c => { c.source = 'local'; bunpoStore.set(String(c.category_id), c); });
            rebuildBunpoKeys();
            saveBunpoCache();
            renderBunpo();
            showToast(`Đã nạp ${cats.length} nhóm, ${total} mẫu ngữ pháp`, '📘');
        } catch (err) {
            showToast('File Bunpo không đúng định dạng!', '❌');
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

// ---------------------------------------------------------------- lọc / tìm kiếm
function bunpoFold(s) {
    return foldText(s).replace(/[～〜~・\s]/g, '');
}

function bunpoMatchesLevel(it) {
    return bunpoUi.level === 'ALL' || it.level === bunpoUi.level;
}

function bunpoMatchesStatus(it) {
    const s = getItemStatus(it);
    switch (bunpoUi.status) {
        case 'unmastered': return s !== 'mastered';
        case 'mastered': return s === 'mastered';
        case 'starred': return isStarred(it);
        default: return true;
    }
}

function bunpoHaystack(it, cat) {
    if (it._hay === undefined) {
        const ex = it.examples.map(e => `${e.jp} ${e.vi}`).join(' ');
        it._hay = bunpoFold(`${it.pattern} ${it.reading} ${it.meaning} ${it.note} ${ex}`);
    }
    return it._hay + (cat ? bunpoFold(`${cat.category} ${cat.category_vi}`) : '');
}

function bunpoMatchesSearch(it, cat) {
    const q = bunpoFold(bunpoUi.search);
    if (!q) return true;
    return bunpoHaystack(it, cat).includes(q);
}

function bunpoVisibleItems(cat) {
    return cat.items.filter(it => bunpoMatchesLevel(it) && bunpoMatchesStatus(it) && bunpoMatchesSearch(it, null));
}

function bunpoAllLevels() {
    const set = new Set();
    bunpoStore.forEach(c => c.items.forEach(it => { if (it.level) set.add(it.level); }));
    const known = BUNPO_LEVEL_ORDER.filter(l => set.has(l));
    const others = [...set].filter(l => !BUNPO_LEVEL_ORDER.includes(l)).sort();
    return [...known, ...others];
}

function bunpoLevelRank(level) {
    const i = BUNPO_LEVEL_ORDER.indexOf(level);
    return i === -1 ? 99 : i;
}

function bunpoIsDue(it) {
    const p = getProgress(it);
    return !!p && p.status !== 'new' && (p.nextReview || 0) <= Date.now() && getItemStatus(it) !== 'mastered';
}

// ---------------------------------------------------------------- thành phần giao diện nhỏ
function bunpoLevelBadge(level) {
    if (!level) return '';
    const map = {
        N1: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        N2: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        N3: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
        N4: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        N5: 'bg-slate-500/20 text-slate-300 border-slate-500/40'
    };
    return `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded border ${map[level] || map.N5}">${esc(level)}</span>`;
}

function bunpoChip(label, active, onclick) {
    return `<button onclick="${onclick}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition active:scale-95 ${active ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'bg-slate-800 text-slate-300 border-slate-700'}">${label}</button>`;
}

function bunpoLevelChips() {
    const levels = bunpoAllLevels();
    if (levels.length === 0) return '';
    const chips = [bunpoChip('Mọi level', bunpoUi.level === 'ALL', "setBunpoLevel('ALL')")];
    levels.forEach(l => chips.push(bunpoChip(esc(l), bunpoUi.level === l, `setBunpoLevel(${jsArg(l)})`)));
    return `<div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${chips.join('')}</div>`;
}

function bunpoStatusChips() {
    const defs = [['all', 'Tất cả'], ['unmastered', 'Chưa thuộc'], ['mastered', 'Đã thuộc'], ['starred', '⭐ Gắn sao']];
    return `<div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${defs.map(([k, l]) => bunpoChip(l, bunpoUi.status === k, `setBunpoStatus('${k}')`)).join('')}</div>`;
}

// ---------------------------------------------------------------- điều hướng
function setBunpoLevel(l) {
    bunpoUi.level = l;
    if (bunpoUi.view === 'study') buildBunpoQueue();
    renderBunpo();
    if (bunpoUi.view === 'quiz') newBunpoQuestion();
}

function setBunpoStatus(s) {
    bunpoUi.status = s;
    renderBunpo();
}

function toggleBunpoGroup() {
    bunpoUi.group = !bunpoUi.group;
    renderBunpo();
}

function toggleBunpoExpand() {
    bunpoUi.expand = !bunpoUi.expand;
    renderBunpo();
}

function toggleBunpoOpen(key) {
    if (bunpoUi.open.has(key)) bunpoUi.open.delete(key); else bunpoUi.open.add(key);
    renderBunpoBody();
}

function onBunpoSearch(value) {
    clearTimeout(window.bunpoSearchTimeout);
    window.bunpoSearchTimeout = setTimeout(() => {
        bunpoUi.search = value;
        renderBunpoBody();
    }, 180);
}

function clearBunpoSearch() {
    bunpoUi.search = '';
    const input = document.getElementById('bunpo-search');
    if (input) input.value = '';
}

function openBunpoCategory(catId, focusKey) {
    bunpoUi.view = 'category';
    bunpoUi.catId = catId;
    bunpoUi.open = new Set();
    if (focusKey) {
        clearBunpoSearch();
        bunpoUi.open.add(focusKey);
    } else {
        clearBunpoSearch();
    }
    renderBunpo();
    if (focusKey) {
        setTimeout(() => {
            const el = document.querySelector(`[data-bkey="${CSS.escape(focusKey)}"]`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
    } else {
        window.scrollTo(0, 0);
    }
}

function backBunpo() {
    if (bunpoUi.view === 'study') {
        bunpoUi.view = 'category';
    } else if (bunpoUi.view === 'quiz') {
        if (bunpoQuiz.scope === 'ALL') {
            bunpoUi.view = 'list';
            bunpoUi.catId = null;
        } else {
            bunpoUi.view = 'category';
        }
    } else {
        bunpoUi.view = 'list';
        bunpoUi.catId = null;
        clearBunpoSearch();
    }
    renderBunpo();
    window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- thao tác trên từng mẫu
function toggleBunpoStar(key) {
    const starred = toggleStarKey(key);
    showToast(starred ? 'Đã gắn sao ⭐' : 'Đã bỏ gắn sao', '⭐');
    renderBunpo();
}

function toggleBunpoMastered(key) {
    const it = bunpoByKey.get(key);
    if (!it) return;
    if (getItemStatus(it) === 'mastered') {
        unmarkMasteredKey(key);
        showToast('Đã đưa về Chưa thuộc', '↩️');
    } else {
        markMasteredKey(key);
        showToast('Đã đánh dấu Đã thuộc ✓', '✅');
    }
    if (bunpoUi.view === 'study') {
        bunpoUi.queue = bunpoUi.queue.filter(x => x !== it);
        bunpoUi.flipped = false;
    }
    renderBunpo();
}

// ---------------------------------------------------------------- vẽ giao diện
function renderBunpoExamples(it) {
    if (!it.examples.length) return '';
    return it.examples.map(ex => `
        <div class="flex items-start gap-2 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2">
            <div class="flex-1 min-w-0">
                <p class="text-sm text-slate-100 leading-relaxed break-words">${esc(ex.jp)}</p>
                ${ex.vi ? `<p class="text-[11px] text-slate-400 mt-0.5 leading-snug">${esc(ex.vi)}</p>` : ''}
            </div>
            <button onclick="event.stopPropagation(); speakText(${jsArg(ex.jp)}, 'ja')" class="shrink-0 w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-sm flex items-center justify-center active:scale-90" title="Nghe câu">🔊</button>
        </div>`).join('');
}

function renderBunpoItemCard(it) {
    const key = it.key;
    const open = bunpoUi.expand || bunpoUi.open.has(key);
    const mastered = getItemStatus(it) === 'mastered';
    const starred = isStarred(it);
    const due = bunpoIsDue(it);
    return `
    <div data-bkey="${esc(key)}" class="bg-slate-800 border ${open ? 'border-emerald-500/40' : 'border-slate-700/80'} rounded-2xl overflow-hidden">
        <div onclick="toggleBunpoOpen(${jsArg(key)})" class="p-3.5 flex items-start gap-2 cursor-pointer">
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                    ${bunpoLevelBadge(it.level)}
                    ${mastered ? '<span class="text-[10px] font-bold text-emerald-400">✓ Đã thuộc</span>' : ''}
                    ${due ? '<span class="text-[10px] font-bold text-amber-400">⏰ Đến hạn ôn</span>' : ''}
                </div>
                <p class="text-base font-bold text-white mt-1 break-words">${esc(it.pattern)}</p>
                ${it.reading && it.reading !== it.pattern ? `<p class="text-[11px] text-slate-400 break-words">${esc(it.reading)}</p>` : ''}
                <p class="text-sm text-emerald-300 mt-1 leading-snug">${esc(it.meaning)}</p>
            </div>
            <div class="flex flex-col items-center gap-1.5 shrink-0">
                <button onclick="event.stopPropagation(); toggleBunpoStar(${jsArg(key)})" class="w-9 h-9 rounded-xl ${starred ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} flex items-center justify-center text-sm active:scale-90 transition" title="Gắn sao">${starred ? '⭐' : '☆'}</button>
                <button onclick="event.stopPropagation(); toggleBunpoMastered(${jsArg(key)})" class="w-9 h-9 rounded-xl ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-400'} flex items-center justify-center text-sm font-bold active:scale-90 transition" title="Đánh dấu đã thuộc">✓</button>
            </div>
        </div>
        ${open ? `
        <div class="px-3.5 pb-3.5 space-y-2">
            ${it.note ? `<p class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-snug">💡 ${esc(it.note)}</p>` : ''}
            ${renderBunpoExamples(it)}
        </div>` : ''}
    </div>`;
}

function renderBunpoToolbar() {
    const tb = document.getElementById('bunpo-toolbar');
    const searchWrap = document.getElementById('bunpo-search-wrap');
    if (!tb) return;
    searchWrap.classList.toggle('hidden', bunpoUi.view === 'study' || bunpoUi.view === 'quiz');
    const cat = getBunpoCat(bunpoUi.catId);

    if (bunpoUi.view === 'list') {
        tb.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-bold text-white">📘 Ngữ pháp (Bunpo)</h2>
                <div class="flex items-center gap-1.5">
                    <button onclick="startBunpoQuiz('ALL')" class="text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 rounded-full px-3 py-1.5 active:scale-95">📝 Trắc nghiệm</button>
                    <button onclick="fetchBunpoFromServer(true)" class="text-[11px] font-semibold text-slate-300 bg-slate-800 border border-slate-700 rounded-full px-3 py-1.5 active:scale-95" title="Cập nhật dữ liệu">↻</button>
                </div>
            </div>
            ${bunpoLevelChips()}`;
        return;
    }

    const back = `<button onclick="backBunpo()" class="shrink-0 w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-90" title="Quay lại">←</button>`;
    const title = (bunpoUi.view === 'quiz' && bunpoQuiz.scope === 'ALL')
        ? '<div class="min-w-0"><p class="text-sm font-bold text-white">📝 Trắc nghiệm mọi nhóm</p><p class="text-[11px] text-slate-400">Theo bộ lọc level bên dưới</p></div>'
        : cat
        ? `<div class="min-w-0"><p class="text-sm font-bold text-white truncate">${esc(cat.category)}</p><p class="text-[11px] text-slate-400 truncate">${esc(cat.category_vi)}</p></div>`
        : '<p class="text-sm font-bold text-white">Bunpo</p>';

    if (bunpoUi.view === 'study' || bunpoUi.view === 'quiz') {
        tb.innerHTML = `<div class="flex items-center gap-2.5">${back}${title}</div>${bunpoLevelChips()}`;
        return;
    }

    const visibleCount = cat ? cat.items.filter(bunpoMatchesLevel).length : 0;
    tb.innerHTML = `
        <div class="flex items-center gap-2.5">${back}${title}</div>
        ${bunpoLevelChips()}
        ${bunpoStatusChips()}
        <div class="grid grid-cols-2 gap-2">
            <button onclick="toggleBunpoGroup()" class="py-2 rounded-xl text-[11px] font-bold border transition active:scale-95 ${bunpoUi.group ? 'bg-sky-500/20 text-sky-300 border-sky-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'}">📊 Nhóm theo level</button>
            <button onclick="toggleBunpoExpand()" class="py-2 rounded-xl text-[11px] font-bold border transition active:scale-95 ${bunpoUi.expand ? 'bg-sky-500/20 text-sky-300 border-sky-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'}">📖 Mở hết ví dụ</button>
            <button onclick="startBunpoStudy(${jsArg(bunpoUi.catId)})" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500 text-slate-950 border-emerald-500 transition active:scale-95">🎴 Học cả nhóm (${visibleCount})</button>
            <button onclick="startBunpoQuiz(${jsArg(bunpoUi.catId)})" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/50 transition active:scale-95">📝 Trắc nghiệm</button>
        </div>`;
}

function renderBunpoListBody() {
    const q = bunpoFold(bunpoUi.search);

    // Kết quả tìm kiếm xuyên mọi nhóm
    if (q) {
        const rows = [];
        sortedBunpoCategories().forEach(cat => {
            cat.items.forEach(it => {
                if (bunpoMatchesLevel(it) && bunpoMatchesSearch(it, cat)) rows.push({ cat, it });
            });
        });
        if (rows.length === 0) return '<p class="text-center text-sm text-slate-400 py-10">Không tìm thấy mẫu ngữ pháp phù hợp.</p>';
        return `<p class="text-[11px] text-slate-500">${rows.length} kết quả</p>` + rows.map(({ cat, it }) => `
            <div onclick="openBunpoCategory(${jsArg(cat.category_id)}, ${jsArg(it.key)})" class="bg-slate-800 border border-slate-700/80 rounded-2xl p-3 cursor-pointer active:scale-[0.99] transition">
                <div class="flex items-center gap-1.5 flex-wrap">${bunpoLevelBadge(it.level)}<span class="text-[10px] text-slate-500 truncate">${esc(cat.category)}</span></div>
                <p class="text-sm font-bold text-white mt-1 break-words">${esc(it.pattern)}</p>
                <p class="text-xs text-emerald-300 mt-0.5">${esc(it.meaning)}</p>
            </div>`).join('');
    }

    // Danh sách nhóm
    const cards = [];
    const shownIds = new Set();
    sortedBunpoCategories().forEach(cat => {
        shownIds.add(String(cat.category_id));
        const items = cat.items.filter(bunpoMatchesLevel);
        if (bunpoUi.level !== 'ALL' && items.length === 0) return;
        const mastered = items.filter(it => getItemStatus(it) === 'mastered').length;
        const due = items.filter(bunpoIsDue).length;
        const pct = items.length ? Math.round((mastered / items.length) * 100) : 0;
        const counts = new Map();
        items.forEach(it => counts.set(it.level || '?', (counts.get(it.level || '?') || 0) + 1));
        const levelBadges = [...counts.entries()]
            .sort((a, b) => bunpoLevelRank(a[0]) - bunpoLevelRank(b[0]))
            .map(([l, n]) => `<span class="inline-flex items-center gap-1">${bunpoLevelBadge(l)}<span class="text-[10px] text-slate-400">×${n}</span></span>`).join('');
        cards.push(`
        <div onclick="openBunpoCategory(${jsArg(cat.category_id)})" class="bg-slate-800 border border-slate-700/80 rounded-2xl p-3.5 cursor-pointer active:scale-[0.99] transition">
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                    <p class="text-sm font-bold text-white break-words">${esc(cat.category)}</p>
                    <p class="text-[11px] text-slate-400 break-words">${esc(cat.category_vi)}</p>
                </div>
                <button onclick="event.stopPropagation(); startBunpoStudy(${jsArg(cat.category_id)})" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold active:scale-95">🎴 Học</button>
            </div>
            <div class="flex items-center gap-2 mt-2 flex-wrap">
                <span class="text-[11px] font-semibold text-slate-300">${items.length} mẫu</span>
                ${levelBadges}
            </div>
            <div class="mt-2 h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
            <p class="text-[10px] text-slate-500 mt-1">Đã thuộc ${mastered}/${items.length}${due > 0 ? ` · <span class="text-amber-400">${due} đến hạn ôn</span>` : ''}</p>
        </div>`);
    });

    // Nhóm có trong index nhưng chưa tải được
    bunpoIndex.forEach(e => {
        if (shownIds.has(String(e.category_id)) || bunpoUi.level !== 'ALL') return;
        cards.push(`
        <div class="bg-slate-800/50 border border-dashed border-slate-700 rounded-2xl p-3.5">
            <p class="text-sm font-bold text-slate-300 break-words">${esc(e.category)}</p>
            <p class="text-[11px] text-amber-400 mt-1">⚠️ Chưa tải được file ${esc(e.file)}</p>
        </div>`);
    });

    const empty = cards.length === 0
        ? `<div class="text-center py-10 space-y-2">
               <p class="text-3xl">📘</p>
               <p class="text-sm text-slate-300 font-semibold">Chưa có dữ liệu Bunpo</p>
               <p class="text-[11px] text-slate-500 leading-relaxed px-4">Đặt thư mục <b>data/bunpo/</b> (gồm <b>index.json</b> và các file nhóm) cạnh index.html, hoặc nhập thử một file bên dưới.</p>
           </div>` : '';

    return `
        ${empty}${cards.join('')}
        <div class="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-3.5 space-y-2 mt-1">
            <p class="text-[11px] text-slate-400 leading-relaxed">${esc(bunpoUi.loadMsg || '')}</p>
            <label class="block w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-xs font-semibold text-amber-400 border border-slate-700 text-center cursor-pointer active:scale-95 transition">
                ⬆ Nhập file Bunpo (.json / .txt)
                <input type="file" accept=".json,.txt,application/json,text/plain" onchange="importBunpoFile(event)" class="hidden">
            </label>
        </div>`;
}

function renderBunpoCategoryBody() {
    const cat = getBunpoCat(bunpoUi.catId);
    if (!cat) return '<p class="text-center text-sm text-slate-400 py-10">Không tìm thấy nhóm này.</p>';
    const items = bunpoVisibleItems(cat);
    if (items.length === 0) {
        return '<p class="text-center text-sm text-slate-400 py-10">Không có mẫu nào khớp bộ lọc hiện tại.</p>';
    }
    if (!bunpoUi.group) return items.map(renderBunpoItemCard).join('');

    // Nhóm theo level để so sánh cách dùng giữa các cấp
    const groups = new Map();
    items.forEach(it => {
        const l = it.level || 'Khác';
        if (!groups.has(l)) groups.set(l, []);
        groups.get(l).push(it);
    });
    return [...groups.entries()]
        .sort((a, b) => bunpoLevelRank(a[0]) - bunpoLevelRank(b[0]))
        .map(([level, list]) => `
            <div class="flex items-center gap-2 pt-1.5">
                ${bunpoLevelBadge(level === 'Khác' ? '' : level) || '<span class="text-[10px] font-bold text-slate-400">Khác</span>'}
                <span class="text-[11px] text-slate-400">${list.length} mẫu</span>
                <div class="flex-1 h-px bg-slate-800"></div>
            </div>
            ${list.map(renderBunpoItemCard).join('')}`).join('');
}

// ---------------------------------------------------------------- học thẻ SRS
function buildBunpoQueue() {
    const cat = getBunpoCat(bunpoUi.catId);
    const items = cat ? cat.items.filter(bunpoMatchesLevel) : [];
    const now = Date.now();
    const due = [], fresh = [], rest = [];
    items.forEach(it => {
        const p = getProgress(it);
        if (!p || p.status === 'new') fresh.push(it);
        else if ((p.nextReview || 0) <= now && getItemStatus(it) !== 'mastered') due.push(it);
        else rest.push(it);
    });
    due.sort((a, b) => getProgress(a).nextReview - getProgress(b).nextReview);
    bunpoUi.queue = bunpoUi.studyAll ? [...due, ...fresh, ...rest] : [...due, ...fresh];
}

function startBunpoStudy(catId, studyAll = false) {
    if (state.activeTab !== 'bunpo') switchTab('bunpo');
    bunpoUi.catId = catId;
    bunpoUi.view = 'study';
    bunpoUi.studyAll = studyAll;
    bunpoUi.flipped = false;
    clearBunpoSearch();
    buildBunpoQueue();
    renderBunpo();
    window.scrollTo(0, 0);
}

function bunpoFlip() {
    if (bunpoUi.queue.length === 0) return;
    bunpoUi.flipped = !bunpoUi.flipped;
    renderBunpoBody();
}

function rateBunpoCard(rating) {
    if (bunpoUi.queue.length === 0 || !bunpoUi.flipped) return;
    const it = bunpoUi.queue.shift();
    const p = applyRating(it, rating);
    const day = getDay();
    day.bunpoReviewed = (day.bunpoReviewed || 0) + 1;
    saveStats();
    if (rating === 'again') {
        bunpoUi.queue.splice(Math.min(2, bunpoUi.queue.length), 0, it);
    } else if (rating === 'hard') {
        bunpoUi.queue.push(it);
    } else if (p.status === 'mastered') {
        showToast(`Đã thuộc ✓ Ôn lại sau ${formatInterval(p.nextReview - Date.now())}`, '✅');
    }
    bunpoUi.flipped = false;
    renderBunpoBody();
}

function bunpoNextDueMessage() {
    const cat = getBunpoCat(bunpoUi.catId);
    const now = Date.now();
    let next = Infinity;
    (cat ? cat.items.filter(bunpoMatchesLevel) : []).forEach(it => {
        const p = getProgress(it);
        if (p && p.status === 'learning' && p.nextReview > now) next = Math.min(next, p.nextReview);
    });
    return next === Infinity
        ? 'Bạn đã học xong các mẫu trong nhóm này (theo bộ lọc level hiện tại).'
        : `Mẫu tiếp theo đến hạn ôn sau khoảng ${formatInterval(next - now)}.`;
}

function renderBunpoStudyBody() {
    const q = bunpoUi.queue;
    if (q.length === 0) {
        return `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-6 text-center space-y-3">
            <p class="text-4xl">🎉</p>
            <p class="text-base font-bold text-white">Hết mẫu cần ôn lúc này</p>
            <p class="text-xs text-slate-400 leading-relaxed">${esc(bunpoNextDueMessage())}</p>
            <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="startBunpoStudy(${jsArg(bunpoUi.catId)}, true)" class="py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95">🔁 Ôn lại cả nhóm</button>
                <button onclick="backBunpo()" class="py-2.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold active:scale-95">← Về danh sách nhóm</button>
            </div>
        </div>`;
    }

    const it = q[0];
    const key = it.key;
    const starred = isStarred(it);
    const mastered = getItemStatus(it) === 'mastered';
    const topRow = `
        <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-1.5">${bunpoLevelBadge(it.level)}</div>
            <div class="flex items-center gap-1.5">
                <button onclick="event.stopPropagation(); toggleBunpoStar(${jsArg(key)})" class="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 text-base flex items-center justify-center active:scale-90" title="Gắn sao">${starred ? '⭐' : '☆'}</button>
                <button onclick="event.stopPropagation(); toggleBunpoMastered(${jsArg(key)})" class="h-9 px-3 rounded-full ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-300'} text-xs font-bold active:scale-90">${mastered ? '✓ Đã thuộc' : '✓ Thuộc'}</button>
            </div>
        </div>`;

    if (!bunpoUi.flipped) {
        return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} mẫu</p>
        <div onclick="bunpoFlip()" class="bg-slate-800 border border-slate-700/80 rounded-3xl p-5 min-h-[300px] flex flex-col cursor-pointer active:scale-[0.99] transition">
            ${topRow}
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-2 px-2">
                <p class="text-3xl font-bold text-white break-words leading-snug">${esc(it.pattern)}</p>
                ${state.showFurigana && it.reading ? `<p class="text-sm text-slate-400 break-words">${esc(it.reading)}</p>` : ''}
            </div>
            <p class="text-[11px] text-slate-500 text-center">Chạm để xem nghĩa & ví dụ</p>
        </div>`;
    }

    const now = Date.now();
    const prev = getProgress(it);
    const hint = r => formatInterval(calcSrs(prev, r, now).nextReview - now);
    const btn = (r, label, cls) => `
        <button onclick="rateBunpoCard('${r}')" class="flex flex-col items-center py-2.5 rounded-2xl border ${cls} active:scale-95 transition">
            <span class="text-xs font-bold">${label}</span>
            <span class="text-[10px] opacity-80 mt-0.5">${hint(r)}</span>
        </button>`;

    return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} mẫu</p>
        <div onclick="bunpoFlip()" class="bg-slate-800 border border-emerald-500/30 rounded-3xl p-5 space-y-3 cursor-pointer">
            ${topRow}
            <div>
                <p class="text-lg font-bold text-white break-words leading-snug">${esc(it.pattern)}</p>
                ${it.reading && it.reading !== it.pattern ? `<p class="text-[11px] text-slate-400 break-words">${esc(it.reading)}</p>` : ''}
                <p class="text-base text-emerald-300 font-semibold mt-1.5 leading-snug">${esc(it.meaning)}</p>
            </div>
            ${it.note ? `<p class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-snug">💡 ${esc(it.note)}</p>` : ''}
            <div class="space-y-2">${renderBunpoExamples(it)}</div>
        </div>
        <div class="grid grid-cols-4 gap-2">
            ${btn('again', 'Quên', 'bg-rose-500/15 text-rose-300 border-rose-500/40')}
            ${btn('hard', 'Khó', 'bg-amber-500/15 text-amber-300 border-amber-500/40')}
            ${btn('good', 'Nhớ', 'bg-sky-500/15 text-sky-300 border-sky-500/40')}
            ${btn('easy', 'Dễ', 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40')}
        </div>`;
}

function renderBunpoBody() {
    const body = document.getElementById('bunpo-body');
    if (!body) return;
    if (bunpoUi.view === 'quiz') body.innerHTML = renderBunpoQuizBody();
    else if (bunpoUi.view === 'study') body.innerHTML = renderBunpoStudyBody();
    else if (bunpoUi.view === 'category') body.innerHTML = renderBunpoCategoryBody();
    else body.innerHTML = renderBunpoListBody();
}

function renderBunpo() {
    if (state.activeTab !== 'bunpo') return;
    if (bunpoUi.view !== 'list' && !(bunpoUi.view === 'quiz' && bunpoQuiz.scope === 'ALL') && !getBunpoCat(bunpoUi.catId)) {
        bunpoUi.view = 'list';
        bunpoUi.catId = null;
    }
    renderBunpoToolbar();
    renderBunpoBody();
}

// =====================================================================
// GIAI ĐOẠN 2: TRẮC NGHIỆM BUNPO + THỐNG KÊ BUNPO
// =====================================================================
const BUNPO_QUIZ_MODES = [
    { id: 'CLOZE', label: '✍️ Điền chỗ trống' },
    { id: 'MEANING_TO_PATTERN', label: '🇻🇳 Nghĩa ➔ Mẫu' },
    { id: 'PATTERN_TO_MEANING', label: '📘 Mẫu ➔ Nghĩa' }
];

const bunpoQuiz = {
    mode: 'CLOZE',
    scope: null,        // 'ALL' hoặc category_id
    streak: 0,
    correctCount: 0,
    total: 0,
    q: null,
    empty: ''
};

function bunpoPatternVariants(pattern) {
    return String(pattern).split(/[・\/／]/).map(s => s.trim()).filter(Boolean);
}

function bunpoStripTilde(s) {
    return String(s).replace(/[～〜~\s]/g, '');
}

function bunpoLabelForSegs(it, segTexts) {
    const joined = segTexts.join('|');
    const match = bunpoPatternVariants(it.pattern).find(v =>
        v.split(/[～〜~]/).map(s => s.trim()).filter(Boolean).join('|') === joined);
    return match || segTexts.map(s => `～${s}`).join('');
}

// Tìm phần của câu ví dụ cần che. Ưu tiên trường "blank" do bạn khai báo trong dữ liệu,
// nếu không có thì tự dò theo pattern (cần dài từ 2 ký tự trở lên để tránh che nhầm).
function findBunpoBlank(it, ex) {
    const jp = ex.jp;
    if (ex.blank && ex.blank.length) {
        let pos = 0;
        const segs = [];
        let ok = true;
        for (const s of ex.blank) {
            const idx = jp.indexOf(s, pos);
            if (idx === -1) { ok = false; break; }
            segs.push({ start: idx, end: idx + s.length });
            pos = idx + s.length;
        }
        if (ok && segs.length) return { label: bunpoLabelForSegs(it, ex.blank), segs };
    }

    const variants = bunpoPatternVariants(it.pattern)
        .map(v => ({ label: v, parts: v.split(/[～〜~]/).map(s => s.trim()).filter(Boolean) }))
        .filter(v => v.parts.length && v.parts.join('').length >= 2)
        .sort((a, b) => b.parts.join('').length - a.parts.join('').length);

    for (const v of variants) {
        let pos = 0;
        const segs = [];
        let ok = true;
        for (const part of v.parts) {
            const idx = jp.indexOf(part, pos);
            if (idx === -1) { ok = false; break; }
            segs.push({ start: idx, end: idx + part.length });
            pos = idx + part.length;
        }
        if (ok) return { label: v.label, segs };
    }
    return null;
}

function bunpoRestPieces(jp, segs) {
    const out = [];
    let pos = 0;
    segs.forEach(s => { out.push(jp.slice(pos, s.start)); pos = s.end; });
    out.push(jp.slice(pos));
    return out;
}

function bunpoQuizPool() {
    const cats = bunpoQuiz.scope === 'ALL'
        ? sortedBunpoCategories()
        : [getBunpoCat(bunpoQuiz.scope)].filter(Boolean);
    const pool = [];
    cats.forEach(c => c.items.forEach(it => { if (bunpoMatchesLevel(it)) pool.push(it); }));
    return pool;
}

// Phần nghĩa đầu tiên, dùng để loại các đáp án nhiễu có nghĩa gần như trùng nhau
function bunpoMeaningHead(m) {
    return String(m).split(/[,，;；]/)[0].replace(/[…\.\s]/g, '').toLowerCase();
}

function bunpoShuffle(arr) {
    return arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

function pickBunpoQuizItem(candidates) {
    const now = Date.now();
    const weak = candidates.filter(it => {
        const p = getProgress(it);
        return p && p.status !== 'new' && ((p.lapses || 0) > 0 || (p.nextReview || 0) <= now);
    });
    let pool = (weak.length && Math.random() < 0.4) ? weak : candidates;
    const last = bunpoQuiz.prevItem;
    let filtered = pool.filter(it => it !== last);
    if (!filtered.length) filtered = candidates.filter(it => it !== last);
    if (filtered.length) pool = filtered;
    return pool[Math.floor(Math.random() * pool.length)];
}

// Đáp án nhiễu: ưu tiên cùng nhóm (các mẫu dễ nhầm với nhau), rồi cùng level, rồi các nhóm khác
function pickBunpoDistractors(it, count, accept) {
    const sameCat = ((getBunpoCat(it.categoryId) || { items: [] }).items).filter(x => x !== it);
    const sameLevel = [];
    const others = [];
    sortedBunpoCategories().forEach(c => {
        if (String(c.category_id) === String(it.categoryId)) return;
        c.items.forEach(x => { (x.level === it.level ? sameLevel : others).push(x); });
    });
    const ordered = [...bunpoShuffle(sameCat), ...bunpoShuffle(sameLevel), ...bunpoShuffle(others)];
    const out = [];
    for (const d of ordered) {
        if (out.length >= count) break;
        if (accept(d, out)) out.push(d);
    }
    return out;
}

function newBunpoQuestion() {
    bunpoQuiz.prevItem = bunpoQuiz.q && bunpoQuiz.q.item;
    bunpoQuiz.empty = '';
    bunpoQuiz.q = null;
    const pool = bunpoQuizPool();
    if (pool.length < 2) {
        bunpoQuiz.empty = 'Cần ít nhất 2 mẫu ngữ pháp (theo bộ lọc level) để làm trắc nghiệm.';
        renderBunpoBody();
        return;
    }

    const mode = bunpoQuiz.mode;
    let candidates = pool;
    if (mode === 'CLOZE') {
        candidates = pool.filter(it => it.examples.some(ex => findBunpoBlank(it, ex)));
        if (!candidates.length) {
            bunpoQuiz.empty = 'Chưa có câu ví dụ nào che được chỗ trống. Hãy thử chế độ "Nghĩa ➔ Mẫu", hoặc thêm trường "blank" cho câu ví dụ trong file dữ liệu.';
            renderBunpoBody();
            return;
        }
    }

    const it = pickBunpoQuizItem(candidates);
    const q = { item: it, mode, answered: false, picked: -1, options: [] };

    if (mode === 'CLOZE') {
        const usable = it.examples
            .map(ex => ({ ex, blank: findBunpoBlank(it, ex) }))
            .filter(x => x.blank);
        const chosen = usable[Math.floor(Math.random() * usable.length)];
        q.ex = chosen.ex;
        q.blank = chosen.blank;
        const rest = bunpoRestPieces(q.ex.jp, q.blank.segs).join('|');
        const correctCore = bunpoStripTilde(q.blank.label);
        const labelOf = d => bunpoPatternVariants(d.pattern)[0] || d.pattern;

        const distractors = pickBunpoDistractors(it, 3, (d, picked) => {
            const label = labelOf(d);
            const core = bunpoStripTilde(label);
            if (core === correctCore) return false;
            if (picked.some(p => bunpoStripTilde(labelOf(p)) === core)) return false;
            // Bỏ đáp án nhiễu mà phần chữ của nó đã xuất hiện sẵn trong câu (tránh gây nhầm lẫn)
            const variantCores = bunpoPatternVariants(d.pattern).map(bunpoStripTilde).filter(c => c.length >= 3);
            return !variantCores.some(c => rest.includes(c));
        });
        q.options = [{ item: it, label: q.blank.label, correct: true }]
            .concat(distractors.map(d => ({ item: d, label: labelOf(d), correct: false })));
    } else if (mode === 'MEANING_TO_PATTERN') {
        const distractors = pickBunpoDistractors(it, 3, (d, picked) =>
            d.pattern !== it.pattern && d.meaning !== it.meaning && !picked.some(p => p.pattern === d.pattern));
        q.options = [{ item: it, label: it.pattern, correct: true }]
            .concat(distractors.map(d => ({ item: d, label: d.pattern, correct: false })));
    } else { // PATTERN_TO_MEANING
        const distractors = pickBunpoDistractors(it, 3, (d, picked) =>
            bunpoMeaningHead(d.meaning) !== bunpoMeaningHead(it.meaning)
            && !picked.some(p => bunpoMeaningHead(p.meaning) === bunpoMeaningHead(d.meaning)));
        q.options = [{ item: it, label: it.meaning, correct: true }]
            .concat(distractors.map(d => ({ item: d, label: d.meaning, correct: false })));
    }

    if (q.options.length < 2) {
        bunpoQuiz.empty = 'Không đủ đáp án nhiễu khác nhau cho câu hỏi này. Hãy nạp thêm mẫu ngữ pháp.';
        renderBunpoBody();
        return;
    }
    q.options = bunpoShuffle(q.options);
    bunpoQuiz.q = q;
    renderBunpoBody();
}

function startBunpoQuiz(scope) {
    if (state.activeTab !== 'bunpo') switchTab('bunpo');
    bunpoUi.view = 'quiz';
    bunpoQuiz.scope = scope;
    bunpoUi.catId = scope === 'ALL' ? null : scope;
    bunpoQuiz.streak = 0;
    bunpoQuiz.correctCount = 0;
    bunpoQuiz.total = 0;
    clearBunpoSearch();
    renderBunpoToolbar();
    newBunpoQuestion();
    window.scrollTo(0, 0);
}

function setBunpoQuizMode(mode) {
    bunpoQuiz.mode = mode;
    newBunpoQuestion();
}

function answerBunpoQuiz(idx) {
    const q = bunpoQuiz.q;
    if (!q || q.answered) return;
    q.answered = true;
    q.picked = idx;
    const ok = !!q.options[idx].correct;
    bunpoQuiz.total++;
    if (ok) { bunpoQuiz.streak++; bunpoQuiz.correctCount++; } else { bunpoQuiz.streak = 0; }

    recordQuiz(ok);
    const d = getDay();
    d.bunpoQuizTotal = (d.bunpoQuizTotal || 0) + 1;
    if (ok) d.bunpoQuizCorrect = (d.bunpoQuizCorrect || 0) + 1;
    saveStats();
    if (!ok) penalizeLapse(q.item); // trả lời sai => mẫu quay lại hàng đợi ôn

    renderBunpoBody();
    if (q.mode === 'CLOZE') speakText(q.ex.jp, 'ja');
}

function renderClozeSentence(q, revealed) {
    const jp = q.ex.jp;
    let out = '';
    let pos = 0;
    q.blank.segs.forEach(s => {
        out += esc(jp.slice(pos, s.start));
        const text = jp.slice(s.start, s.end);
        out += revealed
            ? `<span class="bg-emerald-500/20 text-emerald-300 rounded px-1 font-bold">${esc(text)}</span>`
            : '<span class="inline-block min-w-[3.4rem] border-b-2 border-emerald-400 mx-0.5">&nbsp;</span>';
        pos = s.end;
    });
    return out + esc(jp.slice(pos));
}

function renderBunpoQuizBody() {
    const bq = bunpoQuiz;
    const q = bq.q;
    const modeChips = `<div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${BUNPO_QUIZ_MODES.map(m =>
        bunpoChip(m.label, bq.mode === m.id, `setBunpoQuizMode('${m.id}')`)).join('')}</div>`;
    const scoreLine = `<div class="flex items-center justify-between text-[11px] text-slate-400"><span>🔥 Chuỗi đúng: <b class="text-white">${bq.streak}</b></span><span>Đúng ${bq.correctCount}/${bq.total}</span></div>`;

    if (!q) {
        return `${modeChips}${scoreLine}<p class="text-center text-sm text-slate-400 py-10 leading-relaxed px-3">${esc(bq.empty || 'Đang tạo câu hỏi...')}</p>`;
    }

    const it = q.item;
    const cat = getBunpoCat(it.categoryId);
    const head = `<div class="flex items-center gap-1.5 flex-wrap">${bunpoLevelBadge(it.level)}<span class="text-[10px] text-slate-500 truncate">${esc(cat ? cat.category : '')}</span></div>`;

    let prompt = '';
    if (q.mode === 'CLOZE') {
        prompt = `
            <p class="text-[11px] text-slate-400">Chọn mẫu ngữ pháp điền vào chỗ trống</p>
            <p class="text-lg text-white leading-loose break-words">${renderClozeSentence(q, q.answered)}</p>
            ${q.ex.vi ? `<p class="text-xs text-slate-400 leading-snug">${esc(q.ex.vi)}</p>` : ''}`;
    } else if (q.mode === 'MEANING_TO_PATTERN') {
        prompt = `
            <p class="text-[11px] text-slate-400">Chọn mẫu ngữ pháp có nghĩa này</p>
            <p class="text-lg font-bold text-emerald-300 leading-snug break-words">${esc(it.meaning)}</p>`;
    } else {
        prompt = `
            <p class="text-[11px] text-slate-400">Chọn nghĩa đúng của mẫu</p>
            <p class="text-xl font-bold text-white break-words leading-snug">${esc(it.pattern)}</p>
            ${state.showFurigana && it.reading ? `<p class="text-xs text-slate-400">${esc(it.reading)}</p>` : ''}`;
    }

    const options = q.options.map((o, i) => {
        let cls = 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100';
        let icon = '';
        if (q.answered) {
            if (o.correct) { cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-300'; icon = '✅'; }
            else if (i === q.picked) { cls = 'bg-rose-500/20 border-rose-500 text-rose-300'; icon = '❌'; }
            else cls = 'bg-slate-800/60 border-slate-700/60 text-slate-400';
        }
        // Sau khi trả lời, hiện thêm nghĩa/mẫu của từng đáp án để so sánh
        let extra = '';
        if (q.answered) {
            extra = q.mode === 'PATTERN_TO_MEANING'
                ? `<span class="block text-[11px] opacity-80 mt-0.5 break-words">${esc(o.item.pattern)}</span>`
                : `<span class="block text-[11px] opacity-80 mt-0.5 break-words">${esc(o.item.meaning)}</span>`;
        }
        return `
        <button onclick="answerBunpoQuiz(${i})" ${q.answered ? 'disabled' : ''} class="w-full text-left p-3.5 rounded-2xl border-2 text-sm font-semibold flex items-center justify-between gap-2 transition active:scale-[0.99] ${cls}">
            <span class="min-w-0"><span class="break-words">${esc(o.label)}</span>${extra}</span>
            <span class="shrink-0">${icon}</span>
        </button>`;
    }).join('');

    let after = '';
    if (q.answered) {
        const ok = q.options[q.picked].correct;
        after = `
        <div class="bg-slate-800/70 border ${ok ? 'border-emerald-500/40' : 'border-rose-500/40'} rounded-2xl p-3.5 space-y-2">
            <p class="text-xs font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}">${ok ? 'Chính xác!' : 'Chưa đúng, đáp án là:'}</p>
            <p class="text-sm font-bold text-white break-words">${esc(it.pattern)}</p>
            <p class="text-sm text-emerald-300 leading-snug">${esc(it.meaning)}</p>
            ${it.note ? `<p class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-snug">💡 ${esc(it.note)}</p>` : ''}
            ${q.mode === 'CLOZE' ? '' : `<div class="space-y-2">${renderBunpoExamples(it)}</div>`}
            ${!ok ? '<p class="text-[10px] text-slate-500">Mẫu này đã được đưa lại vào hàng đợi ôn.</p>' : ''}
        </div>
        <button onclick="newBunpoQuestion()" class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95 transition">Câu tiếp theo →</button>`;
    }

    return `
        ${modeChips}
        ${scoreLine}
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-4 space-y-2.5">
            ${head}
            ${prompt}
            ${q.mode === 'CLOZE' && q.answered ? `<button onclick="speakText(${jsArg(q.ex.jp)}, 'ja')" class="text-[11px] text-slate-300 bg-slate-900 border border-slate-700 rounded-full px-3 py-1.5 active:scale-95">🔊 Nghe lại câu</button>` : ''}
        </div>
        <div class="grid grid-cols-1 gap-2">${options}</div>
        ${after}`;
}

// ---------------------------------------------------------------- thống kê Bunpo (tab Cài đặt)
function renderBunpoStats() {
    const el = document.getElementById('stats-bunpo');
    if (!el) return;
    const all = [];
    sortedBunpoCategories().forEach(c => c.items.forEach(it => all.push(it)));
    if (all.length === 0) {
        el.innerHTML = '<p class="text-slate-500">Chưa có dữ liệu Bunpo.</p>';
        return;
    }
    const mastered = all.filter(it => getItemStatus(it) === 'mastered').length;
    const due = all.filter(bunpoIsDue).length;
    const starred = all.filter(isStarred).length;
    const d = peekDay();
    const reviewed = d.bunpoReviewed || 0;
    const qt = d.bunpoQuizTotal || 0;
    const qc = d.bunpoQuizCorrect || 0;

    const rows = bunpoAllLevels().map(l => {
        const list = all.filter(it => it.level === l);
        const m = list.filter(it => getItemStatus(it) === 'mastered').length;
        const pct = list.length ? Math.round((m / list.length) * 100) : 0;
        return `
        <div class="flex items-center gap-2">
            <span class="w-8 shrink-0">${bunpoLevelBadge(l)}</span>
            <div class="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
            <span class="w-14 text-right text-[10px] text-slate-400 shrink-0">${m}/${list.length}</span>
        </div>`;
    }).join('');

    el.innerHTML = `
        <div class="grid grid-cols-4 gap-2 text-center">
            <div class="bg-slate-900/70 rounded-xl py-2 border border-slate-800"><p class="text-sm font-bold text-white">${mastered}/${all.length}</p><p class="text-[9px] text-slate-400">Đã thuộc</p></div>
            <div class="bg-slate-900/70 rounded-xl py-2 border border-slate-800"><p class="text-sm font-bold text-amber-400">${due}</p><p class="text-[9px] text-slate-400">Đến hạn ôn</p></div>
            <div class="bg-slate-900/70 rounded-xl py-2 border border-slate-800"><p class="text-sm font-bold text-white">${starred}</p><p class="text-[9px] text-slate-400">Gắn sao</p></div>
            <div class="bg-slate-900/70 rounded-xl py-2 border border-slate-800"><p class="text-sm font-bold text-white">${reviewed}</p><p class="text-[9px] text-slate-400">Ôn hôm nay</p></div>
        </div>
        <p class="text-[11px] text-slate-400">Trắc nghiệm hôm nay: <b class="text-white">${qt ? `${qc}/${qt} đúng` : 'chưa làm'}</b></p>
        <div class="space-y-1.5">${rows}</div>`;
}
