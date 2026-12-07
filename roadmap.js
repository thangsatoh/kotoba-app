// =====================================================================
// TIẾNG ANH: LỘ TRÌNH 30 NGÀY
// Dữ liệu: data/english/roadmap-30days.json (khai báo trong data/english/index.json)
// Lưu: ngày bắt đầu, ngày đã hoàn thành, kết quả bài tập, sổ lỗi sai (localStorage, có trong sao lưu)
// =====================================================================
const ROAD_KEY = 'kotoba_roadmap_v1';
const ROAD_ICONS = { lesson: '📖', review: '🔁', practice: '🎯', mixed: '🧩', weak: '⚠️', exam: '📝', reflect: '🏁' };
const ROAD_TYPE_LABEL = {
    lesson: 'Bài học', review: 'Ôn tập', practice: 'Luyện nhóm', mixed: 'Đề tổng hợp',
    weak: 'Ôn chủ đề yếu', exam: 'Kiểm tra tổng', reflect: 'Tổng kết'
};

let roadmapState = { start: null, done: {}, rhythm: {}, results: {}, notebook: [], selfRating: {}, exams: [], nextId: 1 };
const roadUi = { view: 'home', day: 1, showAnswers: false, nbFilter: 'open', session: null, timerId: null };

// ---------------------------------------------------------------- lưu / khôi phục
function loadRoadmapState() {
    try {
        const s = JSON.parse(lsGet(ROAD_KEY) || 'null');
        if (s && typeof s === 'object') roadmapState = Object.assign(roadmapState, s);
    } catch (e) { /* bỏ qua */ }
}

function saveRoadmapState() {
    if (!lsSet(ROAD_KEY, JSON.stringify(roadmapState))) showToast('Không lưu được lộ trình (bộ nhớ đầy?)', '⚠️');
}

function restoreRoadmap(obj) {
    if (!obj || typeof obj !== 'object') return;
    roadmapState = Object.assign({ start: null, done: {}, rhythm: {}, results: {}, notebook: [], selfRating: {}, exams: [], nextId: 1 }, obj);
    saveRoadmapState();
    renderRoad();
}

function roadData() {
    return englishData.roadmap && Array.isArray(englishData.roadmap.days) ? englishData.roadmap : null;
}

function onRoadmapData() {
    if (state.activeTab === 'road') renderRoad();
}

function roadDay(n) {
    const d = roadData();
    return d ? d.days.find(x => x.day === n) : null;
}

function roadLessons() {
    const d = roadData();
    return d ? d.days.filter(x => x.type === 'lesson') : [];
}

function roadTopicTitle(id) {
    const d = roadData();
    const t = d && Array.isArray(d.topics) ? d.topics.find(x => x.id === id) : null;
    return t ? t.title : `Chủ đề ${id}`;
}

// ---------------------------------------------------------------- ngày hiện tại
function roadTodayNum() {
    if (!roadmapState.start) return null;
    const s = new Date(`${roadmapState.start}T00:00:00`);
    const t = new Date(`${localDateStr()}T00:00:00`);
    return Math.round((t - s) / DAY_MS) + 1;
}

function startRoadmapToday() {
    roadmapState.start = localDateStr();
    saveRoadmapState();
    showToast('Đã bắt đầu lộ trình 30 ngày. Chúc bạn học tốt!', '🚀');
    renderRoad();
}

function setRoadmapStart(value) {
    if (!value) return;
    roadmapState.start = value;
    saveRoadmapState();
    renderRoad();
}

function resetRoadmapStart() {
    if (!confirm('Đặt lại ngày bắt đầu? Các ngày đã hoàn thành và sổ lỗi sai vẫn được giữ.')) return;
    roadmapState.start = null;
    saveRoadmapState();
    renderRoad();
}

function toggleRhythm(key) {
    const ds = localDateStr();
    const r = roadmapState.rhythm[ds] || {};
    r[key] = !r[key];
    roadmapState.rhythm[ds] = r;
    saveRoadmapState();
    renderRoad();
}

function toggleRoadDone(day) {
    if (roadmapState.done[day]) {
        delete roadmapState.done[day];
    } else {
        roadmapState.done[day] = localDateStr();
        const d = getDay();
        d.roadDayDone = (d.roadDayDone || 0) + 1;
        saveStats();
        showToast(`Hoàn thành Ngày ${day} 🎉`, '✅');
    }
    saveRoadmapState();
    renderRoad();
}

// ---------------------------------------------------------------- chấm bài
function roadNorm(s) {
    return String(s || '')
        .toLowerCase()
        .replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')
        .replace(/\s+/g, ' ')
        .replace(/^[\s"']+|[\s"'.,!?;:]+$/g, '')
        .trim();
}

// "(that)" = có hoặc không; "if/whether" = một trong hai từ
function roadExpand(s) {
    let list = [String(s)];
    const opt = /\(([^()]*)\)/;
    let guard = 0;
    while (list.some(x => opt.test(x)) && guard++ < 6) {
        list = list.flatMap(x => {
            const m = x.match(opt);
            return m ? [x.replace(opt, m[1]), x.replace(opt, '')] : [x];
        });
    }
    let out = list.map(x => x.trim().split(/\s+/));
    out = out.flatMap(tokens => {
        let combos = [[]];
        tokens.forEach(t => {
            const alts = t.includes('/') ? t.split('/') : [t];
            combos = combos.flatMap(c => alts.map(a => c.concat(a))).slice(0, 32);
        });
        return combos.map(c => c.join(' '));
    });
    return [...new Set(out)];
}

function roadMatchFill(val, accepted) {
    const v = roadNorm(val);
    if (accepted.includes('') && (v === '' || v === '-' || v === '∅')) return true;
    if (!v) return false;
    return accepted.some(a => a !== '' && roadNorm(a) === v);
}

function roadMatchTransform(val, accepted) {
    const v = roadNorm(val);
    if (!v) return false;
    return accepted.some(a => roadExpand(a).some(x => roadNorm(x) === v));
}

function roadFilledSentence(ex) {
    if (ex.type === 'transform') return ex.answers[0] || '';
    let i = 0;
    return ex.q.replace(/___(\s*\([^)]*\))?/g, () => {
        const a = (ex.answers[i++] || [''])[0];
        return a;
    }).replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1');
}

function roadBlankCount(ex) {
    return ex.type === 'transform' ? 1 : (ex.q.match(/___/g) || []).length;
}

// ---------------------------------------------------------------- thống kê theo chủ đề / sổ lỗi sai
function roadTopicStats(topic) {
    let attempts = 0, correct = 0;
    const lesson = roadDay(topic);
    (lesson && lesson.exercises ? lesson.exercises : []).forEach((_, idx) => {
        const r = roadmapState.results[`${topic}:${idx}`];
        if (r) { attempts += r.attempts || 0; correct += r.correct || 0; }
    });
    const open = roadmapState.notebook.filter(n => n.topic === topic && !n.resolved).length;
    return { attempts, correct, wrong: attempts - correct, open, accuracy: attempts ? correct / attempts : null };
}

function roadWeakTopics(n = 3) {
    return roadLessons()
        .map(l => ({ id: l.day, s: roadTopicStats(l.day) }))
        .map(x => Object.assign(x, { score: x.s.wrong + 2 * x.s.open }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, n)
        .map(x => x.id);
}

function addToNotebook(entry) {
    const exists = roadmapState.notebook.find(n => n.q === entry.q && !n.resolved);
    if (exists) { exists.wrong = entry.wrong || exists.wrong; exists.count = (exists.count || 1) + 1; return; }
    roadmapState.notebook.unshift(Object.assign({ id: roadmapState.nextId++, reason: '', resolved: false, count: 1, createdAt: Date.now() }, entry));
}

// ---------------------------------------------------------------- phiên làm bài
function roadPool(topics) {
    const out = [];
    roadLessons().forEach(l => {
        if (topics && !topics.includes(l.day)) return;
        (l.exercises || []).forEach((ex, idx) => out.push({ topic: l.day, day: l.day, idx, ex }));
    });
    return out;
}

function roadSample(pool, n) {
    return pool.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, n);
}

function startRoadSession(title, items, opts = {}) {
    if (!items.length) { showToast('Chưa có bài tập cho mục này', '⚠️'); return; }
    stopRoadTimer();
    roadUi.session = {
        title, items, i: 0, results: items.map(() => null), checked: false, finished: false,
        back: opts.back || { view: 'home' }, timed: opts.timedMinutes ? { endsAt: Date.now() + opts.timedMinutes * 60000, minutes: opts.timedMinutes } : null,
        isExam: !!opts.isExam, day: opts.day || null, userVals: items.map(() => null)
    };
    roadUi.view = 'session';
    renderRoad();
    window.scrollTo(0, 0);
    focusRoadInput();
    if (roadUi.session.timed) {
        roadUi.timerId = setInterval(() => {
            const s = roadUi.session;
            if (!s || s.finished) { stopRoadTimer(); return; }
            const left = Math.max(0, s.timed.endsAt - Date.now());
            const el = document.getElementById('road-timer');
            if (el) el.textContent = `⏱ ${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
            if (left <= 0) { stopRoadTimer(); finishRoadSession(true); }
        }, 1000);
    }
}

function focusRoadInput() {
    setTimeout(() => {
        const el = document.querySelector('#road-q-inputs input, #road-q-inputs textarea');
        if (el && !el.disabled) el.focus();
    }, 60);
}

function stopRoadTimer() {
    if (roadUi.timerId) { clearInterval(roadUi.timerId); roadUi.timerId = null; }
}

function startDayExercises(day) {
    const l = roadDay(day);
    const items = (l.exercises || []).map((ex, idx) => ({ topic: day, day, idx, ex }));
    startRoadSession(`Ngày ${day} · ${l.title}`, items, { back: { view: 'day', day }, day });
}

function startDayQuiz(day, scope) {
    const d = roadDay(day);
    let topics = d.topics || [];
    if (scope === 'all') topics = null;
    if (d.type === 'weak') topics = roadWeakTopics(3);
    const pool = roadPool(topics);
    const items = roadSample(pool, d.quiz_size || 20);
    startRoadSession(d.title, items, {
        back: { view: 'day', day }, day,
        timedMinutes: d.timed_minutes || 0, isExam: d.type === 'exam'
    });
}

function retryWrongInSession() {
    const s = roadUi.session;
    const items = s.items.filter((_, i) => s.results[i] === false);
    startRoadSession(`${s.title} · làm lại câu sai`, items, { back: s.back, day: s.day });
}

function exitRoadSession() {
    stopRoadTimer();
    const b = roadUi.session ? roadUi.session.back : { view: 'home' };
    roadUi.session = null;
    roadUi.view = b.view;
    if (b.day) roadUi.day = b.day;
    renderRoad();
    window.scrollTo(0, 0);
}

function collectRoadInputs() {
    return [...document.querySelectorAll('#road-q-inputs input, #road-q-inputs textarea')].map(x => x.value);
}

function checkRoadAnswer() {
    const s = roadUi.session;
    if (!s || s.checked || s.finished) return;
    const item = s.items[s.i];
    const ex = item.ex;
    const vals = collectRoadInputs();
    if (vals.every(v => !v.trim()) && !(ex.answers || []).some(a => Array.isArray(a) && a.includes(''))) {
        showToast('Hãy nhập đáp án trước khi kiểm tra', '✍️');
        return;
    }
    const ok = ex.type === 'transform'
        ? roadMatchTransform(vals[0], ex.answers)
        : ex.answers.every((acc, bi) => roadMatchFill(vals[bi], acc));
    s.results[s.i] = ok;
    s.userVals[s.i] = vals;
    s.checked = true;

    const key = `${item.day}:${item.idx}`;
    const r = roadmapState.results[key] || { attempts: 0, correct: 0 };
    r.attempts++;
    if (ok) r.correct++;
    r.last = ok;
    r.lastAt = Date.now();
    roadmapState.results[key] = r;
    const d = getDay();
    d.roadAnswered = (d.roadAnswered || 0) + 1;
    if (ok) d.roadCorrect = (d.roadCorrect || 0) + 1;
    saveStats();

    if (!ok) {
        addToNotebook({
            q: ex.type === 'transform' ? `${ex.instruction ? ex.instruction + ': ' : ''}${ex.q}` : ex.q,
            wrong: vals.map(v => v.trim() || '(bỏ trống)').join(' / '),
            correct: roadFilledSentence(ex),
            topic: item.topic, day: item.day
        });
    }
    saveRoadmapState();
    renderRoadBody();
}

function nextRoadQuestion() {
    const s = roadUi.session;
    if (!s) return;
    if (s.i + 1 >= s.items.length) { finishRoadSession(false); return; }
    s.i++;
    s.checked = false;
    renderRoadBody();
    focusRoadInput();
}

function finishRoadSession(timeUp) {
    const s = roadUi.session;
    if (!s || s.finished) return;
    stopRoadTimer();
    s.finished = true;
    s.timeUp = !!timeUp;
    // câu chưa làm khi hết giờ tính là sai nhưng không ghi vào sổ
    const answered = s.results.filter(r => r !== null).length;
    const correct = s.results.filter(r => r === true).length;
    s.summary = { answered, correct, total: s.items.length };
    if (s.isExam) {
        roadmapState.exams.push({ date: localDateStr(), correct, total: s.items.length, minutes: s.timed ? s.timed.minutes : null, timeUp: !!timeUp });
        saveRoadmapState();
    }
    renderRoadBody();
}

// ---------------------------------------------------------------- sổ lỗi sai
function openNotebook() {
    roadUi.view = 'notebook';
    renderRoad();
    window.scrollTo(0, 0);
}

function setNbFilter(f) { roadUi.nbFilter = f; renderRoadBody(); }

function updateNotebookReason(id, value) {
    const n = roadmapState.notebook.find(x => x.id === id);
    if (n) { n.reason = value; saveRoadmapState(); }
}

function toggleNotebookResolved(id) {
    const n = roadmapState.notebook.find(x => x.id === id);
    if (n) { n.resolved = !n.resolved; saveRoadmapState(); renderRoadBody(); }
}

function deleteNotebookEntry(id) {
    if (!confirm('Xóa mục này khỏi sổ lỗi sai?')) return;
    roadmapState.notebook = roadmapState.notebook.filter(x => x.id !== id);
    saveRoadmapState();
    renderRoadBody();
}

function addManualNotebook() {
    const q = document.getElementById('nb-new-q').value.trim();
    const wrong = document.getElementById('nb-new-wrong').value.trim();
    const correct = document.getElementById('nb-new-correct').value.trim();
    const reason = document.getElementById('nb-new-reason').value.trim();
    if (!wrong && !q) { showToast('Hãy nhập ít nhất câu bạn đã làm sai', '✍️'); return; }
    roadmapState.notebook.unshift({ id: roadmapState.nextId++, q: q || wrong, wrong: wrong || q, correct, reason, topic: null, day: null, resolved: false, count: 1, createdAt: Date.now(), manual: true });
    saveRoadmapState();
    renderRoadBody();
    showToast('Đã thêm vào sổ lỗi sai', '📒');
}

function exportNotebook() {
    const lines = ['SỔ LỖI SAI', ''];
    roadmapState.notebook.forEach((n, i) => {
        lines.push(`${i + 1}. ${n.resolved ? '[đã nắm] ' : ''}${n.q}`);
        lines.push(`   Bạn làm: ${n.wrong}`);
        lines.push(`   Đáp án đúng: ${n.correct || ''}`);
        lines.push(`   Lý do sai: ${n.reason || ''}`);
        lines.push('');
    });
    downloadTextFile(`so_loi_sai_${localDateStr()}.txt`, lines.join('\n'), 'text/plain');
}

function setSelfRating(topic, v) {
    roadmapState.selfRating[topic] = v;
    saveRoadmapState();
    renderRoadBody();
}

// ---------------------------------------------------------------- điều hướng
function openRoadDay(n) {
    roadUi.view = 'day';
    roadUi.day = n;
    roadUi.showAnswers = false;
    renderRoad();
    window.scrollTo(0, 0);
}

function backRoad() {
    if (roadUi.view === 'session') { exitRoadSession(); return; }
    roadUi.view = 'home';
    renderRoad();
    window.scrollTo(0, 0);
}

function toggleRoadAnswers() {
    roadUi.showAnswers = !roadUi.showAnswers;
    renderRoadBody();
}

// ---------------------------------------------------------------- giao diện: thành phần
function roadBlock(b) {
    switch (b.type) {
        case 'heading':
            return `<h4 class="text-sm font-bold text-sky-300 pt-1">${esc(b.text)}</h4>`;
        case 'text':
            return `<p class="text-sm text-slate-200 leading-relaxed">${esc(b.text)}</p>`;
        case 'tip':
            return `<p class="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 leading-relaxed">💡 <b>Mẹo:</b> ${esc(b.text)}</p>`;
        case 'caution':
            return `<p class="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 leading-relaxed">⚠️ ${esc(b.text)}</p>`;
        case 'list':
            return `<ul class="space-y-1.5">${(b.items || []).map(x => `<li class="text-sm text-slate-200 leading-relaxed flex gap-2"><span class="text-emerald-400">•</span><span>${esc(x)}</span></li>`).join('')}</ul>`;
        case 'table':
            return `<div class="overflow-x-auto -mx-1 px-1"><table class="w-full text-xs border-separate border-spacing-0">
                <thead><tr>${(b.headers || []).map(h => `<th class="text-left font-bold text-slate-300 bg-slate-900/80 px-2.5 py-2 first:rounded-tl-xl last:rounded-tr-xl border-b border-slate-700">${esc(h)}</th>`).join('')}</tr></thead>
                <tbody>${(b.rows || []).map(r => `<tr>${r.map((c, i) => `<td class="px-2.5 py-2 border-b border-slate-800 ${i === 0 ? 'font-semibold text-white' : 'text-slate-300'} align-top">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
            </table></div>`;
        default:
            return '';
    }
}

function roadAccuracyText(topic) {
    const s = roadTopicStats(topic);
    return s.attempts ? `${Math.round(s.accuracy * 100)}% (${s.correct}/${s.attempts})` : 'chưa làm';
}

function renderRoadTopicStats() {
    const rows = roadLessons().map(l => {
        const s = roadTopicStats(l.day);
        const pct = s.attempts ? Math.round(s.accuracy * 100) : 0;
        const rate = roadmapState.selfRating[l.day] || 0;
        const rateBtn = (v, label, cls) => `<button onclick="setSelfRating(${l.day}, ${v})" class="px-2 py-1 rounded-lg text-[10px] font-bold border active:scale-95 ${rate === v ? cls : 'bg-slate-900 text-slate-400 border-slate-700'}">${label}</button>`;
        return `
        <div class="bg-slate-800 border border-slate-700/80 rounded-2xl p-3 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-bold text-white truncate">Ngày ${l.day} · ${esc(l.title)}</p>
                <span class="text-[10px] text-slate-400 shrink-0">${roadAccuracyText(l.day)}${s.open ? ` · <span class="text-rose-400">${s.open} lỗi mở</span>` : ''}</span>
            </div>
            <div class="h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full ${pct >= 80 ? 'bg-emerald-500' : (pct >= 50 ? 'bg-amber-500' : 'bg-rose-500')}" style="width:${pct}%"></div></div>
            <div class="flex items-center gap-1.5">
                <span class="text-[10px] text-slate-500 mr-1">Tự đánh giá:</span>
                ${rateBtn(1, 'Chưa chắc', 'bg-rose-500/20 text-rose-300 border-rose-500/50')}${rateBtn(2, 'Tạm ổn', 'bg-amber-500/20 text-amber-300 border-amber-500/50')}${rateBtn(3, 'Đã chắc', 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50')}
                <button onclick="openRoadDay(${l.day})" class="ml-auto text-[10px] text-sky-300 underline">Xem bài</button>
            </div>
        </div>`;
    }).join('');
    return rows;
}

// ---------------------------------------------------------------- giao diện: màn hình
function renderRoadHome() {
    const data = roadData();
    if (!data) {
        return `<div class="text-center py-8 space-y-2">
            <p class="text-3xl">📆</p>
            <p class="text-sm text-slate-300 font-semibold">Chưa có dữ liệu lộ trình</p>
            <p class="text-[11px] text-slate-500 leading-relaxed px-4">Đặt file <b>roadmap-30days.json</b> vào <b>data/english/</b> và khai báo trong <b>index.json</b> (xem <b>data/README.md</b>), hoặc nhập thẳng một file bên dưới.</p>
        </div>${enImportBox('Nhập file lộ trình (.json / .txt)')}`;
    }
    const today = roadTodayNum();
    const doneCount = Object.keys(roadmapState.done).length;
    const total = data.days.length;
    const openNb = roadmapState.notebook.filter(n => !n.resolved).length;

    let hero;
    if (!roadmapState.start) {
        hero = `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-4 space-y-3">
            <h2 class="text-base font-bold text-white">${esc(data.title || 'Lộ trình 30 ngày')}</h2>
            <p class="text-xs text-slate-400 leading-relaxed">${esc(data.subtitle || '')}</p>
            <button onclick="startRoadmapToday()" class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95 transition">🚀 Bắt đầu hôm nay (Ngày 1)</button>
            <label class="block text-[11px] text-slate-400">Hoặc chọn ngày bắt đầu khác
                <input type="date" onchange="setRoadmapStart(this.value)" class="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500">
            </label>
        </div>`;
    } else {
        const cur = Math.min(Math.max(today, 1), total);
        const label = today < 1 ? `Bắt đầu sau ${1 - today} ngày` : (today > total ? `Đã qua ${total} ngày (bạn đang ở Ngày ${today})` : `Hôm nay là Ngày ${today}/${total}`);
        const d = roadDay(cur);
        hero = `
        <div class="bg-slate-800 border border-sky-500/30 rounded-3xl p-4 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-bold text-white">${esc(label)}</p>
                <button onclick="resetRoadmapStart()" class="text-[10px] text-slate-500 underline shrink-0">Đổi ngày bắt đầu</button>
            </div>
            <div class="h-2 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${Math.round(doneCount / total * 100)}%"></div></div>
            <p class="text-[11px] text-slate-400">Đã hoàn thành ${doneCount}/${total} ngày</p>
            ${d ? `<button onclick="openRoadDay(${cur})" class="w-full py-2.5 rounded-2xl bg-sky-500/15 text-sky-200 border border-sky-500/40 text-xs font-bold active:scale-95">${ROAD_ICONS[d.type] || '📖'} Mở bài hôm nay: ${esc(d.title)}</button>` : ''}
        </div>`;
    }

    // nhịp học hôm nay
    const rh = roadmapState.rhythm[localDateStr()] || {};
    const rhythm = (data.daily_rhythm || []).map(r => `
        <label onclick="event.preventDefault(); toggleRhythm('${esc(r.key)}')" class="flex items-center gap-2.5 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2 cursor-pointer active:scale-[0.99]">
            <span class="w-5 h-5 rounded-md border ${rh[r.key] ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-600'} flex items-center justify-center text-xs font-bold shrink-0">${rh[r.key] ? '✓' : ''}</span>
            <span class="text-xs text-slate-200"><b>${esc(r.minutes)} phút · ${esc(r.title)}</b> — ${esc(r.text)}</span>
        </label>`).join('');

    const grid = data.days.map(d => {
        const done = !!roadmapState.done[d.day];
        const isToday = roadmapState.start && d.day === today;
        return `<button onclick="openRoadDay(${d.day})" class="relative aspect-square rounded-xl border text-center flex flex-col items-center justify-center active:scale-95 transition ${done ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-200'} ${isToday ? 'ring-2 ring-sky-400' : ''}">
            <span class="text-sm font-bold leading-none">${d.day}</span>
            <span class="text-[11px] mt-0.5 leading-none">${done ? '✓' : (ROAD_ICONS[d.type] || '')}</span>
        </button>`;
    }).join('');

    return `
        ${hero}
        ${roadmapState.start ? `<div class="space-y-1.5"><p class="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Nhịp học hôm nay (khoảng 1 tiếng)</p>${rhythm}</div>` : ''}
        <div>
            <p class="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1.5">30 ngày</p>
            <div class="grid grid-cols-6 gap-1.5">${grid}</div>
            <p class="text-[10px] text-slate-500 mt-1.5">📖 bài học · 🔁 ôn · 🎯 luyện nhóm · 🧩 đề tổng hợp · ⚠️ ôn chủ đề yếu · 📝 kiểm tra · 🏁 tổng kết</p>
        </div>
        <div class="grid grid-cols-2 gap-2">
            <button onclick="openNotebook()" class="py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-100 active:scale-95">📒 Sổ lỗi sai${openNb ? ` (${openNb})` : ''}</button>
            <button onclick="roadUi.view='stats'; renderRoad()" class="py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-100 active:scale-95">📊 Thống kê chủ đề</button>
        </div>
        ${enImportBox('Nhập file lộ trình khác (.json / .txt)')}`;
}

function renderRoadDay() {
    const d = roadDay(roadUi.day);
    if (!d) return '<p class="text-center text-sm text-slate-400 py-10">Không tìm thấy ngày này.</p>';
    const done = !!roadmapState.done[d.day];
    const nav = `
        <div class="grid grid-cols-2 gap-2">
            <button onclick="openRoadDay(${Math.max(1, d.day - 1)})" ${d.day <= 1 ? 'disabled' : ''} class="py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 active:scale-95 disabled:opacity-30">← Ngày trước</button>
            <button onclick="openRoadDay(${Math.min(30, d.day + 1)})" ${d.day >= 30 ? 'disabled' : ''} class="py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 active:scale-95 disabled:opacity-30">Ngày sau →</button>
        </div>`;
    const doneBtn = `<button onclick="toggleRoadDone(${d.day})" class="w-full py-3 rounded-2xl ${done ? 'bg-slate-800 text-emerald-300 border border-emerald-500/50' : 'bg-emerald-500 text-slate-950'} text-sm font-bold active:scale-95 transition">${done ? '✓ Đã hoàn thành (bấm để bỏ)' : '✅ Đánh dấu hoàn thành ngày này'}</button>`;
    const head = `
        <div class="space-y-1">
            <div class="flex items-center gap-1.5"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-sky-500/20 text-sky-300 border-sky-500/40">Ngày ${d.day}</span><span class="text-[10px] text-slate-400">${ROAD_ICONS[d.type] || ''} ${esc(ROAD_TYPE_LABEL[d.type] || d.type)}</span></div>
            <h2 class="text-base font-bold text-white leading-snug">${esc(d.title)}</h2>
        </div>`;

    if (d.type === 'lesson') {
        const exs = d.exercises || [];
        const sum = exs.reduce((a, _, idx) => { const r = roadmapState.results[`${d.day}:${idx}`]; return { a: a.a + (r ? r.attempts : 0), c: a.c + (r ? r.correct : 0) }; }, { a: 0, c: 0 });
        const answers = roadUi.showAnswers ? `<div class="space-y-1.5 pt-1">${exs.map((ex, i) => `
            <div class="bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2">
                <p class="text-[11px] text-slate-400">${i + 1}. ${esc(ex.type === 'transform' ? ex.q : ex.q)}</p>
                <p class="text-sm text-emerald-300 font-semibold">${esc(roadFilledSentence(ex))}</p>
            </div>`).join('')}</div>` : '';
        return `${head}
            <div class="space-y-2.5">${(d.blocks || []).map(roadBlock).join('')}</div>
            <div class="bg-slate-800 border border-slate-700/80 rounded-2xl p-3.5 space-y-2.5">
                <div class="flex items-center justify-between"><p class="text-sm font-bold text-white">✍️ Bài tập (${exs.length} câu)</p><span class="text-[10px] text-slate-400">${sum.a ? `Đã làm: ${sum.c}/${sum.a} đúng` : 'Chưa làm'}</span></div>
                <div class="grid grid-cols-2 gap-2">
                    <button onclick="startDayExercises(${d.day})" class="py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-95">▶ Làm bài tập</button>
                    <button onclick="toggleRoadAnswers()" class="py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-300 active:scale-95">${roadUi.showAnswers ? 'Ẩn đáp án' : '👁 Xem đáp án'}</button>
                </div>
                ${answers}
            </div>
            ${doneBtn}${nav}`;
    }

    // các ngày không phải bài học mới
    const topics = d.type === 'weak' ? roadWeakTopics(3) : (d.topics || []);
    const topicChips = d.type === 'reflect' ? '' : topics.length
        ? `<div class="flex flex-wrap gap-1.5">${topics.map(t => `<button onclick="openRoadDay(${t})" class="px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-200 active:scale-95">Ngày ${t} · ${esc(roadTopicTitle(t))}</button>`).join('')}</div>`
        : (d.type === 'weak' ? '<p class="text-xs text-slate-400 leading-relaxed">Chưa có dữ liệu để chọn chủ đề yếu. Hãy làm bài tập các ngày trước (hoặc các đề tổng hợp) rồi quay lại.</p>' : '');
    const pool = roadPool(d.type === 'weak' ? topics : (d.topics || null));
    const size = Math.min(d.quiz_size || 20, pool.length);
    let actions = '';
    if (d.type === 'reflect') {
        const open = roadmapState.notebook.filter(n => !n.resolved).length;
        actions = `
            <p class="text-xs text-slate-300 leading-relaxed">Xem lại sổ lỗi sai (${open} lỗi chưa nắm) và tự đánh giá từng chủ đề bên dưới.</p>
            <button onclick="openNotebook()" class="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-100 active:scale-95">📒 Mở sổ lỗi sai</button>
            <div class="space-y-2">${renderRoadTopicStats()}</div>`;
    } else if (d.type === 'exam') {
        const ex = roadmapState.exams;
        actions = `
            <p class="text-xs text-slate-300 leading-relaxed">${size} câu, ${d.timed_minutes || 40} phút, tính giờ như thi thật. Hết giờ bài sẽ tự nộp.</p>
            <button onclick="startDayQuiz(${d.day}, 'all')" ${size ? '' : 'disabled'} class="w-full py-3 rounded-2xl bg-rose-500 text-white text-sm font-bold active:scale-95 disabled:opacity-40">⏱ Bắt đầu làm bài (${size} câu)</button>
            ${ex.length ? `<p class="text-[11px] text-slate-400">Lần trước: ${ex[ex.length - 1].correct}/${ex[ex.length - 1].total} (${esc(ex[ex.length - 1].date)})</p>` : ''}`;
    } else {
        actions = `
            <button onclick="startDayQuiz(${d.day})" ${size ? '' : 'disabled'} class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95 disabled:opacity-40">▶ Làm bài ôn (${size} câu)</button>
            ${d.mixed_all ? `<button onclick="startDayQuiz(${d.day}, 'all')" class="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-100 active:scale-95">🧩 Bài tổng hợp cả 11 chủ đề</button>` : ''}
            ${d.type === 'mixed' || d.type === 'weak' ? '<p class="text-[11px] text-slate-500">Câu sai sẽ tự được ghi vào sổ lỗi sai. Hiện ngân hàng bài tập có ' + roadPool(null).length + ' câu, bạn có thể thêm bài tập vào file dữ liệu để đề phong phú hơn.</p>' : ''}`;
    }
    return `${head}
        <p class="text-sm text-slate-300 leading-relaxed">${esc(d.summary || '')}</p>
        ${topicChips}
        <div class="space-y-2.5">${actions}</div>
        ${doneBtn}${nav}`;
}

function renderRoadSession() {
    const s = roadUi.session;
    if (!s) return '';
    if (s.finished) {
        const { answered, correct, total } = s.summary;
        const wrongIdx = s.items.map((_, i) => i).filter(i => s.results[i] === false);
        const unanswered = total - answered;
        const wrongList = wrongIdx.map(i => {
            const it = s.items[i];
            return `<div class="bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2 space-y-0.5">
                <p class="text-[11px] text-slate-400">${esc(it.ex.q)}</p>
                <p class="text-xs text-rose-300">Bạn làm: ${esc((s.userVals[i] || []).map(v => v.trim() || '(bỏ trống)').join(' / '))}</p>
                <p class="text-xs text-emerald-300 font-semibold">Đáp án: ${esc(roadFilledSentence(it.ex))}</p></div>`;
        }).join('');
        return `
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-5 space-y-3">
            <p class="text-center text-4xl">${correct === total ? '🏆' : (correct / total >= 0.7 ? '🎉' : '💪')}</p>
            <p class="text-center text-lg font-bold text-white">${correct}/${total} câu đúng</p>
            ${s.timeUp ? '<p class="text-center text-xs text-rose-300">Hết giờ, bài đã tự nộp.</p>' : ''}
            ${unanswered > 0 ? `<p class="text-center text-xs text-slate-400">${unanswered} câu chưa làm.</p>` : ''}
            ${wrongIdx.length ? `<p class="text-xs text-slate-400 text-center">${wrongIdx.length} câu sai đã được ghi vào sổ lỗi sai.</p><div class="space-y-1.5">${wrongList}</div>` : ''}
            <div class="grid grid-cols-2 gap-2 pt-1">
                ${wrongIdx.length ? '<button onclick="retryWrongInSession()" class="py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95">🔁 Làm lại câu sai</button>' : '<span></span>'}
                <button onclick="exitRoadSession()" class="py-2.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold active:scale-95">← Quay lại</button>
            </div>
            ${s.day ? `<button onclick="toggleRoadDone(${s.day}); exitRoadSession()" class="w-full py-2.5 rounded-xl bg-slate-800 border border-emerald-500/40 text-xs font-bold text-emerald-300 active:scale-95">✅ Đánh dấu hoàn thành Ngày ${s.day}</button>` : ''}
        </div>`;
    }

    const item = s.items[s.i];
    const ex = item.ex;
    const checked = s.checked;
    const ok = s.results[s.i];
    let inputs = '';
    if (ex.type === 'transform') {
        const v = (s.userVals[s.i] || [''])[0];
        inputs = `<textarea rows="2" ${checked ? 'disabled' : ''} placeholder="Gõ câu trả lời..." class="w-full bg-slate-900 border ${checked ? (ok ? 'border-emerald-500' : 'border-rose-500') : 'border-slate-700'} rounded-2xl px-4 py-3 text-base text-white focus:outline-none focus:border-emerald-500">${esc(v)}</textarea>`;
    }
    let questionHtml;
    if (ex.type === 'transform') {
        questionHtml = `${ex.instruction ? `<p class="text-[11px] text-sky-300 font-bold">${esc(ex.instruction)}</p>` : ''}<p class="text-base text-white leading-relaxed">${esc(ex.q)}</p>`;
    } else {
        const parts = ex.q.split('___');
        const vals = s.userVals[s.i] || [];
        questionHtml = '<p class="text-base text-white leading-[2.6rem]">' + parts.map((p, bi) => {
            const inp = bi < parts.length - 1
                ? `<input type="text" data-bi="${bi}" value="${esc(vals[bi] || '')}" ${checked ? 'disabled' : ''} autocomplete="off" autocapitalize="off" spellcheck="false" onkeydown="if(event.key==='Enter'){checkRoadAnswer()}" class="inline-block w-28 mx-1 bg-slate-900 border-b-2 ${checked ? (ok ? 'border-emerald-500 text-emerald-300' : 'border-rose-500 text-rose-300') : 'border-emerald-400'} rounded-lg px-2 py-1 text-base text-center focus:outline-none">`
                : '';
            return esc(p) + inp;
        }).join('') + '</p>';
    }
    const feedback = checked ? `
        <div class="rounded-2xl p-3.5 space-y-1 ${ok ? 'bg-emerald-500/10 border border-emerald-500/40' : 'bg-rose-500/10 border border-rose-500/40'}">
            <p class="text-xs font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}">${ok ? '✅ Chính xác!' : '❌ Chưa đúng'}</p>
            ${ok ? '' : `<p class="text-sm text-emerald-300 font-semibold">Đáp án: ${esc(roadFilledSentence(ex))}</p>`}
            ${ex.type === 'fill' && ex.answers.some(a => a.length > 1) ? `<p class="text-[11px] text-slate-400">Cũng chấp nhận: ${esc(ex.answers.map(a => a.map(x => x || '(bỏ trống)').join(' / ')).join(' | '))}</p>` : ''}
            ${!ok ? '<p class="text-[10px] text-slate-500">Đã ghi vào sổ lỗi sai.</p>' : ''}
            ${ex.explain ? `<p class="text-[11px] text-slate-300">${esc(ex.explain)}</p>` : ''}
        </div>
        <button onclick="nextRoadQuestion()" class="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold active:scale-95">${s.i + 1 >= s.items.length ? 'Xem kết quả' : 'Câu tiếp theo →'}</button>`
        : `<button onclick="checkRoadAnswer()" class="w-full py-3 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-sm font-bold active:scale-95">Kiểm tra</button>`;
    return `
        <div class="flex items-center justify-between text-[11px] text-slate-400">
            <span>Câu ${s.i + 1}/${s.items.length} · Chủ đề ${item.topic}</span>
            ${s.timed ? '<span id="road-timer" class="font-bold text-rose-300">⏱ --:--</span>' : `<span>${s.results.filter(r => r === true).length} đúng</span>`}
        </div>
        <div class="h-1 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${Math.round(s.i / s.items.length * 100)}%"></div></div>
        <div class="bg-slate-800 border border-slate-700/80 rounded-3xl p-4 space-y-3">
            <div id="road-q-inputs" class="space-y-2.5">${questionHtml}${inputs}</div>
        </div>
        ${feedback}
        ${s.timed || checked ? '' : `<button onclick="finishRoadSession(false)" class="w-full py-2 text-[11px] text-slate-500 underline">Kết thúc sớm</button>`}`;
}

function renderRoadNotebook() {
    const all = roadmapState.notebook;
    const list = all.filter(n => roadUi.nbFilter === 'all' || (roadUi.nbFilter === 'open' ? !n.resolved : n.resolved));
    const chips = [['open', `Chưa nắm (${all.filter(n => !n.resolved).length})`], ['done', `Đã nắm (${all.filter(n => n.resolved).length})`], ['all', 'Tất cả']]
        .map(([k, l]) => enChip(l, roadUi.nbFilter === k, `setNbFilter('${k}')`)).join('');
    const items = list.map(n => `
        <div class="bg-slate-800 border ${n.resolved ? 'border-emerald-500/30' : 'border-slate-700/80'} rounded-2xl p-3 space-y-1.5">
            <p class="text-xs text-slate-300 leading-snug">${esc(n.q)}</p>
            <p class="text-xs text-rose-300">❌ Bạn làm: ${esc(n.wrong)}${n.count > 1 ? ` <span class="text-slate-500">(sai ${n.count} lần)</span>` : ''}</p>
            <p class="text-xs text-emerald-300 font-semibold">✅ Đáp án: ${esc(n.correct || '(chưa ghi)')}</p>
            <input type="text" value="${esc(n.reason || '')}" onchange="updateNotebookReason(${n.id}, this.value)" placeholder="Lý do sai (một dòng)..." class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 placeholder-slate-600">
            <div class="flex items-center justify-between">
                <span class="text-[10px] text-slate-500">${n.day ? `Ngày ${n.day} · ` : ''}${new Date(n.createdAt).toLocaleDateString('vi-VN')}</span>
                <div class="flex gap-1.5">
                    <button onclick="toggleNotebookResolved(${n.id})" class="px-2.5 py-1 rounded-lg text-[10px] font-bold border active:scale-95 ${n.resolved ? 'bg-slate-900 text-slate-300 border-slate-700' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'}">${n.resolved ? '↺ Mở lại' : '✓ Đã nắm'}</button>
                    <button onclick="deleteNotebookEntry(${n.id})" class="px-2.5 py-1 rounded-lg text-[10px] font-bold border bg-slate-900 text-rose-300 border-slate-700 active:scale-95">🗑</button>
                </div>
            </div>
        </div>`).join('');
    return `
        <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-white">📒 Sổ lỗi sai</h2>
            <button onclick="exportNotebook()" ${all.length ? '' : 'disabled'} class="text-[11px] font-semibold text-slate-300 bg-slate-800 border border-slate-700 rounded-full px-3 py-1.5 active:scale-95 disabled:opacity-40">⬇ Xuất .txt</button>
        </div>
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">${chips}</div>
        <details class="bg-slate-800/60 border border-slate-700/60 rounded-2xl">
            <summary class="px-3.5 py-2.5 text-xs font-bold text-slate-200 cursor-pointer">➕ Thêm lỗi sai thủ công</summary>
            <div class="px-3.5 pb-3.5 space-y-2">
                <input id="nb-new-q" type="text" placeholder="Đề / câu hỏi (không bắt buộc)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500">
                <input id="nb-new-wrong" type="text" placeholder="Câu gốc bạn làm sai" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500">
                <input id="nb-new-correct" type="text" placeholder="Đáp án đúng" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500">
                <input id="nb-new-reason" type="text" placeholder="Lý do sai (một dòng)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500">
                <button onclick="addManualNotebook()" class="w-full py-2 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95">Thêm vào sổ</button>
            </div>
        </details>
        ${items || '<p class="text-center text-sm text-slate-400 py-8">Chưa có mục nào. Câu làm sai trong bài tập sẽ tự vào đây.</p>'}`;
}

function renderRoadToolbar() {
    const tb = document.getElementById('road-toolbar');
    if (!tb) return;
    if (roadUi.view === 'home') { tb.innerHTML = '<h2 class="text-sm font-bold text-white">📆 Lộ trình 30 ngày</h2>'; return; }
    const titles = { day: 'Bài học', session: roadUi.session ? roadUi.session.title : 'Làm bài', notebook: 'Sổ lỗi sai', stats: 'Thống kê chủ đề' };
    tb.innerHTML = `<div class="flex items-center gap-2.5">
        <button onclick="backRoad()" class="shrink-0 w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-90" title="Quay lại">←</button>
        <p class="text-sm font-bold text-white truncate">${esc(titles[roadUi.view] || 'Lộ trình')}</p></div>`;
}

function renderRoadBody() {
    const body = document.getElementById('road-body');
    if (!body) return;
    let html;
    switch (roadUi.view) {
        case 'day': html = renderRoadDay(); break;
        case 'session': html = renderRoadSession(); break;
        case 'notebook': html = renderRoadNotebook(); break;
        case 'stats': html = `<div class="space-y-2">${renderRoadTopicStats() || '<p class="text-center text-sm text-slate-400 py-8">Chưa có dữ liệu.</p>'}</div>`; break;
        default: html = renderRoadHome();
    }
    body.innerHTML = html;
}

function renderRoad() {
    if (state.activeTab !== 'road') return;
    renderRoadToolbar();
    renderRoadBody();
}

// ---------------------------------------------------------------- thống kê (tab Cài đặt)
function renderRoadStats() {
    const el = document.getElementById('stats-road');
    if (!el) return;
    const data = roadData();
    if (!data) { el.innerHTML = '<p class="text-slate-500">Chưa có dữ liệu lộ trình.</p>'; return; }
    const total = data.days.length;
    const done = Object.keys(roadmapState.done).length;
    const open = roadmapState.notebook.filter(n => !n.resolved).length;
    const d = peekDay();
    const today = roadTodayNum();
    el.innerHTML = `
        <div>
            <div class="flex items-center justify-between text-[11px] mb-1"><span class="text-slate-200 font-semibold">${roadmapState.start ? (today >= 1 && today <= total ? `Đang ở Ngày ${today}/${total}` : 'Lộ trình 30 ngày') : 'Chưa bắt đầu lộ trình'}</span><span class="text-slate-400">${done}/${total} ngày xong</span></div>
            <div class="h-1.5 rounded-full bg-slate-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${Math.round(done / total * 100)}%"></div></div>
        </div>
        <p class="text-[11px] text-slate-400">Hôm nay: <b class="text-white">${d.roadAnswered || 0}</b> câu bài tập (${d.roadCorrect || 0} đúng) · Sổ lỗi sai còn <b class="${open ? 'text-rose-300' : 'text-white'}">${open}</b> mục chưa nắm</p>`;
}

// ---------------------------------------------------------------- khởi động
loadRoadmapState();
