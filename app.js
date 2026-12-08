        // =========================================================================
        // 1. DỮ LIỆU DỰ PHÒNG KHI CHƯA CÓ FILE vocab_data.json TRÊN SERVER
        // =========================================================================
        const FALLBACK_DATA = [
            {
                id: 1,
                lang: 'ja',
                topic: 'IT_Comtor',
                term: '仕様書',
                reading: 'しようしょ',
                meaning: 'Tài liệu đặc tả kỹ thuật (Specification)',
                level: 'N2',
                example: '仕様書を確認してから開発を始めます。',
                example_meaning: 'Xác nhận tài liệu đặc tả rồi mới bắt đầu phát triển.',
                note: 'Từ cực kỳ phổ biến trong dự án phần mềm Nhật Bản.'
            },
            {
                id: 2,
                lang: 'ja',
                topic: 'IT_Comtor',
                term: '実装',
                reading: 'じっそう',
                meaning: 'Triển khai / Cài đặt tính năng (Implement)',
                level: 'N2',
                example: '新しい認証機能をシステムに実装しました。',
                example_meaning: 'Tôi đã triển khai tính năng xác thực mới vào hệ thống.',
                note: 'Dùng khi lập trình viên bắt tay vào code tính năng.'
            },
            {
                id: 3,
                lang: 'ja',
                topic: 'IT_Comtor',
                term: '要件定義',
                reading: 'ようけんていぎ',
                meaning: 'Xác định yêu cầu hệ thống (Requirement Definition)',
                level: 'N1',
                example: '顧客と打ち合わせをして要件定義を進める。',
                example_meaning: 'Họp với khách hàng để xúc tiến việc xác định yêu cầu.',
                note: 'Giai đoạn thượng nguồn (上流工程) của dự án.'
            },
            {
                id: 4,
                lang: 'ja',
                topic: 'Business',
                term: '納期',
                reading: 'のうき',
                meaning: 'Thời hạn giao hàng / Deadline bàn giao sản phẩm',
                level: 'N2',
                example: '納期に間に合うようにスケジュールを調整する。',
                example_meaning: 'Điều chỉnh lịch trình để kịp thời hạn bàn giao.',
                note: ''
            },
            {
                id: 5,
                lang: 'ja',
                topic: 'Business',
                term: '懸念',
                reading: 'けねん',
                meaning: 'Mối lo ngại / Quan ngại rủi ro',
                level: 'N1',
                example: 'セキュリティ上の懸念が残っています。',
                example_meaning: 'Vẫn còn tồn tại những lo ngại về mặt bảo mật.',
                note: ''
            },
            {
                id: 101,
                lang: 'en',
                topic: 'Tech_IT',
                term: 'Implementation',
                reading: '/ˌɪmplɪmenˈteɪʃn/',
                meaning: 'Sự triển khai, thực thi kế hoạch hoặc hệ thống phần mềm',
                level: 'B2',
                example: 'The implementation of the new API took two weeks.',
                example_meaning: 'Việc triển khai API mới mất hai tuần.',
                note: 'Tương đương với từ 実装 (じっそう) trong tiếng Nhật.'
            },
            {
                id: 102,
                lang: 'en',
                topic: 'Finance',
                term: 'Liquidity',
                reading: '/lɪˈkwɪdəti/',
                meaning: 'Tính thanh khoản (khả năng chuyển đổi thành tiền mặt nhanh)',
                level: 'C1',
                example: 'High liquidity allows assets to be sold quickly without affecting price.',
                example_meaning: 'Tính thanh khoản cao cho phép tài sản được bán nhanh mà không ảnh hưởng giá.',
                note: ''
            },
            {
                id: 103,
                lang: 'en',
                topic: 'Tech_IT',
                term: 'Scalability',
                reading: '/ˌskeɪləˈbɪləti/',
                meaning: 'Khả năng mở rộng quy mô hệ thống khi lượng truy cập tăng',
                level: 'B2',
                example: 'Cloud architecture ensures seamless scalability.',
                example_meaning: 'Kiến trúc đám mây đảm bảo khả năng mở rộng mượt mà.',
                note: ''
            }
        ];

        // =========================================================================
        // 2. QUẢN LÝ TRẠNG THÁI & LƯU TRỮ TÁCH BIỆT DỮ LIỆU - TIẾN ĐỘ
        // =========================================================================
        const VOCAB_CACHE_KEY = 'kotoba_lexicon_cached_items_v2';
        const PROGRESS_KEY = 'kotoba_lexicon_srs_progress_v2';
        const PREFS_KEY = 'kotoba_lexicon_prefs_v2';

        // ===================== HẰNG SỐ MỚI =====================
        const STATS_KEY = 'kotoba_lexicon_stats_v1';
        const BACKUP_KEY = 'kotoba_lexicon_last_backup_v1';
        const SNOOZE_KEY = 'kotoba_lexicon_backup_snooze_v1';
        const SCHEMA_KEY = 'kotoba_lexicon_schema_version';
        const SCHEMA_VERSION = 3;
        const DAY_MS = 86400000;
        const MASTERED_DAYS = 21; // khoảng cách ôn >= 21 ngày được tính là "Đã thuộc"
        let statsData = { days: {}, goal: 20 };
        let deferredInstallPrompt = null;
        const searchCache = new WeakMap();
        const QUIZ_MODES = [
            { id: 'WORD_TO_MEANING', label: 'Từ ➔ Việt' },
            { id: 'MEANING_TO_WORD', label: 'Việt ➔ Từ' },
            { id: 'LISTEN_TO_MEANING', label: '🎧 Nghe ➔ Việt' },
            { id: 'TYPE_WORD', label: '⌨️ Gõ từ' }
        ];

        // ===================== TIỆN ÍCH AN TOÀN =====================
        function esc(s) {
            return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => (
                { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
            ));
        }

        // Dùng để nhúng chuỗi vào thuộc tính onclick="..." một cách an toàn
        function jsArg(s) {
            return esc(JSON.stringify(String(s === undefined || s === null ? '' : s)));
        }

        // ===== Dọn kho từ vựng lưu trên máy (các từ nhập tay) =====
        function populateLocalTopics() {
            const sel = document.getElementById('local-topic-select');
            if (!sel) return;
            const counts = new Map();
            allItems.forEach(i => {
                const k = `${i.lang === 'en' ? 'EN' : 'JA'} · ${i.topic}`;
                counts.set(k, { topic: i.topic, n: (counts.get(k) ? counts.get(k).n : 0) + 1 });
            });
            sel.innerHTML = '';
            [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([label, v]) => {
                const o = document.createElement('option');
                o.value = v.topic;
                o.textContent = `${label} (${v.n} từ)`;
                sel.appendChild(o);
            });
        }

        function removeLocalTopic() {
            const sel = document.getElementById('local-topic-select');
            if (!sel || !sel.value) return;
            const topic = sel.value;
            const n = allItems.filter(i => i.topic === topic).length;
            if (!confirm(`Xóa chủ đề "${topic}" (${n} từ) khỏi kho từ trên máy?\nTiến độ học của các từ khác không bị ảnh hưởng.`)) return;
            allItems = allItems.filter(i => i.topic !== topic);
            if (allItems.length === 0) allItems = FALLBACK_DATA.map((item, i) => normalizeItem(item, i));
            saveVocabCache();
            refreshAllViews();
            populateLocalTopics();
            showToast(`Đã xóa chủ đề "${topic}"`, '🧹');
        }

        function clearLocalVocab() {
            if (!confirm('Xóa TOÀN BỘ kho từ vựng trên máy?\nTiến độ học vẫn được giữ. Nếu web đọc được thư mục data/vocab/ thì kho từ sẽ được nạp lại từ đó.')) return;
            try { localStorage.removeItem(VOCAB_CACHE_KEY); } catch (e) { /* bỏ qua */ }
            allItems = FALLBACK_DATA.map((item, i) => normalizeItem(item, i));
            refreshAllViews();
            populateLocalTopics();
            showToast('Đã xóa kho từ trên máy', '🧹');
            fetchRemoteVocabJson(false).then(populateLocalTopics);
        }

        // Gợi ý khi không đọc được thư mục data/ (thường do mở file trực tiếp từ máy)
        function dataAccessHint() {
            if (location.protocol === 'file:') {
                return ' ⚠️ Bạn đang mở app trực tiếp từ máy (file://) nên trình duyệt không cho đọc thư mục data/. Hãy chạy qua web server (trong thư mục app gõ: python3 -m http.server 8000, rồi mở http://localhost:8000) hoặc deploy lên GitHub/Cloudflare Pages. Trong lúc đó vẫn dùng được các nút "Nhập file".';
            }
            return ' Hãy kiểm tra đã upload thư mục data/ (có index.json) cùng cấp với index.html.';
        }

        function lsGet(key) {
            try { return localStorage.getItem(key); } catch (e) { return null; }
        }

        function lsSet(key, value) {
            try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
        }

        function localDateStr(d = new Date()) {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${dd}`;
        }

        // Bỏ dấu tiếng Việt + hạ chữ thường để tìm kiếm không phân biệt dấu
        function foldText(s) {
            return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
        }

        function formatInterval(ms) {
            if (ms < 90 * 1000) return '1 phút';
            if (ms < 3600 * 1000) return `${Math.round(ms / 60000)} phút`;
            if (ms < DAY_MS) return `${Math.round(ms / 3600000)} giờ`;
            const days = ms / DAY_MS;
            if (days < 30) return `${Math.round(days)} ngày`;
            return `${Math.round(days / 30)} tháng`;
        }

        // ===================== SRS KIỂU SM-2 =====================
        function defaultSrs() {
            return { status: 'new', nextReview: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0, starred: false, lastReview: 0 };
        }

        function getProgress(item) {
            return progressMap[getProgressKey(item)] || null;
        }

        function saveProgress() {
            const ok = lsSet(PROGRESS_KEY, JSON.stringify(progressMap));
            lsSet(SCHEMA_KEY, String(SCHEMA_VERSION));
            if (!ok) showToast('Không lưu được tiến độ (bộ nhớ trình duyệt đầy?)', '⚠️');
        }

        function isStarred(item) {
            const p = getProgress(item);
            return !!(p && p.starred);
        }

        function calcSrs(prev, rating, now = Date.now()) {
            const p = Object.assign(defaultSrs(), prev || {});
            if (rating === 'again') {
                p.reps = 0;
                p.lapses += 1;
                p.ease = Math.max(1.3, p.ease - 0.2);
                p.interval = 0;
                p.nextReview = now + 60 * 1000;
            } else if (rating === 'hard') {
                p.ease = Math.max(1.3, p.ease - 0.15);
                p.interval = p.reps === 0 ? 0.25 : Math.max(1, p.interval * 1.2);
                p.nextReview = now + p.interval * DAY_MS;
            } else if (rating === 'good') {
                p.reps += 1;
                p.interval = p.reps === 1 ? 1 : (p.reps === 2 ? 3 : Math.max(p.interval + 1, Math.round(p.interval * p.ease)));
                p.nextReview = now + p.interval * DAY_MS;
            } else { // easy
                p.reps += 1;
                p.ease = Math.min(3.0, p.ease + 0.15);
                p.interval = p.reps === 1 ? 4 : Math.max(p.interval + 2, Math.round(p.interval * p.ease * 1.3));
                p.nextReview = now + p.interval * DAY_MS;
            }
            p.status = p.interval >= MASTERED_DAYS ? 'mastered' : 'learning';
            p.lastReview = now;
            return p;
        }

        function applyRating(item, rating) {
            const key = getProgressKey(item);
            const wasNew = !progressMap[key] || progressMap[key].status === 'new';
            progressMap[key] = calcSrs(progressMap[key], rating);
            saveProgress();
            updateMasteryFilterCounts();
            recordReview(rating, wasNew);
            return progressMap[key];
        }

        function markMasteredKey(key) {
            const p = Object.assign(defaultSrs(), progressMap[key] || {});
            p.status = 'mastered';
            p.interval = Math.max(p.interval, 30);
            p.reps = Math.max(p.reps, 4);
            p.nextReview = Date.now() + p.interval * DAY_MS;
            p.lastReview = Date.now();
            progressMap[key] = p;
            saveProgress();
        }

        function unmarkMasteredKey(key) {
            const p = Object.assign(defaultSrs(), progressMap[key] || {});
            p.status = 'new';
            p.interval = 0;
            p.reps = 0;
            p.nextReview = 0;
            progressMap[key] = p;
            saveProgress();
        }

        // Trả lời sai ở trắc nghiệm => từ đó quay lại hàng đợi ôn ngay
        function penalizeLapse(item) {
            const key = getProgressKey(item);
            const p = Object.assign(defaultSrs(), progressMap[key] || {});
            p.status = 'learning';
            p.lapses += 1;
            p.reps = 0;
            p.ease = Math.max(1.3, p.ease - 0.2);
            p.interval = 0;
            p.nextReview = Date.now();
            progressMap[key] = p;
            saveProgress();
            updateStatsHeader();
            updateMasteryFilterCounts();
        }

        function updateSrsButtonHints(card) {
            const prev = getProgress(card);
            const now = Date.now();
            ['again', 'hard', 'good', 'easy'].forEach(r => {
                const el = document.getElementById(`srs-sub-${r}`);
                if (!el) return;
                const next = calcSrs(prev, r, now);
                el.textContent = formatInterval(next.nextReview - now);
            });
        }

        function migrateProgress() {
            const ver = parseInt(lsGet(SCHEMA_KEY) || '0', 10) || 0;
            if (ver >= SCHEMA_VERSION) return;
            const now = Date.now();
            Object.keys(progressMap).forEach(k => {
                const old = progressMap[k] || {};
                const p = Object.assign(defaultSrs(), old);
                if (old.ease === undefined) {
                    if (old.status === 'mastered') {
                        p.interval = 30; p.reps = 4; p.nextReview = now + 30 * DAY_MS;
                    } else if (old.status === 'learning') {
                        p.interval = 0; p.reps = 0; p.nextReview = Math.min(old.nextReview || now, now + DAY_MS);
                    }
                }
                progressMap[k] = p;
            });
            saveProgress();
        }

        // ===================== TÌM KIẾM & GẮN SAO =====================
        function matchesSearch(item) {
            if (!state.searchQuery) return true;
            let hay = searchCache.get(item);
            if (hay === undefined) {
                hay = foldText([item.term, item.reading, item.meaning, item.example_meaning].join(' '));
                searchCache.set(item, hay);
            }
            return hay.includes(state.searchQuery);
        }

        function onSearchInput(value) {
            clearTimeout(window.searchTimeout);
            window.searchTimeout = setTimeout(() => {
                state.searchQuery = foldText(value).trim();
                state.list10Page = 0;
                state.revealedIds.clear();
                state.revealAll10 = false;
                updateMasteryFilterCounts();
                resetStudyQueue();
                renderList10();
                if (state.activeTab === 'quiz') generateQuizQuestion();
            }, 180);
        }

        function toggleStarKey(key) {
            const p = Object.assign(defaultSrs(), progressMap[key] || {});
            p.starred = !p.starred;
            progressMap[key] = p;
            saveProgress();
            return p.starred;
        }

        function toggleStarCurrent() {
            if (state.studyQueue.length === 0) return;
            const starred = toggleStarKey(getProgressKey(state.studyQueue[0]));
            showToast(starred ? 'Đã gắn sao từ khó ⭐' : 'Đã bỏ gắn sao', '⭐');
            updateMasteryFilterCounts();
            renderCurrentFlashcard();
            renderList10();
        }

        function toggleQuickStar(itemKey) {
            const starred = toggleStarKey(itemKey);
            showToast(starred ? 'Đã gắn sao từ khó ⭐' : 'Đã bỏ gắn sao', '⭐');
            updateMasteryFilterCounts();
            if (state.masteryFilter === 'starred') resetStudyQueue();
            renderList10();
        }

        // ===================== KIỂM TRA / GỘP DỮ LIỆU TỪ VỰNG =====================
        function itemKeyFull(i) {
            // Gồm cả cách đọc: 入る (はいる) và 入る (いる) là hai từ khác nhau
            return `${i.lang}|${i.topic}|${i.term}|${i.reading}`;
        }

        // Khóa tiến độ: mặc định `${lang}_${term}` (giữ tương thích dữ liệu cũ).
        // Chỉ khi có từ đồng chữ khác cách đọc thì từ xuất hiện sau mới có khóa riêng.
        const keyCache = new WeakMap();
        function rebuildKeyIndex() {
            const seen = new Map();
            allItems.forEach(item => {
                const base = `${item.lang}_${item.term}`;
                const n = seen.get(base) || 0;
                seen.set(base, n + 1);
                keyCache.set(item, n === 0 ? base : `${base}_${item.reading || n}`);
            });
            if (typeof buildPairs === 'function') buildPairs();
        }

        function dedupeItems(items) {
            const seen = new Set();
            return items.filter(i => {
                const k = itemKeyFull(i);
                if (seen.has(k)) return false;
                seen.add(k);
                return true;
            });
        }

        function mergeItems(base, incoming) {
            const map = new Map();
            base.forEach(i => map.set(itemKeyFull(i), i));
            incoming.forEach(i => map.set(itemKeyFull(i), i));
            return [...map.values()];
        }

        function analyzeItems(items) {
            const langTermTopics = new Map();
            let noExample = 0, noReading = 0;
            items.forEach(i => {
                const lt = `${i.lang}|${i.term}|${i.reading}`;
                if (!langTermTopics.has(lt)) langTermTopics.set(lt, new Set());
                langTermTopics.get(lt).add(i.topic);
                if (!i.example) noExample++;
                if (i.lang === 'ja' && !i.reading) noReading++;
            });
            let crossTopic = 0;
            langTermTopics.forEach(s => { if (s.size > 1) crossTopic++; });
            return { total: items.length, crossTopic, noExample, noReading };
        }

        // Lưu bản sao kho từ trên máy (bỏ các trường rỗng cho gọn). quiet = true khi dữ liệu đến từ server:
        // lúc đó nếu bộ nhớ trình duyệt không đủ chỗ thì bỏ qua êm (lần sau vẫn đọc lại từ server).
        function saveVocabCache(quiet = false) {
            const compact = allItems.map(i => {
                const o = {};
                Object.keys(i).forEach(k => { if (i[k] !== '' && i[k] !== null && i[k] !== undefined) o[k] = i[k]; });
                return o;
            });
            if (!lsSet(VOCAB_CACHE_KEY, JSON.stringify(compact))) {
                try { localStorage.removeItem(VOCAB_CACHE_KEY); } catch (e) { /* bỏ qua */ }
                if (!quiet) showToast('Bộ nhớ trình duyệt đầy, không lưu được kho từ trên máy', '⚠️');
            }
        }

        function applyImportedItems(items, label) {
            if (!items.length) {
                showToast('Không có từ hợp lệ trong file', '⚠️');
                return;
            }
            let mode = 'replace';
            if (allItems.length > 0) {
                const merge = confirm(`Nhập ${items.length} từ từ file ${label}.\n\nOK = GỘP vào kho hiện có (từ trùng sẽ được cập nhật)\nHủy = chọn cách khác`);
                if (merge) {
                    mode = 'merge';
                } else if (!confirm('THAY THẾ toàn bộ kho từ hiện tại bằng file này?\n(Tiến độ học vẫn được giữ nguyên)')) {
                    return;
                }
            }
            allItems = mode === 'merge' ? mergeItems(allItems, items) : dedupeItems(items);
            saveVocabCache();
            refreshAllViews();
            showToast(`${mode === 'merge' ? 'Đã gộp' : 'Đã nạp'} ${items.length} từ từ file ${label}!`, '🎉');
        }

        // ===================== THỐNG KÊ HỌC TẬP =====================
        function loadStats() {
            try {
                const s = JSON.parse(lsGet(STATS_KEY) || 'null');
                if (s && s.days) statsData = { days: s.days, goal: s.goal || 20 };
            } catch (e) { /* bỏ qua */ }
        }

        function saveStats() {
            const cutoff = localDateStr(new Date(Date.now() - 180 * DAY_MS));
            Object.keys(statsData.days).forEach(d => { if (d < cutoff) delete statsData.days[d]; });
            lsSet(STATS_KEY, JSON.stringify(statsData));
        }

        function peekDay(ds = localDateStr()) {
            return statsData.days[ds] || { reviewed: 0, newLearned: 0, correct: 0, quizTotal: 0, quizCorrect: 0 };
        }

        function getDay(ds = localDateStr()) {
            if (!statsData.days[ds]) statsData.days[ds] = { reviewed: 0, newLearned: 0, correct: 0, quizTotal: 0, quizCorrect: 0 };
            return statsData.days[ds];
        }

        function recordReview(rating, wasNew) {
            const d = getDay();
            d.reviewed++;
            if (rating !== 'again') d.correct++;
            if (wasNew) d.newLearned++;
            saveStats();
            updateStatsHeader();
            renderStatsPanel();
            if (d.reviewed === statsData.goal) showToast(`Đạt mục tiêu ${statsData.goal} lượt ôn hôm nay! 🎯`, '🏆');
        }

        function recordQuiz(ok) {
            const d = getDay();
            d.quizTotal++;
            if (ok) d.quizCorrect++;
            saveStats();
            updateStatsHeader();
            renderStatsPanel();
        }

        function calcStreak() {
            const has = ds => {
                const x = statsData.days[ds];
                return !!x && (x.reviewed > 0 || x.quizTotal > 0 || x.roadAnswered > 0);
            };
            const d = new Date();
            if (!has(localDateStr(d))) d.setDate(d.getDate() - 1);
            let streak = 0;
            while (has(localDateStr(d))) {
                streak++;
                d.setDate(d.getDate() - 1);
            }
            return streak;
        }

        function setDailyGoal(v) {
            const n = Math.max(1, Math.min(500, parseInt(v, 10) || 20));
            statsData.goal = n;
            saveStats();
            renderStatsPanel();
        }

        function renderStatsPanel() {
            const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
            const d = peekDay();
            const goal = statsData.goal || 20;
            set('stats-reviewed', d.reviewed);
            set('stats-goal-text', goal);
            const input = document.getElementById('stats-goal-input');
            if (input && document.activeElement !== input) input.value = goal;
            const bar = document.getElementById('stats-goal-bar');
            if (bar) bar.style.width = `${Math.min(100, Math.round((d.reviewed / goal) * 100))}%`;
            set('stats-new', d.newLearned);
            set('stats-accuracy', d.reviewed ? `${Math.round((d.correct / d.reviewed) * 100)}%` : '–');
            set('stats-quiz', d.quizTotal ? `${d.quizCorrect}/${d.quizTotal}` : '–');
            const streak = calcStreak();
            set('stats-streak', `🔥 ${streak} ngày liên tục`);

            const week = document.getElementById('stats-week');
            if (!week) return;
            const days = [];
            for (let i = 6; i >= 0; i--) {
                const dt = new Date();
                dt.setDate(dt.getDate() - i);
                const x = peekDay(localDateStr(dt));
                days.push({ label: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][dt.getDay()], total: x.reviewed + x.quizTotal });
            }
            const max = Math.max(1, ...days.map(x => x.total));
            week.innerHTML = '';
            days.forEach((x, idx) => {
                const col = document.createElement('div');
                col.className = 'flex-1 flex flex-col items-center justify-end gap-1 h-full';
                const bar2 = document.createElement('div');
                bar2.className = `w-full rounded-md ${idx === 6 ? 'bg-emerald-500' : 'bg-slate-600'}`;
                bar2.style.height = `${Math.max(4, Math.round((x.total / max) * 100))}%`;
                bar2.title = `${x.total} lượt`;
                const lb = document.createElement('span');
                lb.className = 'text-[9px] text-slate-400';
                lb.textContent = x.label;
                col.appendChild(bar2);
                col.appendChild(lb);
                week.appendChild(col);
            });
        }

        // ===================== SAO LƯU / KHÔI PHỤC TIẾN ĐỘ =====================
        function downloadTextFile(filename, content, mime) {
            const blob = new Blob([content], { type: mime });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        function exportProgress() {
            const payload = {
                app: 'kotoba-lexicon',
                schema: SCHEMA_VERSION,
                exportedAt: new Date().toISOString(),
                progress: progressMap,
                stats: statsData,
                roadmap: (typeof roadmapState !== 'undefined') ? roadmapState : null,
                prefs: { lang: state.lang, showFurigana: state.showFurigana, speechRate: state.speechRate, voiceJa: state.voiceJa, voiceEn: state.voiceEn }
            };
            downloadTextFile(`kotoba_backup_${localDateStr()}.json`, JSON.stringify(payload, null, 2), 'application/json');
            lsSet(BACKUP_KEY, String(Date.now()));
            checkBackupReminder();
            renderBackupInfo();
            showToast('Đã tải file sao lưu tiến độ', '💾');
        }

        function importProgress(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = e => {
                try {
                    const payload = JSON.parse(e.target.result);
                    if (!payload || typeof payload.progress !== 'object' || payload.progress === null) throw new Error('bad');
                    if (!confirm(`Khôi phục tiến độ từ file sao lưu (${Object.keys(payload.progress).length} từ)?\nTiến độ hiện tại sẽ bị thay thế.`)) return;
                    progressMap = payload.progress;
                    lsSet(SCHEMA_KEY, String(payload.schema === SCHEMA_VERSION ? SCHEMA_VERSION : 0));
                    migrateProgress();
                    if (payload.stats && payload.stats.days) {
                        statsData = { days: payload.stats.days, goal: payload.stats.goal || 20 };
                        saveStats();
                    }
                    saveProgress();
                    if (payload.roadmap && typeof restoreRoadmap === 'function') restoreRoadmap(payload.roadmap);
                    refreshAllViews();
                    renderStatsPanel();
                    showToast('Đã khôi phục tiến độ học', '✅');
                } catch (err) {
                    showToast('File sao lưu không hợp lệ!', '❌');
                }
                event.target.value = '';
            };
            reader.readAsText(file);
        }

        function checkBackupReminder() {
            const banner = document.getElementById('backup-banner');
            if (!banner) return;
            const count = Object.keys(progressMap).length;
            const last = parseInt(lsGet(BACKUP_KEY) || '0', 10) || 0;
            const snooze = parseInt(lsGet(SNOOZE_KEY) || '0', 10) || 0;
            const overdue = count >= 15 && (Date.now() - last) > 7 * DAY_MS && Date.now() > snooze;
            banner.classList.toggle('hidden', !overdue);
            if (overdue) {
                const txt = document.getElementById('backup-banner-text');
                txt.textContent = last
                    ? `Đã ${Math.floor((Date.now() - last) / DAY_MS)} ngày chưa sao lưu tiến độ học.`
                    : 'Bạn chưa từng sao lưu tiến độ học.';
            }
        }

        function snoozeBackup() {
            lsSet(SNOOZE_KEY, String(Date.now() + 2 * DAY_MS));
            checkBackupReminder();
        }

        function backupNowFromBanner() {
            exportProgress();
        }

        function renderBackupInfo() {
            const el = document.getElementById('backup-last');
            if (!el) return;
            const last = parseInt(lsGet(BACKUP_KEY) || '0', 10) || 0;
            el.textContent = last ? `Lần sao lưu gần nhất: ${new Date(last).toLocaleString('vi-VN')}` : 'Chưa từng sao lưu';
        }

        // ===================== GIỌNG ĐỌC =====================
        function populateVoiceSelects() {
            if (!('speechSynthesis' in window)) return;
            const voices = window.speechSynthesis.getVoices() || [];
            [['ja', 'voice-select-ja', 'voiceJa'], ['en', 'voice-select-en', 'voiceEn']].forEach(([lang, id, key]) => {
                const sel = document.getElementById(id);
                if (!sel) return;
                const list = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith(lang));
                sel.innerHTML = '';
                const auto = document.createElement('option');
                auto.value = '';
                auto.textContent = list.length ? 'Tự động (khuyên dùng)' : `Máy chưa có giọng ${lang.toUpperCase()}`;
                sel.appendChild(auto);
                list.forEach(v => {
                    const o = document.createElement('option');
                    o.value = v.voiceURI;
                    o.textContent = `${v.name} (${v.lang})`;
                    sel.appendChild(o);
                });
                sel.value = list.some(v => v.voiceURI === state[key]) ? state[key] : '';
            });
        }

        function onVoiceChange(lang, uri) {
            state[lang === 'ja' ? 'voiceJa' : 'voiceEn'] = uri;
            savePrefs();
            speakText(lang === 'ja' ? 'こんにちは' : 'Hello', lang);
        }

        function setupVoices() {
            if (!('speechSynthesis' in window)) return;
            populateVoiceSelects();
            window.speechSynthesis.onvoiceschanged = populateVoiceSelects;
        }

        // ===================== TRẮC NGHIỆM: ĐÁP ÁN NHIỄU THÔNG MINH + GÕ TỪ =====================
        function pickQuizItem(activeItems) {
            const now = Date.now();
            const weak = activeItems.filter(i => {
                const p = getProgress(i);
                return p && p.status !== 'new' && ((p.lapses || 0) > 0 || (p.nextReview || 0) <= now);
            });
            let pool = (weak.length && Math.random() < 0.4) ? weak : activeItems;
            const curKey = state.currentQuizItem ? getProgressKey(state.currentQuizItem) : null;
            let filtered = pool.filter(i => getProgressKey(i) !== curKey);
            if (!filtered.length) filtered = activeItems.filter(i => getProgressKey(i) !== curKey);
            if (filtered.length) pool = filtered;
            return pool[Math.floor(Math.random() * pool.length)];
        }

        function pickDistractors(correct, count, mode) {
            const key = (mode === 'WORD_TO_MEANING' || mode === 'LISTEN_TO_MEANING') ? 'meaning' : 'term';
            const uniq = new Map();
            allItems.forEach(c => {
                if (c.lang !== correct.lang || !c[key] || c[key] === correct[key]) return;
                if (!uniq.has(c[key])) uniq.set(c[key], c);
            });
            const isKanji = ch => /[\u4e00-\u9fff]/.test(ch);
            const scored = [];
            uniq.forEach(c => {
                let s = Math.random() * 2;
                if (c.topic === correct.topic) s += 3;
                const diff = Math.abs(c[key].length - correct[key].length);
                if (diff <= 1) s += 2; else if (diff <= 3) s += 1;
                if (c.level && c.level === correct.level) s += 1;
                if (correct.lang === 'ja') {
                    if ([...correct.term].some(ch => isKanji(ch) && c.term.includes(ch))) s += 2;
                    if (c.term[0] === correct.term[0]) s += 1;
                } else if ((c.term[0] || '').toLowerCase() === (correct.term[0] || '').toLowerCase()) {
                    s += 1;
                }
                scored.push([s, c]);
            });
            scored.sort((a, b) => b[0] - a[0]);
            return scored.slice(0, count).map(x => x[1]);
        }

        function setQuizOptionStyle(btn, kind) {
            const base = 'w-full text-left p-4 rounded-2xl text-sm flex items-center justify-between gap-2 ';
            if (kind === 'right') btn.className = base + 'bg-emerald-500/20 border-2 border-emerald-500 font-bold text-emerald-300';
            else if (kind === 'wrong') btn.className = base + 'bg-rose-500/20 border-2 border-rose-500 font-bold text-rose-300 animate-shake';
            else if (kind === 'reveal') btn.className = base + 'bg-emerald-500/20 border border-emerald-500/60 font-bold text-emerald-300';
            else btn.className = base + 'bg-slate-800 hover:bg-slate-700 border border-slate-700 font-semibold text-slate-100 transition active:scale-[0.98]';
        }

        function revealQuizAnswerInfo() {
            const item = state.currentQuizItem;
            if (!item) return;
            const quizSub = document.getElementById('quiz-sub');
            if (state.quizDir === 'LISTEN_TO_MEANING') {
                document.getElementById('quiz-question').textContent = item.term;
            }
            if (item.reading && item.lang === 'ja' && state.quizDir !== 'MEANING_TO_WORD') {
                quizSub.textContent = item.reading;
                quizSub.classList.remove('hidden');
            }
        }

        function onQuizResult(item, ok) {
            recordQuiz(ok);
            if (!ok) penalizeLapse(item);
            document.getElementById('quiz-streak').textContent = `${state.quizStreak} câu`;
        }

        function normTyped(s) {
            return String(s || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[。．.!?！？、,]+$/, '');
        }

        function toHira(s) {
            return s.replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
        }

        function isTypedCorrect(input, item) {
            const a = normTyped(input);
            if (!a) return false;
            if (a === normTyped(item.term)) return true;
            if (item.lang === 'ja' && item.reading) {
                const ah = toHira(a);
                return item.reading.split(/[\/・、,;]/).some(r => toHira(normTyped(r)) === ah);
            }
            return false;
        }

        function setTypeFeedback(msg, good) {
            const el = document.getElementById('quiz-type-feedback');
            el.textContent = msg;
            el.className = `text-sm font-semibold text-center min-h-[1.5rem] ${good ? 'text-emerald-400' : 'text-rose-400'}`;
        }

        function submitTypedAnswer() {
            if (state.quizDir !== 'TYPE_WORD' || state.quizAnswered || !state.currentQuizItem) return;
            const input = document.getElementById('quiz-type-input');
            const item = state.currentQuizItem;
            if (!input.value.trim()) return;
            if (isTypedCorrect(input.value, item)) {
                state.quizAnswered = true;
                if (!state.typeWrongCounted) state.quizStreak++;
                revealQuizAnswerInfo();
                setTypeFeedback(`✅ Chính xác: ${item.term}${item.reading ? ' (' + item.reading + ')' : ''}`, true);
                if (!state.typeWrongCounted) onQuizResult(item, true);
                speakQuizWord();
            } else {
                if (!state.typeWrongCounted) {
                    state.typeWrongCounted = true;
                    state.quizStreak = 0;
                    onQuizResult(item, false);
                }
                input.classList.add('animate-shake');
                setTimeout(() => input.classList.remove('animate-shake'), 350);
                setTypeFeedback('Chưa đúng, thử lại hoặc bấm "Hiện đáp án"', false);
            }
        }

        function revealTypedAnswer() {
            if (state.quizDir !== 'TYPE_WORD' || state.quizAnswered || !state.currentQuizItem) return;
            const item = state.currentQuizItem;
            state.quizAnswered = true;
            if (!state.typeWrongCounted) {
                state.typeWrongCounted = true;
                state.quizStreak = 0;
                onQuizResult(item, false);
            }
            revealQuizAnswerInfo();
            setTypeFeedback(`Đáp án: ${item.term}${item.reading ? ' (' + item.reading + ')' : ''}`, false);
            speakQuizWord();
        }

        // ===================== CÀI APP (PWA) =====================
        window.addEventListener('beforeinstallprompt', e => {
            e.preventDefault();
            deferredInstallPrompt = e;
            const card = document.getElementById('install-card');
            if (card) card.classList.remove('hidden');
        });

        function installApp() {
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            deferredInstallPrompt.userChoice.finally(() => {
                deferredInstallPrompt = null;
                const card = document.getElementById('install-card');
                if (card) card.classList.add('hidden');
            });
        }

        function registerServiceWorker() {
            if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
                navigator.serviceWorker.register('./sw.js').catch(() => { /* bỏ qua */ });
            }
        }


        let allItems = [];        // Toàn bộ từ vựng chuẩn hóa
        let progressMap = {};     // Lưu trạng thái học theo key: `${lang}_${term}` -> { status, nextReview }

        let state = {
            lang: 'ja',           // 'ja' | 'en'
            activeTab: 'flashcard',
            selectedTopic: 'ALL',
            selectedBatch: 'ALL', // 'ALL' hoặc index lô 100 từ: '0', '1', '2'...
            masteryFilter: 'unmastered', // 'unmastered' (Mặc định) | 'all' | 'mastered'
            showFurigana: false,  // MẶC ĐỊNH TẮT FURIGANA TRÊN TOÀN ỨNG DỤNG
            speechRate: 1.0,
            
            // Flashcard
            studyQueue: [],
            isFlipped: false,

            // List 10 từ: 'word_only' (Mặc định) | 'meaning_only' | 'full'
            list10Mode: 'word_only',
            list10Page: 0,
            revealedIds: new Set(),
            revealAll10: false,

            // Quiz
            quizStreak: 0,
            quizDir: 'WORD_TO_MEANING',
            currentQuizItem: null,
            quizAnswered: false,
            typeWrongCounted: false,

            // Tìm kiếm & giọng đọc
            searchQuery: '',
            voiceJa: '',
            voiceEn: ''
        };

        // Chuẩn hóa schema từ file Excel / JSON người dùng
        function normalizeItem(raw, idx = 0) {
            const lang = (raw.lang || 'ja').toString().trim().toLowerCase();
            const term = (raw.term || raw.word || '').toString().trim();
            const s = v => (v === null || v === undefined) ? '' : String(v).trim();
            return {
                id: raw.id !== undefined && raw.id !== '' ? raw.id : `${lang}-${idx}-${Date.now()}`,
                lang: (lang === 'en' || lang === 'ja') ? lang : 'ja',
                topic: (raw.topic || raw.tag || 'Chung').toString().trim(),
                term: term,
                reading: (raw.reading || '').toString().trim(),
                meaning: (raw.meaning || '').toString().trim(),
                level: (raw.level || '').toString().trim(),
                example: (raw.example || '').toString().trim(),
                example_meaning: (raw.example_meaning || raw.exampleVi || '').toString().trim(),
                note: (raw.note || '').toString().trim(),
                // Cặp tự/tha động: term là tự động, các trường transitive* là tha động đối ứng
                transitive: s(raw.transitive),
                transitive_reading: s(raw.transitive_reading),
                transitive_meaning: s(raw.transitive_meaning),
                transitive_example: s(raw.transitive_example),
                transitive_example_meaning: s(raw.transitive_example_meaning),
                // Từ trái nghĩa
                antonym: s(raw.antonym),
                antonym_reading: s(raw.antonym_reading),
                antonym_meaning: s(raw.antonym_meaning),
                antonym_example: s(raw.antonym_example),
                antonym_example_meaning: s(raw.antonym_example_meaning)
            };
        }

        function getProgressKey(item) {
            return keyCache.get(item) || `${item.lang}_${item.term}`;
        }

        function getItemStatus(item) {
            const p = progressMap[getProgressKey(item)];
            if (!p) return 'new';
            // Từ đã thuộc nhưng đến hạn ôn lại => quay về trạng thái "đang ôn"
            if (p.status === 'mastered' && p.nextReview && p.nextReview <= Date.now()) return 'learning';
            return p.status || 'new';
        }


        // =========================================================================
        // 3. KHỞI TẠO & TỰ ĐỘNG TẢI FILE vocab_data.json KHI MỞ WEB
        // =========================================================================
        async function initApp() {
            try {
                const savedProg = lsGet(PROGRESS_KEY);
                if (savedProg) progressMap = JSON.parse(savedProg) || {};
            } catch (e) { progressMap = {}; }
            migrateProgress();
            loadStats();

            try {
                const savedPrefs = lsGet(PREFS_KEY);
                if (savedPrefs) {
                    const prefs = JSON.parse(savedPrefs);
                    state.lang = (prefs.lang || 'ja').toLowerCase();
                    // Mặc định luôn tắt Furigana trừ khi người dùng chủ động bật và lưu
                    state.showFurigana = prefs.showFurigana === true;
                    state.speechRate = prefs.speechRate || 1.0;
                    state.voiceJa = prefs.voiceJa || '';
                    state.voiceEn = prefs.voiceEn || '';
                }
            } catch (e) { /* bỏ qua */ }

            // Hiển thị tức thì từ cache trên máy
            const cachedVocab = lsGet(VOCAB_CACHE_KEY);
            if (cachedVocab) {
                try {
                    const parsed = JSON.parse(cachedVocab);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        allItems = parsed.map((item, i) => normalizeItem(item, i));
                    }
                } catch (e) { /* bỏ qua */ }
            }

            if (allItems.length === 0) {
                allItems = FALLBACK_DATA.map((item, i) => normalizeItem(item, i));
            }

            setupTouchGestures();
            setupVoices();
            registerServiceWorker();
            if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

            refreshAllViews();
            renderStatsPanel();
            renderBackupInfo();
            checkBackupReminder();

            // Tự động tải ./vocab_data.json từ GitHub / Cloudflare Pages
            initBunpo();
    initEnglish();
    await fetchRemoteVocabJson(false);
        }

        let vocabUrlList = [];

        async function loadVocabSource() {
            // Cách mới: data/vocab/index.json liệt kê các file từ vựng
            try {
                const r = await fetch(`./data/vocab/index.json?t=${Date.now()}`, { cache: 'no-store' });
                if (r.ok) {
                    const d = await r.json();
                    const list = (Array.isArray(d) ? d : (d.files || []))
                        .map(f => (typeof f === 'string' ? { file: f } : f))
                        .filter(f => f && f.file && f.enabled !== false);
                    if (list.length) {
                        const files = await Promise.all(list.map(async f => {
                            try {
                                const fr = await fetch(`./data/vocab/${f.file}?t=${Date.now()}`, { cache: 'no-store' });
                                if (!fr.ok) throw new Error(`HTTP ${fr.status}`);
                                const fd = await fr.json();
                                const rows = Array.isArray(fd) ? fd : (Array.isArray(fd.items) ? fd.items : []);
                                return { file: f.file, ok: true, rows };
                            } catch (e) {
                                const msg = e instanceof SyntaxError ? 'JSON sai định dạng' : String(e.message || e);
                                return { file: f.file, ok: false, rows: [], error: msg };
                            }
                        }));
                        return { source: 'data/vocab', files };
                    }
                }
            } catch (e) { /* thử cách cũ */ }

            // Cách cũ: một file vocab_data.json ở thư mục gốc
            const r2 = await fetch(`./vocab_data.json?t=${Date.now()}`, { cache: 'no-store' });
            if (!r2.ok) throw new Error(`HTTP ${r2.status}`);
            const d2 = await r2.json();
            const rows2 = Array.isArray(d2) ? d2 : (Array.isArray(d2.items) ? d2.items : []);
            return { source: 'vocab_data.json', files: [{ file: 'vocab_data.json', ok: true, rows: rows2 }] };
        }

        async function fetchRemoteVocabJson(manualTrigger = false) {
            const badge = document.getElementById('json-source-badge');
            const detail = document.getElementById('sync-status-detail');

            try {
                const src = await loadVocabSource();
                const okFiles = src.files.filter(f => f.ok);
                const failedFiles = src.files.filter(f => !f.ok);
                const rawArray = okFiles.flatMap(f => f.rows);
                if (rawArray.length === 0) throw new Error('Không có dòng dữ liệu nào');

                const mapped = rawArray.map((item, idx) => normalizeItem(item, idx)).filter(item => item.term && item.meaning);
                const cleaned = dedupeItems(mapped);
                const removedDup = mapped.length - cleaned.length;
                const skipped = rawArray.length - mapped.length;
                allItems = cleaned;
                saveVocabCache(true);

                vocabUrlList = okFiles.map(f => src.source === 'data/vocab' ? `./data/vocab/${f.file}` : `./${f.file}`);
                if (src.source === 'data/vocab') vocabUrlList.push('./data/vocab/index.json');

                refreshAllViews(); // dựng lại cả danh sách cặp từ

                const report = analyzeItems(allItems);
                const nTT = pairList.filter(p => p.kind === 'tutha').length;
                const nDN = pairList.filter(p => p.kind === 'doinghia').length;
                const warns = [];
                if (removedDup > 0) warns.push(`${removedDup} dòng trùng hoàn toàn (đã loại)`);
                if (skipped > 0) warns.push(`${skipped} dòng thiếu từ hoặc nghĩa (đã bỏ qua)`);
                if (report.crossTopic > 0) warns.push(`${report.crossTopic} từ xuất hiện ở nhiều chủ đề`);
                if (report.noReading > 0) warns.push(`${report.noReading} từ tiếng Nhật thiếu cách đọc`);
                if (report.noExample > 0) warns.push(`${report.noExample} từ chưa có câu ví dụ`);

                badge.textContent = `JSON: ${allItems.length} từ`;
                badge.className = 'text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 whitespace-nowrap';
                if (detail) {
                    let text = `✅ Đã đồng bộ ${allItems.length} từ từ ${okFiles.length} file (${src.source}). Cặp từ: ${nTT} tự/tha động, ${nDN} trái nghĩa.`;
                    if (warns.length) text += ` ⚠️ Lưu ý: ${warns.join('; ')}.`;
                    if (failedFiles.length) text += ` ❌ Không đọc được: ${failedFiles.map(f => `${f.file} (${f.error})`).join(', ')}.`;
                    detail.textContent = text;
                }
                if (manualTrigger) showToast(`Đã cập nhật ${allItems.length} từ!`, '☁️');
            } catch (err) {
                badge.textContent = `Local: ${allItems.length} từ`;
                badge.className = 'text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 whitespace-nowrap';
                if (detail) {
                    detail.textContent = `ℹ️ Đang dùng dữ liệu lưu trên máy (${allItems.length} từ). Web tự động nạp khi thư mục data/vocab/ (có index.json) nằm cạnh index.html.` + dataAccessHint();
                }
                if (manualTrigger) showToast('Chưa tìm thấy dữ liệu từ vựng trên server', '⚠️');
            }
        }

        function savePrefs() {
            lsSet(PREFS_KEY, JSON.stringify({
                lang: state.lang,
                showFurigana: state.showFurigana,
                speechRate: state.speechRate,
                voiceJa: state.voiceJa,
                voiceEn: state.voiceEn
            }));
        }

        function showToast(msg, icon = '✅') {
            const toast = document.getElementById('toast');
            document.getElementById('toast-msg').textContent = msg;
            document.getElementById('toast-icon').textContent = icon;
            toast.classList.remove('opacity-0', 'pointer-events-none');
            toast.classList.add('opacity-100');
            
            clearTimeout(window.toastTimeout);
            window.toastTimeout = setTimeout(() => {
                toast.classList.add('opacity-0', 'pointer-events-none');
                toast.classList.remove('opacity-100');
            }, 2400);
        }

        // =========================================================================
        // 4. LỌC DỮ LIỆU THEO NGÔN NGỮ, CHỦ ĐỀ, LÔ 100 TỪ & TRẠNG THÁI THUỘC
        // =========================================================================
        function getFilteredItemsByLanguageAndTopic() {
            return allItems.filter(item => {
                if (item.lang !== state.lang) return false;
                if (state.selectedTopic !== 'ALL' && item.topic !== state.selectedTopic) return false;
                if (!matchesSearch(item)) return false;
                return true;
            });
        }

        // Lấy danh sách trong lô 100 từ hiện tại (chưa lọc theo thuộc/chưa thuộc)
        function getRawBatchItems() {
            const topicItems = getFilteredItemsByLanguageAndTopic();
            // Khi đang tìm kiếm thì bỏ qua lọc theo lô để thấy hết kết quả
            if (state.selectedBatch === 'ALL' || state.searchQuery) return topicItems;

            const batchIndex = parseInt(state.selectedBatch, 10);
            const start = batchIndex * 100;
            return topicItems.slice(start, start + 100);
        }

        // Lấy danh sách đã lọc theo trạng thái: Chưa thuộc (mặc định) / Tất cả / Đã thuộc
        function getActiveFilteredItems() {
            const raw = getRawBatchItems();
            if (state.masteryFilter === 'unmastered') return raw.filter(item => getItemStatus(item) !== 'mastered');
            if (state.masteryFilter === 'mastered') return raw.filter(item => getItemStatus(item) === 'mastered');
            if (state.masteryFilter === 'starred') return raw.filter(item => isStarred(item));
            return raw;
        }

        function updateMasteryFilterCounts() {
            const rawBatch = getRawBatchItems();
            const masteredCount = rawBatch.filter(i => getItemStatus(i) === 'mastered').length;
            const unmasteredCount = rawBatch.length - masteredCount;
            const starredCount = rawBatch.filter(i => isStarred(i)).length;

            const btns = {
                unmastered: document.getElementById('btn-filter-unmastered'),
                all: document.getElementById('btn-filter-all'),
                mastered: document.getElementById('btn-filter-mastered'),
                starred: document.getElementById('btn-filter-starred')
            };

            btns.unmastered.textContent = `🎯 Chưa thuộc (${unmasteredCount})`;
            btns.all.textContent = `📚 Tất cả (${rawBatch.length})`;
            btns.mastered.textContent = `✅ Đã thuộc (${masteredCount})`;
            btns.starred.textContent = `⭐ (${starredCount})`;

            const activeClass = 'flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-bold bg-emerald-500 text-slate-950 transition shadow';
            const inactiveClass = 'flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition';
            Object.keys(btns).forEach(k => {
                btns[k].className = state.masteryFilter === k ? activeClass : inactiveClass;
            });
        }

        function setMasteryFilter(filterType) {
            state.masteryFilter = filterType;
            state.list10Page = 0;
            state.revealedIds.clear();
            state.revealAll10 = false;
            updateMasteryFilterCounts();
            resetStudyQueue();
            renderList10();
            if (state.activeTab === 'quiz') generateQuizQuestion();
        }

        function populateFilters() {
            const topicSelect = document.getElementById('global-topic-filter');
            const batchSelect = document.getElementById('global-batch-filter');

            const langItems = allItems.filter(i => i.lang === state.lang);
            const topics = [...new Set(langItems.map(i => i.topic).filter(Boolean))];

            topicSelect.innerHTML = `<option value="ALL">📁 Tất cả chủ đề (${langItems.length})</option>`;
            topics.forEach(t => {
                const count = langItems.filter(i => i.topic === t).length;
                const opt = document.createElement('option');
                opt.value = t;
                opt.textContent = `${t} (${count})`;
                topicSelect.appendChild(opt);
            });

            if (topics.includes(state.selectedTopic)) {
                topicSelect.value = state.selectedTopic;
            } else {
                state.selectedTopic = 'ALL';
                topicSelect.value = 'ALL';
            }

            const topicItems = getFilteredItemsByLanguageAndTopic();
            const totalBatches = Math.ceil(topicItems.length / 100);

            batchSelect.innerHTML = `<option value="ALL">📦 Tất cả (${topicItems.length} từ)</option>`;
            for (let b = 0; b < totalBatches; b++) {
                const startNum = b * 100 + 1;
                const endNum = Math.min((b + 1) * 100, topicItems.length);
                const opt = document.createElement('option');
                opt.value = b.toString();
                opt.textContent = `📦 Lô ${b + 1}: Từ ${startNum} - ${endNum}`;
                batchSelect.appendChild(opt);
            }

            if (state.selectedBatch !== 'ALL' && parseInt(state.selectedBatch, 10) >= totalBatches) {
                state.selectedBatch = 'ALL';
            }
            batchSelect.value = state.selectedBatch;
            updateMasteryFilterCounts();
        }

        function onFilterChange() {
            state.selectedTopic = document.getElementById('global-topic-filter').value;
            state.selectedBatch = 'ALL';
            state.list10Page = 0;
            state.revealedIds.clear();
            populateFilters();
            resetStudyQueue();
            renderList10();
            if (state.activeTab === 'quiz') generateQuizQuestion();
        }

        function onBatchChange() {
            state.selectedBatch = document.getElementById('global-batch-filter').value;
            state.list10Page = 0;
            state.revealedIds.clear();
            updateMasteryFilterCounts();
            resetStudyQueue();
            renderList10();
            if (state.activeTab === 'quiz') generateQuizQuestion();
        }

        function refreshAllViews() {
            rebuildKeyIndex();
            updateLanguageUI();
            populateFilters();
            resetStudyQueue();
            renderList10();
            updateStatsHeader();
            if (state.activeTab === 'quiz') generateQuizQuestion();
        }

        // =========================================================================
        // 5. CHUYỂN ĐỔI NGÔN NGỮ [JA] / [EN] & ĐIỀU HƯỚNG TAB
        // =========================================================================
        function switchLanguage(langInput) {
            const lang = langInput.toLowerCase();
            if (state.lang === lang) return;
            state.lang = lang;
            state.selectedTopic = 'ALL';
            state.selectedBatch = 'ALL';
            state.list10Page = 0;
            state.revealedIds.clear();
            state.quizStreak = 0;
            savePrefs();
            refreshAllViews();
            showToast(lang === 'ja' ? 'Đã chuyển sang Tiếng Nhật (JA)' : 'Đã chuyển sang Tiếng Anh (EN)', lang === 'ja' ? '🇯🇵' : '🇺🇸');
        }

        function updateLanguageUI() {
            const btnJa = document.getElementById('btn-lang-ja');
            const btnEn = document.getElementById('btn-lang-en');
            const logoBadge = document.getElementById('app-logo-badge');
            const btnFurigana = document.getElementById('btn-toggle-furigana');
            const btnQuizFurigana = document.getElementById('btn-quiz-furigana');

            if (state.lang === 'ja') {
                btnJa.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 bg-emerald-500 text-slate-950 shadow';
                btnEn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 text-slate-400 hover:text-slate-200';
                logoBadge.textContent = '語';
                logoBadge.className = 'w-9 h-9 shrink-0 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-lg shadow-inner';
                btnFurigana.classList.remove('hidden');
                btnQuizFurigana.classList.remove('hidden');
            } else {
                btnEn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 bg-blue-500 text-white shadow';
                btnJa.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 text-slate-400 hover:text-slate-200';
                logoBadge.textContent = 'En';
                logoBadge.className = 'w-9 h-9 shrink-0 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400 font-bold text-base shadow-inner';
                btnFurigana.classList.add('hidden');
                btnQuizFurigana.classList.add('hidden');
            }

            // Tiếng Nhật: Bunpo + Cặp từ. Tiếng Anh: Bất quy tắc + Lộ trình 30 ngày. Luôn đủ 6 tab.
            const isJa = state.lang === 'ja';
            document.getElementById('nav-bunpo').classList.toggle('hidden', !isJa);
            document.getElementById('nav-pairs').classList.toggle('hidden', !isJa);
            document.getElementById('nav-irv').classList.toggle('hidden', isJa);
            document.getElementById('nav-road').classList.toggle('hidden', isJa);
            const hiddenTabs = isJa ? ['irv', 'road'] : ['bunpo', 'pairs'];
            if (hiddenTabs.includes(state.activeTab)) switchTab('flashcard');

            document.getElementById('btn-speech-rate').textContent = state.speechRate.toFixed(1) + 'x';
            updateFuriganaButtonStyle();
        }

        function switchTab(tabName) {
            state.activeTab = tabName;
            const tabs = ['flashcard', 'list10', 'quiz', 'bunpo', 'pairs', 'irv', 'road', 'settings'];
            
            tabs.forEach(t => {
                const sec = document.getElementById(`tab-${t}`);
                const nav = document.getElementById(`nav-${t}`);
                if (t === tabName) {
                    sec.classList.remove('hidden');
                    nav.classList.remove('text-slate-400');
                    nav.classList.add('text-emerald-400');
                    nav.querySelector('span').classList.add('font-bold');
                } else {
                    sec.classList.add('hidden');
                    nav.classList.add('text-slate-400');
                    nav.classList.remove('text-emerald-400');
                    nav.querySelector('span').classList.remove('font-bold');
                }
            });

            // Ẩn thanh lọc Topic/Lô ở tab Cài đặt cho gọn
            const filterBar = document.getElementById('global-filter-bar');
            filterBar.classList.toggle('hidden', ['settings', 'bunpo', 'pairs', 'irv', 'road'].includes(tabName));

            if (tabName === 'list10') renderList10();
            if (tabName === 'settings') { renderStatsPanel(); renderBunpoStats(); renderPairsStats(); renderIrvStats(); renderRoadStats(); renderBackupInfo(); populateVoiceSelects(); renderOfflineStatus(); populateLocalTopics(); }
            if (tabName === 'quiz') generateQuizQuestion();
            if (tabName === 'bunpo') renderBunpo();
            if (tabName === 'pairs') renderPairs();
            if (tabName === 'irv') renderIrv();
            if (tabName === 'road') renderRoad();
        }

        function updateStatsHeader() {
            const langItems = allItems.filter(w => w.lang === state.lang);
            const mastered = langItems.filter(w => getItemStatus(w) === 'mastered').length;
            const streak = calcStreak();
            document.getElementById('header-stats').textContent =
                `Đã thuộc: ${mastered}/${langItems.length} từ` + (streak > 0 ? ` · 🔥${streak}` : '');
        }

        // =========================================================================
        // 6. THẺ HỌC SRS (FIXED AUTO-HEIGHT FRONT & BACK)
        // =========================================================================
        function resetStudyQueue() {
            const items = getActiveFilteredItems();
            const now = Date.now();
            const due = [];
            const fresh = [];
            const rest = [];

            items.forEach(i => {
                const p = getProgress(i);
                if (!p || p.status === 'new') fresh.push(i);
                else if ((p.nextReview || 0) <= now && getItemStatus(i) !== 'mastered') due.push(i);
                else rest.push(i);
            });
            due.sort((a, b) => getProgress(a).nextReview - getProgress(b).nextReview);

            if (state.masteryFilter === 'unmastered') {
                // Chỉ học từ mới + từ đã đến hạn; từ chưa đến hạn nghỉ ngơi
                state.studyQueue = [...due, ...fresh];
            } else if (state.masteryFilter === 'mastered') {
                state.studyQueue = [...items];
            } else {
                state.studyQueue = [...due, ...fresh, ...rest];
            }

            state.isFlipped = false;
            renderCurrentFlashcard();
        }

        function nextDueMessage() {
            const now = Date.now();
            let next = Infinity;
            getRawBatchItems().forEach(i => {
                const p = getProgress(i);
                if (p && p.status === 'learning' && p.nextReview > now) next = Math.min(next, p.nextReview);
            });
            if (next === Infinity) {
                return 'Bạn đã học xong các từ trong mục này. Hãy chọn chủ đề/lô khác, hoặc vào tab "Đã thuộc" để ôn lại.';
            }
            return `Từ tiếp theo sẽ đến hạn ôn sau khoảng ${formatInterval(next - now)}. Bạn có thể chọn "Tất cả" để học thêm ngay.`;
        }

        function renderCurrentFlashcard() {
            const container = document.getElementById('flashcard-container');
            const emptyState = document.getElementById('fc-empty-state');
            const srsControls = document.getElementById('srs-controls');
            const queueCounter = document.getElementById('queue-counter');

            const frontFace = document.getElementById('card-front-face');
            const backFace = document.getElementById('card-back-face');

            if (state.studyQueue.length === 0) {
                container.classList.add('hidden');
                srsControls.classList.add('hidden');
                emptyState.classList.remove('hidden');
                queueCounter.textContent = 'Còn lại: 0 từ';

                const emptyTitle = document.getElementById('fc-empty-title');
                const emptyDesc = document.getElementById('fc-empty-desc');
                if (state.masteryFilter === 'unmastered') {
                    emptyTitle.textContent = 'Hết từ cần ôn lúc này 🎉';
                    emptyDesc.textContent = nextDueMessage();
                } else {
                    emptyTitle.textContent = 'Không có từ nào trong mục này';
                    emptyDesc.textContent = 'Hãy chuyển sang tab "Chưa thuộc" hoặc "Tất cả" ở thanh lọc phía trên.';
                }
                return;
            }

            container.classList.remove('hidden');
            srsControls.classList.remove('hidden');
            emptyState.classList.add('hidden');

            if (state.isFlipped) {
                frontFace.classList.add('hidden');
                backFace.classList.remove('hidden');
            } else {
                backFace.classList.add('hidden');
                frontFace.classList.remove('hidden');
            }

            const card = state.studyQueue[0];
            const status = getItemStatus(card);
            const isMastered = status === 'mastered';
            queueCounter.textContent = `Còn lại: ${state.studyQueue.length} từ`;

            // Cập nhật nút ✓ Thuộc trên thẻ
            const btnFrontM = document.getElementById('btn-fc-front-mastered');
            const btnBackM = document.getElementById('btn-fc-back-mastered');
            const masteredBtnClass = isMastered
                ? 'px-2.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs active:scale-90 transition shadow'
                : 'px-2.5 py-2 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold active:scale-90 transition';
            btnFrontM.className = masteredBtnClass;
            btnBackM.className = masteredBtnClass;
            btnFrontM.textContent = isMastered ? '✓ Đã thuộc' : '✓ Thuộc';
            btnBackM.textContent = isMastered ? '✓ Đã thuộc' : '✓ Thuộc';
            const starNow = isStarred(card);
            const starFront = document.getElementById('btn-fc-front-star');
            const starBack = document.getElementById('btn-fc-back-star');
            starFront.textContent = starNow ? '⭐' : '☆';
            starBack.textContent = starNow ? '⭐' : '☆';

            // Badge trạng thái
            const badge = document.getElementById('card-status-badge');
            if (status === 'new') {
                badge.textContent = 'Mới';
                badge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-400';
            } else if (status === 'learning') {
                badge.textContent = 'Đang ôn';
                badge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-400';
            } else {
                badge.textContent = 'Đã thuộc';
                badge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400';
            }

            // Điền dữ liệu Mặt Trước (Furigana ẩn hoàn toàn nếu showFurigana = false)
            document.getElementById('fc-front-topic').textContent = card.topic || 'Chung';
            const frontLevel = document.getElementById('fc-front-level');
            frontLevel.textContent = card.level || '';
            frontLevel.classList.toggle('hidden', !card.level);

            document.getElementById('fc-front-term').textContent = card.term;
            const frontReading = document.getElementById('fc-front-reading');
            if (state.showFurigana && card.reading) {
                frontReading.textContent = card.reading;
                frontReading.classList.remove('hidden');
            } else {
                frontReading.classList.add('hidden');
            }

            // Điền dữ liệu Mặt Sau (Luôn hiện cách đọc & nghĩa khi lật thẻ)
            document.getElementById('fc-back-reading').textContent = card.reading || '';
            const backLevel = document.getElementById('fc-back-level');
            backLevel.textContent = card.level || '';
            backLevel.classList.toggle('hidden', !card.level);

            document.getElementById('fc-back-term').textContent = card.term;
            document.getElementById('fc-back-meaning').textContent = card.meaning;

            const exampleBox = document.getElementById('fc-example-box');
            if (card.example || card.example_meaning) {
                exampleBox.classList.remove('hidden');
                document.getElementById('fc-back-example').textContent = card.example || '';
                document.getElementById('fc-back-example-meaning').textContent = card.example_meaning || '';
            } else {
                exampleBox.classList.add('hidden');
            }

            const noteBox = document.getElementById('fc-note-box');
            if (card.note) {
                noteBox.classList.remove('hidden');
                document.getElementById('fc-back-note').textContent = card.note;
            } else {
                noteBox.classList.add('hidden');
            }
            updateSrsButtonHints(card);
        }

        function toggleCurrentCardMastered() {
            if (state.studyQueue.length === 0) return;
            const currentCard = state.studyQueue[0];
            const key = getProgressKey(currentCard);
            const isMastered = getItemStatus(currentCard) === 'mastered';

            if (isMastered) {
                unmarkMasteredKey(key);
                showToast('Đã chuyển về Chưa thuộc', '↩️');
                if (state.masteryFilter === 'mastered') {
                    state.studyQueue.shift();
                    state.isFlipped = false;
                }
            } else {
                markMasteredKey(key);
                showToast('Đã đánh dấu Thuộc ✓ (ôn lại sau ~1 tháng)', '✅');
                if (state.masteryFilter === 'unmastered') {
                    state.studyQueue.shift();
                    state.isFlipped = false;
                }
            }
            updateStatsHeader();
            updateMasteryFilterCounts();
            renderCurrentFlashcard();
            renderList10();
        }

        function flipCard() {
            if (state.studyQueue.length === 0) return;
            state.isFlipped = !state.isFlipped;
            renderCurrentFlashcard();
        }

        function rateCard(rating) {
            if (state.studyQueue.length === 0) return;
            const currentCard = state.studyQueue.shift();
            const p = applyRating(currentCard, rating);

            if (rating === 'again') {
                const insertPos = Math.min(2, state.studyQueue.length);
                state.studyQueue.splice(insertPos, 0, currentCard);
            } else if (rating === 'hard') {
                state.studyQueue.push(currentCard);
            } else if (p.status === 'mastered') {
                showToast(`Đã thuộc ✓ Ôn lại sau ${formatInterval(p.nextReview - Date.now())}`, '✅');
            }

            state.isFlipped = false;
            renderCurrentFlashcard();
            renderList10();
        }

        function toggleFurigana() {
            state.showFurigana = !state.showFurigana;
            savePrefs();
            updateFuriganaButtonStyle();
            renderCurrentFlashcard();
            updateQuizFuriganaDisplay();
            showToast(state.showFurigana ? 'Đã BẬT Furigana / Phiên âm' : 'Đã TẮT Furigana / Phiên âm', 'あ');
        }

        function updateFuriganaButtonStyle() {
            const btnFc = document.getElementById('btn-toggle-furigana');
            const btnQuiz = document.getElementById('btn-quiz-furigana');

            if (state.showFurigana) {
                btnFc.textContent = 'あ Furigana: Bật';
                btnFc.className = 'px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition active:scale-95';
                btnQuiz.textContent = 'あ Furigana: Bật';
                btnQuiz.className = 'px-2.5 py-1.5 rounded-xl bg-emerald-500/20 text-[11px] font-semibold text-emerald-400 border border-emerald-500/30 active:scale-95 transition';
            } else {
                btnFc.textContent = 'あ Furigana: Tắt';
                btnFc.className = 'px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700 transition active:scale-95';
                btnQuiz.textContent = 'あ Furigana: Tắt';
                btnQuiz.className = 'px-2.5 py-1.5 rounded-xl bg-slate-900 text-[11px] font-semibold text-slate-400 border border-slate-700 active:scale-95 transition';
            }
        }

        // =========================================================================
        // 6B. PHÁT ÂM WEB SPEECH API (JA / EN)
        // =========================================================================
        function speakText(text, langCode) {
            if (!text) return;
            try {
                if (!('speechSynthesis' in window)) {
                    showToast('Trình duyệt không hỗ trợ phát âm', '⚠️');
                    return;
                }
                window.speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(text);
                const targetLang = (langCode || state.lang || 'ja').toLowerCase();
                utter.lang = targetLang === 'en' ? 'en-US' : 'ja-JP';
                utter.rate = state.speechRate || 1.0;

                const voices = window.speechSynthesis.getVoices();
                if (voices && voices.length > 0) {
                    const prefix = targetLang === 'en' ? 'en' : 'ja';
                    const savedUri = targetLang === 'en' ? state.voiceEn : state.voiceJa;
                    const matched =
                        (savedUri && voices.find(v => v.voiceURI === savedUri)) ||
                        voices.find(v => v.lang && v.lang.toLowerCase() === utter.lang.toLowerCase()) ||
                        voices.find(v => v.lang && v.lang.toLowerCase().startsWith(prefix));
                    if (matched) utter.voice = matched;
                }

                window.speechSynthesis.speak(utter);
            } catch (err) {
                showToast('Không thể phát âm thanh lúc này', '⚠️');
            }
        }

        function speakCurrentWord() {
            if (state.studyQueue.length === 0) return;
            const card = state.studyQueue[0];
            speakText(card.term, card.lang);
        }

        function speakExample() {
            if (state.studyQueue.length === 0) return;
            const card = state.studyQueue[0];
            const textToSpeak = card.example || card.term;
            speakText(textToSpeak, card.lang);
        }

        function speakQuizWord() {
            if (!state.currentQuizItem) return;
            speakText(state.currentQuizItem.term, state.currentQuizItem.lang);
        }

        function cycleSpeechRate() {
            const rates = [0.7, 0.85, 1.0, 1.2];
            const idx = rates.indexOf(state.speechRate);
            state.speechRate = rates[(idx + 1) % rates.length];
            savePrefs();
            const rateBtn = document.getElementById('btn-speech-rate');
            if (rateBtn) rateBtn.textContent = state.speechRate.toFixed(1) + 'x';
            showToast(`Tốc độ đọc: ${state.speechRate.toFixed(1)}x`, '🔊');
        }

        function setupTouchGestures() {
            const cardEl = document.getElementById('flashcard-container');
            let touchStartX = 0;
            let touchStartY = 0;

            cardEl.addEventListener('touchstart', (e) => {
                touchStartX = e.changedTouches[0].screenX;
                touchStartY = e.changedTouches[0].screenY;
            }, { passive: true });

            cardEl.addEventListener('touchend', (e) => {
                const diffX = e.changedTouches[0].screenX - touchStartX;
                const diffY = e.changedTouches[0].screenY - touchStartY;

                if (Math.abs(diffX) > 70 && Math.abs(diffX) > Math.abs(diffY)) {
                    if (!state.isFlipped) {
                        showToast('Chạm thẻ để xem đáp án trước khi chấm', '👆');
                        return;
                    }
                    if (diffX > 0) {
                        rateCard('easy');
                    } else {
                        rateCard('again');
                    }
                }
            }, { passive: true });
        }

        // =========================================================================
        // 7. TAB LIST 10 TỪ (3 CHẾ ĐỘ: ĐƠN TỪ / ĐƠN NGHĨA / ĐẦY ĐỦ)
        // =========================================================================
        function setList10Mode(mode) {
            state.list10Mode = mode;
            state.revealedIds.clear();
            state.revealAll10 = false;

            const modes = ['word_only', 'meaning_only', 'full'];
            modes.forEach(m => {
                const btn = document.getElementById(`btn-mode-${m}`);
                if (m === mode) {
                    btn.className = 'py-2 px-1.5 rounded-lg text-[11px] font-bold bg-emerald-500 text-slate-950 transition text-center shadow';
                } else {
                    btn.className = 'py-2 px-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white transition text-center';
                }
            });

            const helperBar = document.getElementById('list10-helper-bar');
            const modeHint = document.getElementById('list10-mode-hint');
            const revealBtn = document.getElementById('btn-reveal-all-10');

            if (mode === 'word_only') {
                helperBar.classList.remove('hidden');
                modeHint.textContent = 'Chỉ hiện 10 mặt chữ • Bấm nút 👁️ để xem nghĩa & cách đọc';
                revealBtn.textContent = '👁️ Mở tất cả';
            } else if (mode === 'meaning_only') {
                helperBar.classList.remove('hidden');
                modeHint.textContent = 'Chỉ hiện 10 nghĩa Việt • Tự dịch rồi bấm 👁️ kiểm tra';
                revealBtn.textContent = '👁️ Mở tất cả';
            } else {
                helperBar.classList.add('hidden');
            }

            renderList10();
        }

        function changeList10Page(delta) {
            const activeItems = getActiveFilteredItems();
            const totalPages = Math.max(1, Math.ceil(activeItems.length / 10));
            const newPage = state.list10Page + delta;
            if (newPage >= 0 && newPage < totalPages) {
                state.list10Page = newPage;
                state.revealedIds.clear();
                state.revealAll10 = false;
                document.getElementById('btn-reveal-all-10').textContent = '👁️ Mở tất cả';
                renderList10();
            }
        }

        function jumpToList10Page(pageIdx) {
            state.list10Page = pageIdx;
            state.revealedIds.clear();
            state.revealAll10 = false;
            document.getElementById('btn-reveal-all-10').textContent = '👁️ Mở tất cả';
            renderList10();
        }

        function toggleSingleReveal(idKey, termText, langCode) {
            if (state.revealedIds.has(idKey)) {
                state.revealedIds.delete(idKey);
            } else {
                state.revealedIds.add(idKey);
                if (state.list10Mode === 'meaning_only') {
                    speakText(termText, langCode);
                }
            }
            renderList10();
        }

        function toggleRevealAll10() {
            state.revealAll10 = !state.revealAll10;
            const btn = document.getElementById('btn-reveal-all-10');
            if (state.revealAll10) {
                btn.textContent = '🙈 Ẩn tất cả';
            } else {
                state.revealedIds.clear();
                btn.textContent = '👁️ Mở tất cả';
            }
            renderList10();
        }

        function renderList10() {
            const activeItems = getActiveFilteredItems();
            const container = document.getElementById('list10-container');
            const pillsContainer = document.getElementById('list10-pills');

            const totalPages = Math.max(1, Math.ceil(activeItems.length / 10));
            if (state.list10Page >= totalPages) state.list10Page = 0;

            const startIdx = state.list10Page * 10;
            const slice10 = activeItems.slice(startIdx, startIdx + 10);

            document.getElementById('list10-page-title').textContent = activeItems.length > 0 
                ? `Từ ${startIdx + 1} - ${startIdx + slice10.length}` 
                : 'Không có từ vựng';
            document.getElementById('list10-total-info').textContent = `Trang ${state.list10Page + 1}/${totalPages} (${activeItems.length} từ)`;

            document.getElementById('btn-prev-10').disabled = state.list10Page === 0;
            document.getElementById('btn-next-10').disabled = state.list10Page >= totalPages - 1;

            // Render các nút nhảy nhanh từng nhóm 10 từ
            pillsContainer.innerHTML = '';
            for (let p = 0; p < totalPages; p++) {
                const pStart = p * 10 + 1;
                const pEnd = Math.min((p + 1) * 10, activeItems.length);
                const pill = document.createElement('button');
                const isActive = p === state.list10Page;
                pill.className = isActive 
                    ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500 text-slate-950 whitespace-nowrap shrink-0'
                    : 'px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-400 border border-slate-700 whitespace-nowrap shrink-0';
                pill.textContent = `${pStart}-${pEnd}`;
                pill.onclick = () => jumpToList10Page(p);
                pillsContainer.appendChild(pill);
            }

            if (slice10.length === 0) {
                container.innerHTML = `<div class="text-center py-10 text-xs text-slate-400 bg-slate-800/40 rounded-2xl border border-slate-800">Không có từ vựng nào trong mục "${state.masteryFilter === 'unmastered' ? 'Chưa thuộc' : state.masteryFilter === 'mastered' ? 'Đã thuộc' : state.masteryFilter === 'starred' ? 'Gắn sao' : 'Tất cả'}".</div>`;
                return;
            }

            container.innerHTML = '';
            slice10.forEach((item, idx) => {
                const globalNum = startIdx + idx + 1;
                const itemKey = getProgressKey(item);
                const isMastered = getItemStatus(item) === 'mastered';
                const isRevealed = state.list10Mode === 'full' || state.revealAll10 || state.revealedIds.has(itemKey);
                const starredNow = isStarred(item);

                const card = document.createElement('div');
                card.className = `rounded-2xl p-3.5 sm:p-4 border transition ${isMastered ? 'bg-slate-800/60 border-emerald-500/35' : 'bg-slate-800 border-slate-700/80'}`;

                if (state.list10Mode === 'word_only') {
                    // --- CHẾ ĐỘ 1: ĐƠN TỪ (CHỈ HIỆN MẶT CHỮ THUẦN TÚY, CLICK ĐỂ XEM NGHĨA & CÁCH ĐỌC) ---
                    card.innerHTML = `
                        <div class="flex items-center justify-between gap-2.5">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2.5 flex-wrap">
                                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 text-slate-400 shrink-0">#${globalNum}</span>
                                    <h4 class="text-xl sm:text-2xl font-bold text-white break-words tracking-tight">${esc(item.term)}</h4>
                                </div>

                                <!-- Phần Cách đọc & Nghĩa chỉ hiện khi người dùng bấm nút xem -->
                                ${isRevealed ? `
                                    <div class="mt-2.5 pt-2.5 border-t border-slate-700/70 animate-card-reveal space-y-1">
                                        <div class="flex items-center gap-2 flex-wrap">
                                            <span class="text-sm font-bold text-emerald-400">${esc(item.reading)}</span>
                                            ${item.level ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 font-bold">${esc(item.level)}</span>` : ''}
                                        </div>
                                        <p class="text-sm sm:text-base font-bold text-amber-400 leading-snug break-words">${esc(item.meaning)}</p>
                                        ${item.example ? `<p class="text-xs text-slate-300 pt-1">${esc(item.example)}</p>` : ''}
                                    </div>
                                ` : ''}
                            </div>

                            <div class="flex items-center gap-1.5 shrink-0">
                                <button onclick="toggleSingleReveal(${jsArg(itemKey)}, ${jsArg(item.term)}, ${jsArg(item.lang)})" class="px-2.5 py-2 rounded-xl ${isRevealed ? 'bg-slate-700 text-slate-200' : 'bg-slate-900 text-amber-300 border border-slate-700'} text-xs font-bold active:scale-90 transition" title="Xem nghĩa & cách đọc">
                                    ${isRevealed ? '🙈 Ẩn' : '👁️ Nghĩa'}
                                </button>
                                <button onclick="speakText(${jsArg(item.term)}, ${jsArg(item.lang)})" class="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center border border-slate-700 active:scale-90 transition" title="Phát âm">
                                    🔊
                                </button>
                                <button onclick="toggleQuickStar(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${starredNow ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} flex items-center justify-center text-sm active:scale-90 transition" title="Gắn sao từ khó">${starredNow ? '⭐' : '☆'}</button>
                                <button onclick="toggleQuickMastered(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${isMastered ? 'bg-emerald-500 text-slate-950 font-bold shadow' : 'bg-slate-900 text-slate-400 border border-slate-700'} flex items-center justify-center text-xs active:scale-90 transition" title="Xác nhận đã thuộc">
                                    ✓
                                </button>
                            </div>
                        </div>
                    `;
                } else if (state.list10Mode === 'meaning_only') {
                    // --- CHẾ ĐỘ 2: ĐƠN NGHĨA VIỆT (CHỈ HIỆN NGHĨA ĐỂ TỰ DỊCH SANG NHẬT/ANH) ---
                    card.innerHTML = `
                        <div class="flex items-start justify-between gap-2.5">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 mb-1">
                                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 text-amber-400">#${globalNum}</span>
                                    <span class="text-[10px] text-slate-400">${esc(item.topic)} ${item.level ? `• ${esc(item.level)}` : ''}</span>
                                </div>

                                <p class="text-base sm:text-lg font-bold text-white leading-snug break-words">
                                    ${esc(item.meaning)}
                                </p>

                                ${isRevealed ? `
                                    <div class="mt-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 animate-card-reveal">
                                        <div class="flex items-center gap-2 flex-wrap">
                                            <span class="text-lg font-bold text-emerald-400">${esc(item.term)}</span>
                                            <span class="text-xs text-slate-300 font-medium">${esc(item.reading)}</span>
                                        </div>
                                        ${item.example ? `<p class="text-xs text-slate-300 mt-1">${esc(item.example)}</p>` : ''}
                                    </div>
                                ` : ''}
                            </div>

                            <div class="flex items-center gap-1.5 shrink-0">
                                <button onclick="toggleSingleReveal(${jsArg(itemKey)}, ${jsArg(item.term)}, ${jsArg(item.lang)})" class="px-2.5 py-2 rounded-xl ${isRevealed ? 'bg-slate-700 text-slate-200' : 'bg-amber-400 text-slate-950 font-bold'} text-xs active:scale-90 transition">
                                    ${isRevealed ? '🙈 Ẩn' : '👁️ Từ'}
                                </button>
                                <button onclick="toggleQuickStar(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${starredNow ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} flex items-center justify-center text-sm active:scale-90 transition" title="Gắn sao từ khó">${starredNow ? '⭐' : '☆'}</button>
                                <button onclick="toggleQuickMastered(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${isMastered ? 'bg-emerald-500 text-slate-950 font-bold shadow' : 'bg-slate-900 text-slate-400 border border-slate-700'} flex items-center justify-center text-xs active:scale-90 transition" title="Xác nhận đã thuộc">
                                    ✓
                                </button>
                            </div>
                        </div>
                    `;
                } else {
                    // --- CHẾ ĐỘ 3: ĐẦY ĐỦ (HIỂN THỊ TỪ + CÁCH ĐỌC + NGHĨA + VÍ DỤ) ---
                    card.innerHTML = `
                        <div class="flex items-start justify-between gap-3">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 text-slate-400">#${globalNum}</span>
                                    <h4 class="text-lg sm:text-xl font-bold text-white break-words">${esc(item.term)}</h4>
                                    <span class="text-xs sm:text-sm text-emerald-400 font-medium">${esc(item.reading)}</span>
                                    ${item.level ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 font-bold">${esc(item.level)}</span>` : ''}
                                </div>
                                <p class="text-sm sm:text-base font-bold text-amber-400 mt-1.5 leading-snug break-words">
                                    ${esc(item.meaning)}
                                </p>
                                ${item.example ? `
                                    <div class="mt-2 pt-2 border-t border-slate-700/60 text-xs space-y-0.5">
                                        <p class="text-slate-200">${esc(item.example)}</p>
                                        <p class="text-slate-400 italic">${esc(item.example_meaning)}</p>
                                    </div>
                                ` : ''}
                            </div>

                            <div class="flex flex-col gap-1.5 shrink-0">
                                <button onclick="speakText(${jsArg(item.term)}, ${jsArg(item.lang)})" class="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center border border-slate-700 active:scale-90 transition" title="Nghe phát âm">
                                    🔊
                                </button>
                                <button onclick="toggleQuickStar(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${starredNow ? 'bg-amber-500/20 border border-amber-500/50' : 'bg-slate-900 border border-slate-700'} flex items-center justify-center text-sm active:scale-90 transition" title="Gắn sao từ khó">${starredNow ? '⭐' : '☆'}</button>
                                <button onclick="toggleQuickMastered(${jsArg(itemKey)})" class="w-9 h-9 rounded-xl ${isMastered ? 'bg-emerald-500 text-slate-950 font-bold shadow' : 'bg-slate-900 text-slate-400 border border-slate-700'} flex items-center justify-center text-xs active:scale-90 transition" title="Xác nhận đã thuộc">
                                    ✓
                                </button>
                            </div>
                        </div>
                    `;
                }

                container.appendChild(card);
            });
        }

        function toggleQuickMastered(itemKey) {
            const cur = progressMap[itemKey];
            const isMastered = !!cur && cur.status === 'mastered' && !(cur.nextReview && cur.nextReview <= Date.now());
            if (isMastered) {
                unmarkMasteredKey(itemKey);
                showToast('Đã đưa về Chưa thuộc', '↩️');
            } else {
                markMasteredKey(itemKey);
                showToast('Đã đánh dấu Đã thuộc ✓', '✅');
            }
            updateStatsHeader();
            updateMasteryFilterCounts();
            renderList10();
            resetStudyQueue();
        }

        // =========================================================================
        function toggleQuizDirection() {
            const idx = QUIZ_MODES.findIndex(m => m.id === state.quizDir);
            const next = QUIZ_MODES[(idx + 1) % QUIZ_MODES.length];
            state.quizDir = next.id;
            document.getElementById('btn-quiz-dir').textContent = next.label;
            generateQuizQuestion();
        }

        function updateQuizFuriganaDisplay() {
            const quizSub = document.getElementById('quiz-sub');
            const item = state.currentQuizItem;
            if (!item) return;

            if (state.quizDir === 'WORD_TO_MEANING') {
                if (state.showFurigana && item.reading) {
                    quizSub.textContent = item.reading;
                    quizSub.classList.remove('hidden');
                } else {
                    quizSub.classList.add('hidden');
                }
            } else if (state.quizDir === 'MEANING_TO_WORD') {
                quizSub.textContent = 'Chọn từ vựng tương ứng';
                quizSub.classList.remove('hidden');
            } else if (state.quizDir === 'LISTEN_TO_MEANING') {
                quizSub.textContent = 'Bấm 🔊 để nghe lại';
                quizSub.classList.remove('hidden');
            } else { // TYPE_WORD
                quizSub.textContent = item.lang === 'en'
                    ? `${item.term.length} chữ cái, bắt đầu bằng "${item.term[0]}"`
                    : 'Gõ chữ Hán/kana hoặc cách đọc (hiragana)';
                quizSub.classList.remove('hidden');
            }
        }

        function generateQuizQuestion() {
            const activeItems = getActiveFilteredItems();
            const optionsContainer = document.getElementById('quiz-options');
            const typeBox = document.getElementById('quiz-type-box');
            document.getElementById('quiz-streak').textContent = `${state.quizStreak} câu`;
            const isType = state.quizDir === 'TYPE_WORD';
            document.getElementById('btn-quiz-dir').textContent = (QUIZ_MODES.find(m => m.id === state.quizDir) || QUIZ_MODES[0]).label;

            if (activeItems.length < 1) {
                document.getElementById('quiz-question').textContent = 'Không đủ từ để trắc nghiệm';
                document.getElementById('quiz-sub').classList.add('hidden');
                optionsContainer.innerHTML = '';
                typeBox.classList.add('hidden');
                state.currentQuizItem = null;
                return;
            }

            state.quizAnswered = false;
            state.typeWrongCounted = false;
            const correctItem = pickQuizItem(activeItems);
            state.currentQuizItem = correctItem;

            document.getElementById('quiz-topic').textContent = correctItem.topic || 'Từ vựng';
            const questionEl = document.getElementById('quiz-question');
            if (state.quizDir === 'WORD_TO_MEANING') questionEl.textContent = correctItem.term;
            else if (state.quizDir === 'LISTEN_TO_MEANING') questionEl.textContent = '🎧 Nghe và chọn nghĩa';
            else questionEl.textContent = correctItem.meaning; // MEANING_TO_WORD & TYPE_WORD
            updateQuizFuriganaDisplay();

            optionsContainer.innerHTML = '';
            if (isType) {
                optionsContainer.classList.add('hidden');
                typeBox.classList.remove('hidden');
                const input = document.getElementById('quiz-type-input');
                input.value = '';
                setTypeFeedback('', true);
                if (state.activeTab === 'quiz') setTimeout(() => input.focus(), 50);
                return;
            }
            optionsContainer.classList.remove('hidden');
            typeBox.classList.add('hidden');

            const distractors = pickDistractors(correctItem, 3, state.quizDir);
            if (distractors.length < 1) {
                questionEl.textContent = 'Cần ít nhất 2 từ khác nhau để trắc nghiệm';
                return;
            }
            const choices = [correctItem, ...distractors].sort(() => 0.5 - Math.random());

            choices.forEach(choice => {
                const btn = document.createElement('button');
                setQuizOptionStyle(btn, 'normal');
                const labelText = (state.quizDir === 'MEANING_TO_WORD')
                    ? `${choice.term}${(state.showFurigana && choice.reading) ? ` (${choice.reading})` : ''}`
                    : choice.meaning;
                const label = document.createElement('span');
                label.className = 'break-words';
                label.textContent = labelText;
                const icon = document.createElement('span');
                icon.className = 'status-icon shrink-0';
                btn.appendChild(label);
                btn.appendChild(icon);
                const isCorrect = choice === correctItem;
                btn.dataset.correct = isCorrect ? '1' : '0';
                btn.onclick = () => checkQuizAnswer(btn, isCorrect);
                optionsContainer.appendChild(btn);
            });

            if (state.quizDir === 'LISTEN_TO_MEANING') setTimeout(speakQuizWord, 250);
        }

        function checkQuizAnswer(selectedBtn, isCorrect) {
            if (state.quizAnswered) return;
            state.quizAnswered = true;
            const item = state.currentQuizItem;
            const allBtns = document.getElementById('quiz-options').querySelectorAll('button');

            revealQuizAnswerInfo();

            if (isCorrect) {
                state.quizStreak++;
                setQuizOptionStyle(selectedBtn, 'right');
                selectedBtn.querySelector('.status-icon').textContent = '✅';
                speakQuizWord();
            } else {
                state.quizStreak = 0;
                setQuizOptionStyle(selectedBtn, 'wrong');
                selectedBtn.querySelector('.status-icon').textContent = '❌';
                allBtns.forEach(btn => {
                    if (btn.dataset.correct === '1') {
                        setQuizOptionStyle(btn, 'reveal');
                        btn.querySelector('.status-icon').textContent = '✅';
                    }
                });
            }
            onQuizResult(item, isCorrect);
        }

        // =========================================================================
        // 10. NHẬP / XUẤT DỮ LIỆU JSON & CSV
        // =========================================================================
        function exportData(format) {
            if (allItems.length === 0) {
                showToast('Kho từ trống', '⚠️');
                return;
            }

            let content = '';
            let mimeType = '';
            let filename = format === 'json' ? 'vocab_data.json' : `vocab_export_${new Date().toISOString().slice(0,10)}.csv`;

            if (format === 'json') {
                content = JSON.stringify(allItems, null, 2);
                mimeType = 'application/json';
            } else {
                const headers = ['id', 'lang', 'topic', 'term', 'reading', 'meaning', 'level', 'example', 'example_meaning', 'note'];
                const rows = allItems.map(item => 
                    headers.map(h => `"${(item[h] || '').toString().replace(/"/g, '""')}"`).join(',')
                );
                content = '\uFEFF' + [headers.join(','), ...rows].join('\n');
                mimeType = 'text/csv;charset=utf-8;';
            }

            const blob = new Blob([content], { type: mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            showToast(`Đã tải xuống ${filename}`, '📥');
        }

        function handleFileImport(event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = function(e) {
                const text = e.target.result;
                const lower = file.name.toLowerCase();
                if (lower.endsWith('.json') || lower.endsWith('.txt')) {
                    let parsed;
                    try {
                        parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
                    } catch (err) {
                        if (lower.endsWith('.txt')) { importCSV(text, file.name); event.target.value = ''; return; }
                        showToast('File JSON sai định dạng (dấu phẩy thừa? ngoặc full-width?). Chạy tools/check_data.py để biết dòng lỗi', '❌');
                        event.target.value = '';
                        return;
                    }
                    try {
                        // File roadmap / động từ bất quy tắc thì chuyển sang đúng tab tiếng Anh
                        if (typeof routeEnglishImport === 'function' && routeEnglishImport(parsed, file.name)) { event.target.value = ''; return; }
                        const arr = Array.isArray(parsed) ? parsed : (parsed.items || []);
                        if (!Array.isArray(arr) || arr.length === 0) throw new Error('empty');
                        const items = arr.map((item, idx) => normalizeItem(item, idx)).filter(i => i.term && i.meaning);
                        if (!items.length) throw new Error('no valid rows');
                        applyImportedItems(items, file.name);
                    } catch (err) {
                        showToast('File không đúng form từ vựng (mỗi dòng cần term và meaning). Nếu là file Bunpo, hãy nhập ở tab Bunpo', '❌');
                    }
                } else if (lower.endsWith('.csv')) {
                    importCSV(text, file.name);
                } else {
                    showToast('Chỉ nhận file .json, .csv hoặc .txt', '⚠️');
                }
                event.target.value = '';
            };
            reader.readAsText(file);
        }

        function parseCSVLine(line) {
            const result = [];
            let cur = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"') inQuotes = !inQuotes;
                else if (char === ',' && !inQuotes) { result.push(cur.trim()); cur = ''; }
                else cur += char;
            }
            result.push(cur.trim());
            return result;
        }

        function importCSV(csvText, fileName = 'CSV') {
            const lines = csvText.split(/\r?\n/).filter(l => l.trim() !== '');
            if (lines.length < 2) {
                showToast('Không đọc được dữ liệu từ CSV', '⚠️');
                return;
            }

            const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/^\uFEFF/, ''));
            const imported = [];

            for (let i = 1; i < lines.length; i++) {
                const cols = parseCSVLine(lines[i]);
                const obj = {};
                headers.forEach((h, idx) => { obj[h] = cols[idx] || ''; });
                const norm = normalizeItem(obj, i);
                if (norm.term && norm.meaning) imported.push(norm);
            }

            if (imported.length > 0) applyImportedItems(imported, fileName);
            else showToast('Không đọc được dữ liệu từ CSV', '⚠️');
        }

        function resetAllProgress() {
            if (!confirm('Đặt lại TOÀN BỘ tiến độ học (trạng thái thuộc, lịch ôn, gắn sao)?\nHãy sao lưu trước nếu cần. Thống kê ngày học vẫn được giữ.')) return;
            progressMap = {};
            try { localStorage.removeItem(PROGRESS_KEY); } catch (e) { /* bỏ qua */ }
            updateStatsHeader();
            updateMasteryFilterCounts();
            resetStudyQueue();
            renderList10();
            showToast('Đã đặt lại toàn bộ tiến độ học', '🔄');
        }

        window.addEventListener('DOMContentLoaded', initApp);


        // =====================================================================
        // DÙNG OFFLINE: lưu sẵn mọi file cần thiết vào cache của service worker
        // =====================================================================
        function offlineUrlList() {
            const bBase = (typeof bunpoBase !== 'undefined') ? bunpoBase : './data/bunpo';
            const base = ['./', './index.html', './style.css', './app.js', './bunpo.js', './pairs.js', './irregular.js', './roadmap.js', './manifest.webmanifest',
                './icon-192.png', './icon-512.png', `${bBase}/index.json`];
            const cats = (typeof bunpoIndex !== 'undefined' ? bunpoIndex : []).map(e => `${bBase}/${e.file}`);
            const external = [...document.querySelectorAll('script[src], link[rel="stylesheet"][href]')]
                .map(el => el.src || el.href)
                .filter(u => u && new URL(u, location.href).origin !== location.origin);
            const eng = ['./data/english/index.json'];
    if (typeof englishData !== 'undefined' && englishData.index) {
        Object.values(englishData.index).forEach(v => { if (v && v.file) eng.push(`./data/english/${v.file}`); });
    }
    const local = [...base, ...vocabUrlList, ...cats, ...eng].map(u => new URL(u, location.href).href);
            return [...new Set([...local, ...external])];
        }

        async function countCachedUrls(urls) {
            let n = 0;
            const missing = [];
            for (const u of urls) {
                const url = new URL(u);
                const key = url.origin === location.origin ? url.origin + url.pathname : url.href;
                if (await caches.match(key)) n++;
                else missing.push(url.origin === location.origin ? url.pathname.split('/').pop() || '/' : url.hostname);
            }
            return { n, missing };
        }

        async function renderOfflineStatus() {
            const el = document.getElementById('offline-status');
            if (!el) return;
            if (!('serviceWorker' in navigator) || !('caches' in window) || !/^https?:$/.test(location.protocol)) {
                el.textContent = 'Tính năng offline chỉ hoạt động khi mở web qua https (GitHub Pages / Cloudflare), không dùng được khi mở file trực tiếp từ máy.';
                return;
            }
            try {
                const urls = offlineUrlList();
                const { n, missing } = await countCachedUrls(urls);
                el.textContent = missing.length === 0
                    ? `✅ Sẵn sàng offline: ${n}/${urls.length} file đã được lưu.`
                    : `⚠️ Mới lưu ${n}/${urls.length} file (còn thiếu: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}). Bấm nút bên dưới khi có mạng để lưu đủ.`;
            } catch (e) {
                el.textContent = 'Không kiểm tra được trạng thái offline.';
            }
        }

        async function prefetchOffline() {
            if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
                showToast('Chỉ dùng được khi mở web qua https', '⚠️');
                return;
            }
            const el = document.getElementById('offline-status');
            try {
                const reg = await navigator.serviceWorker.ready;
                const sw = reg.active;
                if (!sw) throw new Error('no service worker');
                if (el) el.textContent = '⏳ Đang tải các file...';
                await fetchBunpoFromServer(false); // lấy danh sách nhóm Bunpo mới nhất trước
                const urls = offlineUrlList();
                const result = await new Promise((resolve, reject) => {
                    const ch = new MessageChannel();
                    const timer = setTimeout(() => reject(new Error('timeout')), 30000);
                    ch.port1.onmessage = e => { clearTimeout(timer); resolve(e.data); };
                    sw.postMessage({ type: 'PREFETCH', urls }, [ch.port2]);
                });
                await renderOfflineStatus();
                showToast(result.fail
                    ? `Đã lưu ${result.ok} file, ${result.fail} file lỗi`
                    : `Đã lưu ${result.ok} file để dùng offline`, result.fail ? '⚠️' : '📴');
            } catch (e) {
                showToast('Chưa tải sẵn được. Hãy kiểm tra kết nối mạng.', '⚠️');
                renderOfflineStatus();
            }
        }
