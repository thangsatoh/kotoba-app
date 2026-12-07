// =====================================================================
// CẶP TỪ: 自動詞 ↔ 他動詞  và  TỪ TRÁI NGHĨA
// Nguồn dữ liệu: các dòng từ vựng trong data/vocab/*.json có trường
//   transitive*  (tha động đối ứng của term)  hoặc  antonym*  (từ trái nghĩa).
// Mỗi cặp là một thẻ riêng, tiến độ lưu với khóa "pair_tt_..." / "pair_dn_...".
// =====================================================================
const PAIR_KINDS = {
    tutha: { label: '自/他動詞', aLabel: '自動詞', bLabel: '他動詞', aTone: 'sky', bTone: 'amber' },
    doinghia: { label: 'Trái nghĩa', aLabel: 'Từ', bLabel: 'Trái nghĩa', aTone: 'emerald', bTone: 'rose' }
};
const PAIR_TONES = {
    sky: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    amber: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    emerald: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    rose: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
};
const PAIR_PAGE = 50;

let pairList = [];
const pairByKey = new Map();
const pairsUi = {
    view: 'list',            // 'list' | 'study' | 'quiz'
    kind: 'tutha',
    topic: 'ALL',
    status: 'all',
    search: '',
    limit: PAIR_PAGE,
    open: new Set(),
    dir: 'AB',               // chiều học: AB = hiện từ A trước
    queue: [],
    flipped: false,
    studyAll: false
};
const pairsQuiz = { dir: 'AB', streak: 0, correctCount: 0, total: 0, q: null, empty: '' };

// ---------------------------------------------------------------- dựng danh sách cặp từ dữ liệu từ vựng
function pairSide(term, reading, meaning, example, exampleMeaning) {
    return {
        term: term || '',
        reading: reading || '',
        meaning: meaning || '',
        example: example || '',
        example_meaning: exampleMeaning || ''
    };
}

function buildPairs() {
    pairList = [];
    pairByKey.clear();
    const add = (kind, topic, a, b) => {
        if (!a.term || !b.term) return;
        const key = `pair_${kind === 'tutha' ? 'tt' : 'dn'}_${a.term}(${a.reading})_${b.term}`;
        if (pairByKey.has(key)) return; // cùng một cặp xuất hiện nhiều dòng thì chỉ giữ một
        const p = { kind, topic, a, b, key };
        keyCache.set(p, key);
        pairByKey.set(key, p);
        pairList.push(p);
    };
    allItems.forEach(it => {
        if (it.lang !== 'ja') return;
        const a = pairSide(it.term, it.reading, it.meaning, it.example, it.example_meaning);
        if (it.transitive) {
            add('tutha', it.topic, a, pairSide(it.transitive, it.transitive_reading, it.transitive_meaning,
                it.transitive_example, it.transitive_example_meaning));
        }
        if (it.antonym) {
            add('doinghia', it.topic, a, pairSide(it.antonym, it.antonym_reading, it.antonym_meaning,
                it.antonym_example, it.antonym_example_meaning));
        }
    });
    pairsUi.open = new Set([...pairsUi.open].filter(k => pairByKey.has(k)));
    if (state.activeTab === 'pairs') renderPairs();
}

function pairsOfKind() {
    return pairList.filter(p => p.kind === pairsUi.kind);
}

function pairTopics() {
    return [...new Set(pairsOfKind().map(p => p.topic))];
}

function pairMatchesSearch(p) {
    const q = foldText(pairsUi.search).trim();
    if (!q) return true;
    if (p._hay === undefined) {
        p._hay = foldText([p.a.term, p.a.reading, p.a.meaning, p.b.term, p.b.reading, p.b.meaning].join(' '));
    }
    return p._hay.includes(q);
}

function pairMatchesStatus(p) {
    switch (pairsUi.status) {
        case 'unmastered': return getItemStatus(p) !== 'mastered';
        case 'mastered': return getItemStatus(p) === 'mastered';
        case 'starred': return isStarred(p);
        default: return true;
    }
}

function pairVisible(p) {
    if (p.kind !== pairsUi.kind) return false;
    if (pairsUi.topic !== 'ALL' && p.topic !== pairsUi.topic) return false;
    return pairMatchesStatus(p) && pairMatchesSearch(p);
}

function pairIsDue(p) {
    const pr = getProgress(p);
    return !!pr && pr.status !== 'new' && (pr.nextReview || 0) <= Date.now() && getItemStatus(p) !== 'mastered';
}

// ---------------------------------------------------------------- điều hướng & thao tác
function setPairKind(kind) {
    pairsUi.kind = kind;
    pairsUi.topic = 'ALL';
    pairsUi.limit = PAIR_PAGE;
    if (pairsUi.view === 'study') buildPairsQueue();
    renderPairs();
    if (pairsUi.view === 'quiz') newPairsQuestion();
}

function setPairTopic(topic) {
    pairsUi.topic = topic;
    pairsUi.limit = PAIR_PAGE;
    if (pairsUi.view === 'study') buildPairsQueue();
    renderPairs();
    if (pairsUi.view === 'quiz') newPairsQuestion();
}

function setPairStatus(s) {
    pairsUi.status = s;
    pairsUi.limit = PAIR_PAGE;
    renderPairs();
}

function onPairSearch(value) {
    clearTimeout(window.pairSearchTimeout);
    window.pairSearchTimeout = setTimeout(() => {
        pairsUi.search = value;
        pairsUi.limit = PAIR_PAGE;
        renderPairsBody();
    }, 180);
}

function showMorePairs() {
    pairsUi.limit += PAIR_PAGE;
    renderPairsBody();
}

function togglePairOpen(key) {
    if (pairsUi.open.has(key)) pairsUi.open.delete(key); else pairsUi.open.add(key);
    renderPairsBody();
}

function togglePairStar(key) {
    const starred = toggleStarKey(key);
    showToast(starred ? 'Đã gắn sao ⭐' : 'Đã bỏ gắn sao', '⭐');
    renderPairs();
}

function togglePairMastered(key) {
    const p = pairByKey.get(key);
    if (!p) return;
    if (getItemStatus(p) === 'mastered') {
        unmarkMasteredKey(key);
        showToast('Đã đưa về Chưa thuộc', '↩️');
    } else {
        markMasteredKey(key);
        showToast('Đã đánh dấu Đã thuộc ✓', '✅');
    }
    if (pairsUi.view === 'study') {
        pairsUi.queue = pairsUi.queue.filter(x => x !== p);
        pairsUi.flipped = false;
    }
    renderPairs();
}

function backPairs() {
    pairsUi.view = 'list';
    renderPairs();
    window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- thành phần giao diện
function pairBadge(label, tone) {
    return `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded border ${PAIR_TONES[tone]}">${esc(label)}</span>`;
}

function pairChip(label, active, onclick) {
    return `<button onclick="${onclick}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition active:scale-95 ${active ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'bg-slate-800 text-slate-300 border-slate-700'}">${label}</button>`;
}

function pairKindChips() {
    return `<div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${Object.keys(PAIR_KINDS).map(k => {
        const n = pairList.filter(p => p.kind === k).length;
        return pairChip(`${esc(PAIR_KINDS[k].label)} (${n})`, pairsUi.kind === k, `setPairKind('${k}')`);
    }).join('')}</div>`;
}

function pairStatusChips() {
    const defs = [['all', 'Tất cả'], ['unmastered', 'Chưa thuộc'], ['mastered', 'Đã thuộc'], ['starred', '⭐ Gắn sao']];
    return `<div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">${defs.map(([k, l]) =>
        pairChip(l, pairsUi.status === k, `setPairStatus('${k}')`)).join('')}</div>`;
}

function pairTopicSelect() {
    const topics = pairTopics();
    if (topics.length <= 1) return '';
    return `<select onchange="setPairTopic(this.value)" class="w-full bg-slate-800 text-xs text-slate-100 px-3 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-emerald-500">
        <option value="ALL">Mọi chủ đề (${topics.length})</option>
        ${topics.map(t => `<option value="${esc(t)}" ${pairsUi.topic === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
    </select>`;
}

function renderPairSideBox(side, label, tone) {
    return `
    <div class="flex-1 min-w-0 bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
        ${pairBadge(label, tone)}
        <p class="text-base font-bold text-white mt-1 break-words">${esc(side.term)}</p>
        ${side.reading && side.reading !== side.term ? `<p class="text-[10px] text-slate-400 break-words">${esc(side.reading)}</p>` : ''}
        <p class="text-xs text-emerald-300 mt-1 leading-snug break-words">${esc(side.meaning)}</p>
    </div>`;
}

function renderPairExamples(p) {
    const kind = PAIR_KINDS[p.kind];
    const rows = [[p.a, kind.aLabel, kind.aTone], [p.b, kind.bLabel, kind.bTone]]
        .filter(([s]) => s.example)
        .map(([s, label, tone]) => `
        <div class="flex items-start gap-2 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2">
            <div class="flex-1 min-w-0 space-y-0.5">
                ${pairBadge(label, tone)}
                <p class="text-sm text-slate-100 leading-relaxed break-words">${esc(s.example)}</p>
                ${s.example_meaning ? `<p class="text-[11px] text-slate-400 leading-snug">${esc(s.example_meaning)}</p>` : ''}
            </div>
            <button onclick="event.stopPropagation(); speakText(${jsArg(s.example)}, 'ja')" class="shrink-0 w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-sm flex items-center justify-center active:scale-90" title="Nghe câu">🔊</button>
        </div>`).join('');
    return rows || '<p class="text-[11px] text-slate-500 px-1">Chưa có câu ví dụ cho cặp này.</p>';
}

function renderPairCard(p) {
    const kind = PAIR_KINDS[p.kind];
    const open = pairsUi.open.has(p.key);
    const mastered = getItemStatus(p) === 'mastered';
    const starred = isStarred(p);
    return `
    <div data-pkey="${esc(p.key)}" class="bg-slate-800 border ${open ? 'border-emerald-500/40' : 'border-slate-700/80'} rounded-2xl p-3 space-y-2">
        <div onclick="togglePairOpen(${jsArg(p.key)})" class="flex items-stretch gap-1.5 cursor-pointer">
            ${renderPairSideBox(p.a, kind.aLabel, kind.aTone)}
            <div class="self-center text-slate-500 text-sm shrink-0">⇄</div>
            ${renderPairSideBox(p.b, kind.bLabel, kind.bTone)}
        </div>
        <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] text-slate-500 truncate">${esc(p.topic)}${mastered ? ' · <span class="text-emerald-400 font-bold">✓ Đã thuộc</span>' : ''}${pairIsDue(p) ? ' · <span class="text-amber-400 font-bold">⏰ Đến hạn ôn</span>' : ''}</span>
            <div class="flex items-center gap-1.5 shrink-0">
                <button onclick="togglePairStar(${jsArg(p.key)})" class="w-8 h-8 rounded-lg ${starred ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} flex items-center justify-center text-sm active:scale-90" title="Gắn sao">${starred ? '⭐' : '☆'}</button>
                <button onclick="togglePairMastered(${jsArg(p.key)})" class="w-8 h-8 rounded-lg ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-400'} flex items-center justify-center text-sm font-bold active:scale-90" title="Đánh dấu đã thuộc">✓</button>
            </div>
        </div>
        ${open ? `<div class="space-y-2">${renderPairExamples(p)}</div>` : ''}
    </div>`;
}

// ---------------------------------------------------------------- khung chính
function renderPairsToolbar() {
    const tb = document.getElementById('pairs-toolbar');
    const searchWrap = document.getElementById('pairs-search-wrap');
    if (!tb) return;
    searchWrap.classList.toggle('hidden', pairsUi.view !== 'list');
    const kind = PAIR_KINDS[pairsUi.kind];

    if (pairsUi.view === 'list') {
        const visible = pairList.filter(pairVisible).length;
        tb.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-bold text-white">🔁 Cặp từ</h2>
                <span class="text-[11px] text-slate-500">${visible} cặp</span>
            </div>
            ${pairKindChips()}
            ${pairTopicSelect()}
            ${pairStatusChips()}
            <div class="grid grid-cols-2 gap-2">
                <button onclick="startPairsStudy()" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500 text-slate-950 border-emerald-500 transition active:scale-95">🎴 Học thẻ</button>
                <button onclick="startPairsQuiz()" class="py-2.5 rounded-xl text-[11px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/50 transition active:scale-95">📝 Trắc nghiệm</button>
            </div>`;
        return;
    }

    const back = `<button onclick="backPairs()" class="shrink-0 w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-90" title="Quay lại">←</button>`;
    const title = `<div class="min-w-0"><p class="text-sm font-bold text-white truncate">${pairsUi.view === 'quiz' ? '📝 Trắc nghiệm' : '🎴 Học thẻ'} · ${esc(kind.label)}</p><p class="text-[11px] text-slate-400 truncate">${pairsUi.topic === 'ALL' ? 'Mọi chủ đề' : esc(pairsUi.topic)}</p></div>`;
    const dirChips = (cur, fn) => `<div class="flex gap-1.5">${[['AB', `${kind.aLabel} ➔ ${kind.bLabel}`], ['BA', `${kind.bLabel} ➔ ${kind.aLabel}`]]
        .map(([d, l]) => pairChip(esc(l), cur === d, `${fn}('${d}')`)).join('')}</div>`;
    tb.innerHTML = `<div class="flex items-center gap-2.5">${back}${title}</div>
        ${pairKindChips()}
        ${pairsUi.view === 'quiz' ? dirChips(pairsQuiz.dir, 'setPairsQuizDir') : dirChips(pairsUi.dir, 'setPairsStudyDir')}`;
}

function renderPairsListBody() {
    if (pairList.length === 0) {
        return `<div class="text-center py-10 space-y-2">
            <p class="text-3xl">🔁</p>
            <p class="text-sm text-slate-300 font-semibold">Chưa có dữ liệu cặp từ</p>
            <p class="text-[11px] text-slate-500 leading-relaxed px-4">Thêm các trường <b>transitive…</b> (tự/tha động) hoặc <b>antonym…</b> (trái nghĩa) vào các dòng từ vựng trong thư mục <b>data/vocab/</b>. Xem <b>data/README.md</b>.</p>
        </div>`;
    }
    const items = pairList.filter(pairVisible);
    if (items.length === 0) {
        return '<p class="text-center text-sm text-slate-400 py-10">Không có cặp nào khớp bộ lọc hiện tại.</p>';
    }
    const shown = items.slice(0, pairsUi.limit).map(renderPairCard).join('');
    const more = items.length > pairsUi.limit
        ? `<button onclick="showMorePairs()" class="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 active:scale-95">Hiện thêm (${items.length - pairsUi.limit} cặp nữa)</button>` : '';

    // Số từ trong cùng chủ đề nhưng chưa có cặp
    const topics = new Set(pairsOfKind().map(p => p.topic));
    const missing = allItems.filter(it => it.lang === 'ja' && topics.has(it.topic)
        && (pairsUi.topic === 'ALL' || it.topic === pairsUi.topic)
        && !(pairsUi.kind === 'tutha' ? it.transitive : it.antonym)).length;
    const note = missing > 0
        ? `<p class="text-[10px] text-slate-500 text-center px-3 leading-relaxed">Còn ${missing} từ trong các chủ đề này chưa có cặp nên không hiện ở đây (vẫn học được ở tab Thẻ Học).</p>` : '';
    return shown + more + note;
}

function renderPairsBody() {
    const body = document.getElementById('pairs-body');
    if (!body) return;
    if (pairsUi.view === 'quiz') body.innerHTML = renderPairsQuizBody();
    else if (pairsUi.view === 'study') body.innerHTML = renderPairsStudyBody();
    else body.innerHTML = renderPairsListBody();
}

function renderPairs() {
    if (state.activeTab !== 'pairs') return;
    renderPairsToolbar();
    renderPairsBody();
}

// ---------------------------------------------------------------- học thẻ SRS
function buildPairsQueue() {
    const items = pairsOfKind().filter(p => pairsUi.topic === 'ALL' || p.topic === pairsUi.topic);
    const now = Date.now();
    const due = [], fresh = [], rest = [];
    items.forEach(p => {
        const pr = getProgress(p);
        if (!pr || pr.status === 'new') fresh.push(p);
        else if ((pr.nextReview || 0) <= now && getItemStatus(p) !== 'mastered') due.push(p);
        else rest.push(p);
    });
    due.sort((a, b) => getProgress(a).nextReview - getProgress(b).nextReview);
    pairsUi.queue = pairsUi.studyAll ? [...due, ...fresh, ...rest] : [...due, ...fresh];
}

function startPairsStudy(studyAll = false) {
    pairsUi.view = 'study';
    pairsUi.studyAll = studyAll;
    pairsUi.flipped = false;
    buildPairsQueue();
    renderPairs();
    window.scrollTo(0, 0);
}

function setPairsStudyDir(d) {
    pairsUi.dir = d;
    pairsUi.flipped = false;
    renderPairs();
}

function pairsFlip() {
    if (pairsUi.queue.length === 0) return;
    pairsUi.flipped = !pairsUi.flipped;
    renderPairsBody();
}

function ratePairsCard(rating) {
    if (pairsUi.queue.length === 0 || !pairsUi.flipped) return;
    const p = pairsUi.queue.shift();
    const res = applyRating(p, rating);
    const day = getDay();
    day.pairReviewed = (day.pairReviewed || 0) + 1;
    saveStats();
    if (rating === 'again') {
        pairsUi.queue.splice(Math.min(2, pairsUi.queue.length), 0, p);
    } else if (rating === 'hard') {
        pairsUi.queue.push(p);
    } else if (res.status === 'mastered') {
        showToast(`Đã thuộc ✓ Ôn lại sau ${formatInterval(res.nextReview - Date.now())}`, '✅');
    }
    pairsUi.flipped = false;
    renderPairsBody();
}

function pairsNextDueMessage() {
    const now = Date.now();
    let next = Infinity;
    pairsOfKind().filter(p => pairsUi.topic === 'ALL' || p.topic === pairsUi.topic).forEach(p => {
        const pr = getProgress(p);
        if (pr && pr.status === 'learning' && pr.nextReview > now) next = Math.min(next, pr.nextReview);
    });
    return next === Infinity
        ? 'Bạn đã học xong các cặp trong mục này.'
        : `Cặp tiếp theo đến hạn ôn sau khoảng ${formatInterval(next - now)}.`;
}

function renderPairsStudyBody() {
    const q = pairsUi.queue;
    const kind = PAIR_KINDS[pairsUi.kind];
    if (q.length === 0) {
        return `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-6 text-center space-y-3">
            <p class="text-4xl">🎉</p>
            <p class="text-base font-bold text-white">Hết cặp cần ôn lúc này</p>
            <p class="text-xs text-slate-400 leading-relaxed">${esc(pairsNextDueMessage())}</p>
            <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="startPairsStudy(true)" class="py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95">🔁 Ôn lại tất cả</button>
                <button onclick="backPairs()" class="py-2.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold active:scale-95">← Về danh sách</button>
            </div>
        </div>`;
    }

    const p = q[0];
    const frontIsA = pairsUi.dir === 'AB';
    const front = frontIsA ? p.a : p.b;
    const other = frontIsA ? p.b : p.a;
    const frontLabel = frontIsA ? kind.aLabel : kind.bLabel;
    const frontTone = frontIsA ? kind.aTone : kind.bTone;
    const otherLabel = frontIsA ? kind.bLabel : kind.aLabel;
    const otherTone = frontIsA ? kind.bTone : kind.aTone;
    const starred = isStarred(p);
    const mastered = getItemStatus(p) === 'mastered';
    const topRow = `
        <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-1.5">${pairBadge(frontLabel, frontTone)}</div>
            <div class="flex items-center gap-1.5">
                <button onclick="event.stopPropagation(); togglePairStar(${jsArg(p.key)})" class="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 text-base flex items-center justify-center active:scale-90" title="Gắn sao">${starred ? '⭐' : '☆'}</button>
                <button onclick="event.stopPropagation(); togglePairMastered(${jsArg(p.key)})" class="h-9 px-3 rounded-full ${mastered ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border border-slate-700 text-slate-300'} text-xs font-bold active:scale-90">${mastered ? '✓ Đã thuộc' : '✓ Thuộc'}</button>
            </div>
        </div>`;

    if (!pairsUi.flipped) {
        return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} cặp</p>
        <div onclick="pairsFlip()" class="bg-slate-800 border border-slate-700/80 rounded-3xl p-5 min-h-[300px] flex flex-col cursor-pointer active:scale-[0.99] transition">
            ${topRow}
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-2 px-2">
                <p class="text-4xl font-bold text-white break-words leading-snug">${esc(front.term)}</p>
                ${state.showFurigana && front.reading ? `<p class="text-sm text-slate-400">${esc(front.reading)}</p>` : ''}
                <p class="text-sm text-emerald-300 mt-1">${esc(front.meaning)}</p>
                <p class="text-[11px] text-slate-500 mt-3">Nhớ ${esc(otherLabel)} đối ứng là từ nào?</p>
            </div>
            <p class="text-[11px] text-slate-500 text-center">Chạm để xem đáp án</p>
        </div>`;
    }

    const now = Date.now();
    const prev = getProgress(p);
    const hint = r => formatInterval(calcSrs(prev, r, now).nextReview - now);
    const btn = (r, label, cls) => `
        <button onclick="ratePairsCard('${r}')" class="flex flex-col items-center py-2.5 rounded-2xl border ${cls} active:scale-95 transition">
            <span class="text-xs font-bold">${label}</span>
            <span class="text-[10px] opacity-80 mt-0.5">${hint(r)}</span>
        </button>`;

    return `
        <p class="text-[11px] text-slate-500">Còn lại: ${q.length} cặp</p>
        <div onclick="pairsFlip()" class="bg-slate-800 border border-emerald-500/30 rounded-3xl p-5 space-y-3 cursor-pointer">
            ${topRow}
            <div class="flex items-stretch gap-1.5">
                ${renderPairSideBox(front, frontLabel, frontTone)}
                <div class="self-center text-slate-500 text-sm shrink-0">⇄</div>
                <div class="flex-1 min-w-0 bg-emerald-500/10 border border-emerald-500/40 rounded-xl p-2.5">
                    ${pairBadge(otherLabel, otherTone)}
                    <p class="text-xl font-bold text-white mt-1 break-words">${esc(other.term)}</p>
                    ${other.reading && other.reading !== other.term ? `<p class="text-[11px] text-slate-300 break-words">${esc(other.reading)}</p>` : ''}
                    <p class="text-xs text-emerald-300 mt-1 leading-snug break-words">${esc(other.meaning)}</p>
                </div>
            </div>
            <div class="space-y-2">${renderPairExamples(p)}</div>
        </div>
        <div class="grid grid-cols-4 gap-2">
            ${btn('again', 'Quên', 'bg-rose-500/15 text-rose-300 border-rose-500/40')}
            ${btn('hard', 'Khó', 'bg-amber-500/15 text-amber-300 border-amber-500/40')}
            ${btn('good', 'Nhớ', 'bg-sky-500/15 text-sky-300 border-sky-500/40')}
            ${btn('easy', 'Dễ', 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40')}
        </div>`;
}

// ---------------------------------------------------------------- trắc nghiệm
function pairKanji(s) {
    return [...String(s)].filter(ch => /[\u4e00-\u9fff]/.test(ch));
}

function pairsQuizPool() {
    return pairsOfKind().filter(p => pairsUi.topic === 'ALL' || p.topic === pairsUi.topic);
}

function startPairsQuiz() {
    pairsUi.view = 'quiz';
    pairsQuiz.streak = 0;
    pairsQuiz.correctCount = 0;
    pairsQuiz.total = 0;
    renderPairsToolbar();
    newPairsQuestion();
    window.scrollTo(0, 0);
}

function setPairsQuizDir(d) {
    pairsQuiz.dir = d;
    renderPairsToolbar();
    newPairsQuestion();
}

function newPairsQuestion() {
    const prevPair = pairsQuiz.q && pairsQuiz.q.pair;
    pairsQuiz.q = null;
    pairsQuiz.empty = '';
    const pool = pairsQuizPool();
    if (pool.length < 2) {
        pairsQuiz.empty = 'Cần ít nhất 2 cặp trong mục này để làm trắc nghiệm.';
        renderPairsBody();
        return;
    }
    // Ưu tiên cặp hay sai hoặc đến hạn ôn
    const weak = pool.filter(p => { const pr = getProgress(p); return pr && pr.status !== 'new' && ((pr.lapses || 0) > 0 || pairIsDue(p)); });
    let cand = (weak.length && Math.random() < 0.4) ? weak : pool;
    const last = prevPair;
    cand = cand.filter(p => p !== last);
    if (!cand.length) cand = pool.filter(p => p !== last);
    if (!cand.length) cand = pool;
    const p = cand[Math.floor(Math.random() * cand.length)];

    const ab = pairsQuiz.dir === 'AB';
    const prompt = ab ? p.a : p.b;
    const answer = ab ? p.b : p.a;

    // các đáp án hợp lệ khác của cùng từ đề (ví dụ một từ có 2 cặp) không được làm đáp án nhiễu
    const validTerms = new Set([answer.term]);
    pool.forEach(x => { const s = ab ? x.a : x.b; if (s.term === prompt.term) validTerms.add((ab ? x.b : x.a).term); });

    const scored = [];
    const seenTerms = new Set();
    pool.forEach(x => {
        if (x === p) return;
        const side = ab ? x.b : x.a;
        if (validTerms.has(side.term) || seenTerms.has(side.term) || side.term === prompt.term) return;
        seenTerms.add(side.term);
        let s = Math.random() * 2;
        if (x.topic === p.topic) s += 2;
        if (side.term.slice(-1) === answer.term.slice(-1)) s += 2;
        if (pairKanji(answer.term).some(k => side.term.includes(k))) s += 2;
        if (Math.abs(side.term.length - answer.term.length) <= 1) s += 1;
        scored.push([s, x, side]);
    });
    scored.sort((a, b) => b[0] - a[0]);
    const distractors = scored.slice(0, 3);
    if (distractors.length < 1) {
        pairsQuiz.empty = 'Không đủ đáp án nhiễu khác nhau. Hãy thêm cặp từ.';
        renderPairsBody();
        return;
    }
    const options = [{ pair: p, side: answer, correct: true }]
        .concat(distractors.map(([, x, side]) => ({ pair: x, side, correct: false })))
        .map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    pairsQuiz.q = { pair: p, prompt, answer, options, answered: false, picked: -1 };
    renderPairsBody();
}

function answerPairsQuiz(idx) {
    const q = pairsQuiz.q;
    if (!q || q.answered) return;
    q.answered = true;
    q.picked = idx;
    const ok = !!q.options[idx].correct;
    pairsQuiz.total++;
    if (ok) { pairsQuiz.streak++; pairsQuiz.correctCount++; } else { pairsQuiz.streak = 0; }
    recordQuiz(ok);
    const day = getDay();
    day.pairQuizTotal = (day.pairQuizTotal || 0) + 1;
    if (ok) day.pairQuizCorrect = (day.pairQuizCorrect || 0) + 1;
    saveStats();
    if (!ok) penalizeLapse(q.pair);
    renderPairsBody();
    speakText(q.answer.term, 'ja');
}

function renderPairsQuizBody() {
    const q = pairsQuiz.q;
    const kind = PAIR_KINDS[pairsUi.kind];
    const score = `<div class="flex items-center justify-between text-[11px] text-slate-400"><span>🔥 Chuỗi đúng: <b class="text-white">${pairsQuiz.streak}</b></span><span>Đúng ${pairsQuiz.correctCount}/${pairsQuiz.total}</span></div>`;
    if (!q) {
        return `${score}<p class="text-center text-sm text-slate-400 py-10 px-3 leading-relaxed">${esc(pairsQuiz.empty || 'Đang tạo câu hỏi...')}</p>`;
    }
    const ab = pairsQuiz.dir === 'AB';
    const promptLabel = ab ? kind.aLabel : kind.bLabel;
    const promptTone = ab ? kind.aTone : kind.bTone;
    const askLabel = ab ? kind.bLabel : kind.aLabel;

    const options = q.options.map((o, i) => {
        let cls = 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100';
        let icon = '';
        if (q.answered) {
            if (o.correct) { cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-300'; icon = '✅'; }
            else if (i === q.picked) { cls = 'bg-rose-500/20 border-rose-500 text-rose-300'; icon = '❌'; }
            else cls = 'bg-slate-800/60 border-slate-700/60 text-slate-400';
        }
        const extra = q.answered
            ? `<span class="block text-[11px] opacity-80 mt-0.5 break-words">${esc(o.side.reading ? o.side.reading + ' · ' : '')}${esc(o.side.meaning)}</span>` : '';
        return `
        <button onclick="answerPairsQuiz(${i})" ${q.answered ? 'disabled' : ''} class="w-full text-left p-3.5 rounded-2xl border-2 text-base font-bold flex items-center justify-between gap-2 transition active:scale-[0.99] ${cls}">
            <span class="min-w-0"><span class="break-words">${esc(o.side.term)}</span>${extra}</span>
            <span class="shrink-0">${icon}</span>
        </button>`;
    }).join('');

    let after = '';
    if (q.answered) {
        const ok = q.options[q.picked].correct;
        after = `
        <div class="bg-slate-800/70 border ${ok ? 'border-emerald-500/40' : 'border-rose-500/40'} rounded-2xl p-3.5 space-y-2">
            <p class="text-xs font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}">${ok ? 'Chính xác!' : 'Chưa đúng, đáp án là:'}</p>
            <div class="flex items-stretch gap-1.5">
                ${renderPairSideBox(q.pair.a, kind.aLabel, kind.aTone)}
                <div class="self-center text-slate-500 text-sm shrink-0">⇄</div>
                ${renderPairSideBox(q.pair.b, kind.bLabel, kind.bTone)}
            </div>
            <div class="space-y-2">${renderPairExamples(q.pair)}</div>
            ${!ok ? '<p class="text-[10px] text-slate-500">Cặp này đã được đưa lại vào hàng đợi ôn.</p>' : ''}
        </div>
        <button onclick="newPairsQuestion()" class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95 transition">Câu tiếp theo →</button>`;
    }

    return `
        ${score}
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-4 space-y-2 text-center">
            <div class="flex justify-center">${pairBadge(promptLabel, promptTone)}</div>
            <p class="text-3xl font-bold text-white break-words leading-snug">${esc(q.prompt.term)}</p>
            ${state.showFurigana && q.prompt.reading ? `<p class="text-sm text-slate-400">${esc(q.prompt.reading)}</p>` : ''}
            <p class="text-sm text-emerald-300">${esc(q.prompt.meaning)}</p>
            <p class="text-[11px] text-slate-400 pt-1">Chọn ${esc(askLabel)} đối ứng</p>
        </div>
        <div class="grid grid-cols-1 gap-2">${options}</div>
        ${after}`;
}

// ---------------------------------------------------------------- thống kê (tab Cài đặt)
function renderPairsStats() {
    const el = document.getElementById('stats-pairs');
    if (!el) return;
    if (pairList.length === 0) {
        el.innerHTML = '<p class="text-slate-500">Chưa có dữ liệu cặp từ.</p>';
        return;
    }
    const d = peekDay();
    const rows = Object.keys(PAIR_KINDS).map(k => {
        const list = pairList.filter(p => p.kind === k);
        const m = list.filter(p => getItemStatus(p) === 'mastered').length;
        const due = list.filter(pairIsDue).length;
        const pct = list.length ? Math.round((m / list.length) * 100) : 0;
        return `
        <div>
            <div class="flex items-center justify-between text-[11px] mb-1"><span class="text-slate-200 font-semibold">${esc(PAIR_KINDS[k].label)}</span><span class="text-slate-400">${m}/${list.length} đã thuộc${due ? ` · <span class="text-amber-400">${due} đến hạn</span>` : ''}</span></div>
            <div class="h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
        </div>`;
    }).join('');
    const qt = d.pairQuizTotal || 0;
    el.innerHTML = `${rows}<p class="text-[11px] text-slate-400">Hôm nay: <b class="text-white">${d.pairReviewed || 0}</b> lượt ôn · trắc nghiệm <b class="text-white">${qt ? `${d.pairQuizCorrect || 0}/${qt} đúng` : 'chưa làm'}</b></p>`;
}
