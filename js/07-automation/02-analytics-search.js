// Savings goals, study analytics charts, global search (Cmd/Ctrl+K style), task dependencies.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".
    // SAVINGS GOAL
    // ============================================================
    function getSavingsGoals() { const stored = safeStorage('savingsGoals', []); return Array.isArray(stored) ? stored.filter(item => item && typeof item === 'object') : []; }
    function saveSavingsGoals(d) { localStorage.setItem('savingsGoals', JSON.stringify(d)); syncToCloud(); }
    function openSavingsGoalModal() { renderSavingsGoals(); openModal('savingsGoalModal'); }

    function addSavingsGoal() {
        const nameInput = document.getElementById('goalNameInput');
        const emojiInput = document.getElementById('goalEmojiInput');
        const targetInput = document.getElementById('goalTargetInput');
        const savedInput = document.getElementById('goalSavedInput');
        const deadlineInput = document.getElementById('goalDeadlineInput');
        if (!nameInput || !emojiInput || !targetInput || !savedInput || !deadlineInput) {
            return showToast('Savings goal form unavailable.', 'error');
        }
        const name = nameInput.value.trim();
        const emoji = emojiInput.value.trim() || '🎯';
        const target = Number(targetInput.value);
        const saved = Number(savedInput.value) || 0;
        const deadline = deadlineInput.value;
        if(!name || !target) return showToast('Enter goal name & target!', 'error');
        const goals = getSavingsGoals();
        goals.unshift({id:Date.now(), name, emoji, target, saved, deadline});
        saveSavingsGoals(goals); renderSavingsGoals();
        nameInput.value = '';
        targetInput.value = '';
        savedInput.value = '';
        hapticFeedback('success'); showToast('Goal added! 🎯', 'success');
    }

    function addToGoal(id, amount) {
        const goals = getSavingsGoals(); const g = goals.find(x => x.id === id);
        if(g) g.saved = Math.min(g.target, g.saved + amount);
        saveSavingsGoals(goals); renderSavingsGoals();
        hapticFeedback('success');
    }

    function renderSavingsGoals() {
        const c = document.getElementById('savingsGoalList'); if(!c) return;
        const goals = getSavingsGoals();
        c.innerHTML = goals.map(g => {
            const goalId = Number(g.id);
            const saved = Number(g.saved);
            const target = Number(g.target);
            if (!Number.isSafeInteger(goalId) || goalId < 0 || !Number.isFinite(saved) || !Number.isFinite(target) || target <= 0) return '';
            const safeSaved = Math.max(0, saved);
            const pct = Math.max(0, Math.min(100, Math.round((safeSaved/target)*100)));
            const color = pct >= 100 ? '#34c759' : pct >= 60 ? '#007aff' : pct >= 30 ? '#ff9500' : '#ff3b30';
            const deadlineTime = g.deadline ? new Date(g.deadline).getTime() : NaN;
            const daysLeft = Number.isFinite(deadlineTime) ? Math.ceil((deadlineTime-new Date())/86400000) : null;
            return `<div class="savings-goal-card" style="background:#f2f2f7;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;">
                    <div><h4 style="margin:0;font-size:16px;">${sanitizeHTML(g.emoji||'')} ${sanitizeHTML(g.name||'')}</h4>
                        <p style="margin:3px 0 0;font-size:12px;color:#8e8e93;">₹${safeSaved.toLocaleString('en-IN')} / ₹${target.toLocaleString('en-IN')}${daysLeft!==null?` · ${daysLeft}d left`:''}</p>
                    </div>
                    <div style="text-align:right;">
                        <span style="font-size:20px;font-weight:800;color:${color}">${pct}%</span><br>
                        <button onclick="deleteGoal(${goalId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:13px;">✖ Remove</button>
                    </div>
                </div>
                <div class="project-progress-track" style="height:8px;"><div class="project-progress-fill" style="width:${pct}%;background:${color}"></div></div>
                ${pct < 100 ? `<div style="display:flex;gap:6px;margin-top:10px;">
                    <button onclick="addToGoal(${goalId},500)" style="flex:1;background:var(--primary);color:white;border:none;border-radius:8px;padding:7px;font-weight:700;cursor:pointer;font-size:12px;">+₹500</button>
                    <button onclick="addToGoal(${goalId},1000)" style="flex:1;background:var(--primary);color:white;border:none;border-radius:8px;padding:7px;font-weight:700;cursor:pointer;font-size:12px;">+₹1000</button>
                    <button onclick="addToGoal(${goalId},5000)" style="flex:1;background:var(--primary);color:white;border:none;border-radius:8px;padding:7px;font-weight:700;cursor:pointer;font-size:12px;">+₹5000</button>
                </div>` : '<p style="text-align:center;color:#34c759;font-weight:800;margin:8px 0 0;">🎉 Goal Achieved!</p>'}
            </div>`;
        }).join('') || emptyStateHTML('🎯', 'No savings goals yet.');
    }

    function deleteGoal(id) { saveSavingsGoals(getSavingsGoals().filter(x=>x.id!==id)); renderSavingsGoals(); }

    // ============================================================
    // STUDY ANALYTICS CHARTS
    // ============================================================
    let studySubjectChartInst = null, studyDailyChartInst = null;

    // Merged into the Student Mode page (same studentData, no reason for a
    // separate modal) — kept under its original name for anyone who already
    // pinned it before the merge. switchPage('student') already triggers
    // renderStudyAnalytics() itself (see js/01-core/02-navigation-auth.js),
    // so nothing further needed here.
    function openStudyAnalyticsModal() {
        switchPage('student');
    }

    function renderStudyAnalytics() {
        const d = getStudentData();
        const totalHours = d.subjects.reduce((s,sub) => s+(sub.studyHours||0), 0);
        const topSub = d.subjects.reduce((best,sub) => (!best||sub.studyHours>best.studyHours)?sub:best, null);
        const thEl = document.getElementById('studyTotalHours');
        const tsEl = document.getElementById('studyTopSubject');
        if(thEl) thEl.innerText = totalHours + 'h';
        if(tsEl) tsEl.innerText = topSub ? topSub.name : '—';

        // Subject pie chart
        const pieCtx = document.getElementById('studySubjectChart')?.getContext('2d');
        if(pieCtx && d.subjects.length) {
            if(studySubjectChartInst) studySubjectChartInst.destroy();
            studySubjectChartInst = new Chart(pieCtx, {
                type:'doughnut',
                data:{ labels:d.subjects.map(s=>s.name), datasets:[{data:d.subjects.map(s=>s.studyHours||0), backgroundColor:d.subjects.map(s=>s.color), borderWidth:0}] },
                options:{ plugins:{ legend:{ position:'right', labels:{ font:{ size:11 } } } }, cutout:'55%' }
            });
        }

        // Daily study trend (using pomodoroHistory tagged with subject)
        const pomoHist = safeStorage('pomodoroHistory', []);
        const last7 = [...Array(7)].map((_,i) => { const d = new Date(); d.setDate(d.getDate()-(6-i)); return formatDateLocal(d); });
        const dailyMins = last7.map(date => pomoHist.filter(h=>h.date===date).reduce((s,h)=>s+h.mins,0));
        const barCtx = document.getElementById('studyDailyChart')?.getContext('2d');
        if(barCtx) {
            if(studyDailyChartInst) studyDailyChartInst.destroy();
            studyDailyChartInst = new Chart(barCtx, {
                type:'bar',
                data:{ labels:last7.map(d=>d.slice(5)), datasets:[{label:'Focus min', data:dailyMins, backgroundColor:'#007aff', borderRadius:6}] },
                options:{ scales:{ y:{ beginAtZero:true } }, plugins:{ legend:{ display:false } } }
            });
        }

        // Exam readiness
        const container = document.getElementById('examReadinessContainer'); if(!container) return;
        const now = new Date(); now.setHours(0,0,0,0);
        const upcoming = (d.exams||[]).filter(e=>new Date(e.date)>=now).sort((a,b)=>new Date(a.date)-new Date(b.date));
        if(!upcoming.length) { container.innerHTML=''; return; }
        container.innerHTML = '<h5 style="font-size:11px;color:#8e8e93;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;margin:0 0 8px">📊 Exam Readiness</h5>' +
            upcoming.slice(0,3).map(e => {
                const days = Math.ceil((new Date(e.date)-now)/86400000);
                const readiness = Math.min(100, Math.round((totalHours * 3) + (days > 30 ? 30 : days)));
                const color = readiness >= 70 ? '#34c759' : readiness >= 40 ? '#ff9500' : '#ff3b30';
                return `<div style="background:#f2f2f7;border-radius:12px;padding:12px;margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                        <b style="font-size:13px">${sanitizeHTML(e.emoji||'')} ${sanitizeHTML(e.name||'')}</b>
                        <span style="font-weight:800;color:${color}">${readiness}% Ready</span>
                    </div>
                    <div class="project-progress-track"><div class="project-progress-fill" style="width:${readiness}%;background:${color}"></div></div>
                    <p style="margin:5px 0 0;font-size:11px;color:#8e8e93">${days} days left</p>
                </div>`;
            }).join('');
    }


    // ============================================================
    // GLOBAL SEARCH
    // ============================================================
    let globalSearchFilter = 'all';

    function openGlobalSearch() {
        openModal('globalSearchModal');
        setTimeout(() => {
            const el = document.getElementById('globalSearchInput');
            if(el) { el.value = ''; el.focus(); }
            document.getElementById('globalSearchResults').innerHTML = '';
        }, 100);
    }

    function setGlobalFilter(filter, btn) {
        globalSearchFilter = filter;
        document.querySelectorAll('#globalSearchFilters .fin-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        runGlobalSearch();
    }

    function runGlobalSearch() {
        const q = (document.getElementById('globalSearchInput')?.value || '').toLowerCase().trim();
        const container = document.getElementById('globalSearchResults');
        if(!container) return;
        if(!q) { container.innerHTML = '<p style="text-align:center;color:#8e8e93;font-size:13px;padding:20px">Type to search across all modules</p>'; return; }

        const results = [];
        const f = globalSearchFilter;

        if(f === 'all' || f === 'tasks') {
            const reminders = safeStorage('reminders', []);
            reminders.filter(r => (typeof r.task === 'string' && r.task.toLowerCase().includes(q)) || (typeof r.notes === 'string' && r.notes.toLowerCase().includes(q))).slice(0,8).forEach(r => {
                results.push({ type:'Task', icon:'📋', title:r.task, sub:typeof r.time === 'string' ? r.time.slice(0,10) : '', color:'#007aff', kind:'task', id:r.id });
            });
        }
        if(f === 'all' || f === 'notes') {
            const notes = safeStorage('quickNotes', []);
            notes.filter(n => typeof n.text === 'string' && n.text.toLowerCase().includes(q)).slice(0,5).forEach(n => {
                results.push({ type:'Note', icon:'📝', title:n.text.slice(0,60), sub:typeof n.created === 'string' ? n.created.slice(0,10) : '', color:'#ff9500', kind:'notes' });
            });
            const journal = safeStorage('journalEntries', {});
            Object.entries(journal).filter(([_,e]) => e && typeof e === 'object' && typeof e.text === 'string' && e.text.toLowerCase().includes(q)).slice(0,3).forEach(([date,e]) => {
                results.push({ type:'Journal', icon:'📓', title:e.text.slice(0,60), sub:date, color:'#5e5ce6', kind:'journal' });
            });
        }
        if(f === 'all' || f === 'finance') {
            const fin = getFinData();
            [...fin.expenses, ...fin.income].filter(e => typeof e.name === 'string' && e.name.toLowerCase().includes(q)).slice(0,5).forEach(e => {
                results.push({ type:e.type==='income'?'Income':'Expense', icon:e.type==='income'?'💵':'💸', title:e.name, sub:'Rs '+Number(e.amount).toLocaleString('en-IN')+' · '+e.date, color:e.type==='income'?'#34c759':'#ff3b30', kind:'finance' });
            });
        }
        if(f === 'all' || f === 'journal') {
            const bdays = safeStorage('birthdays', []);
            bdays.filter(b => typeof b.name === 'string' && b.name.toLowerCase().includes(q)).forEach(b => {
                results.push({ type:'Birthday', icon:'🎂', title:b.name, sub:b.date, color:'#ff2d55', kind:'birthday' });
            });
        }

        if(!results.length) { container.innerHTML = emptyStateHTML('🔍', 'No results found for "' + sanitizeHTML(q) + '"'); return; }
        container.innerHTML = results.map(r => {
            const resultId = r.kind === 'task' ? Number(r.id) : '';
            if (r.kind === 'task' && (!Number.isSafeInteger(resultId) || resultId < 0)) return '';
            return '<div data-search-action="' + sanitizeHTML(r.kind) + '" data-search-id="' + resultId + '" role="button" tabindex="0" style="display:flex;align-items:center;gap:12px;padding:12px;background:#f2f2f7;border-radius:12px;margin-bottom:8px;cursor:pointer;">' +
                '<div style="width:36px;height:36px;border-radius:10px;background:' + r.color + '22;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">' + sanitizeHTML(r.icon||'') + '</div>' +
                '<div style="flex:1;min-width:0;">' +
                    '<div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + sanitizeHTML(r.title||'') + '</div>' +
                    '<div style="font-size:11px;color:#8e8e93;">' + sanitizeHTML(r.type||'') + ' · ' + sanitizeHTML(String(r.sub||'')) + '</div>' +
                '</div>' +
            '</div>';
        }).join('');
        container.querySelectorAll('[data-search-action]').forEach(result => {
            const activate = () => invokeGlobalSearchAction(result.getAttribute('data-search-action'), result.getAttribute('data-search-id'));
            result.addEventListener('click', activate);
            result.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    activate();
                }
            });
        });
    }

    function invokeGlobalSearchAction(kind, id) {
        switch (kind) {
            case 'task': {
                const taskId = Number(id);
                if (Number.isSafeInteger(taskId) && taskId >= 0) editReminder(taskId);
                break;
            }
            case 'notes': openQuickNotesModal(); break;
            case 'journal': switchPage('journal'); break;
            case 'finance': switchPage('finance'); break;
            case 'birthday': openBirthdayModal(); break;
            default: return;
        }
        closeModal('globalSearchModal');
    }

    // ============================================================
    // TASK DEPENDENCIES
    // ============================================================
    function openTaskDepsModal() {
        const reminders = safeStorage('reminders', []);
        const active = reminders.filter(r => r.status !== 'completed' && !r.archived);
        const makeOpts = () => active.map(r => { const taskId = Number(r.id); return Number.isSafeInteger(taskId) && taskId >= 0 ? `<option value="${taskId}">${sanitizeHTML(String(r.task||'').slice(0,40))}</option>` : ''; }).join('');
        const blockedEl = document.getElementById('depBlockedTask');
        const requiredEl = document.getElementById('depRequiredTask');
        if (blockedEl) blockedEl.innerHTML = makeOpts();
        if (requiredEl) requiredEl.innerHTML = makeOpts();
        renderDependenciesList();
        openModal('taskDepsModal');
    }

    function addDependency() {
        const blockedEl = document.getElementById('depBlockedTask');
        const requiredEl = document.getElementById('depRequiredTask');
        if (!blockedEl || !requiredEl) return showToast('Dependency form unavailable.', 'error');
        const blocked = Number(blockedEl.value);
        const required = Number(requiredEl.value);
        if (!Number.isSafeInteger(blocked) || blocked < 0 || !Number.isSafeInteger(required) || required < 0) return showToast('Select valid tasks first!', 'error');
        if(blocked === required) return showToast('Cannot depend on itself!', 'error');
        let deps = safeStorage('taskDeps', []);
        if(deps.find(d => d.blocked === blocked && d.required === required)) return showToast('Dependency already exists!', 'error');
        deps.push({ id:Date.now(), blocked, required });
        localStorage.setItem('taskDeps', JSON.stringify(deps));
        renderDependenciesList();
        loadReminders();
        syncToCloud();
        hapticFeedback('success');
        showToast('Dependency added! 🔗', 'success');
    }

    function renderDependenciesList() {
        const container = document.getElementById('dependenciesList'); if(!container) return;
        const storedDeps = safeStorage('taskDeps', []);
        const deps = Array.isArray(storedDeps) ? storedDeps.filter(item => item && typeof item === 'object') : [];
        const reminders = safeStorage('reminders', []);
        const getTitle = id => sanitizeHTML(String(reminders.find(r => Number(r.id) === Number(id))?.task || 'Deleted Task').slice(0,30));
        container.innerHTML = deps.map(d => {
            const dependencyId = Number(d.id);
            if (!Number.isSafeInteger(dependencyId) || dependencyId < 0) return '';
            return `
            <div style="background:#f2f2f7;border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:12px;">🔒 <b>${getTitle(d.blocked)}</b><br><span style="color:#8e8e93;font-size:11px;">needs: ${getTitle(d.required)}</span></span>
                <button onclick="removeDependency(${dependencyId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px;">✖</button>
            </div>`;
        }).join('') || emptyStateHTML('🔗', 'No dependencies set.');
    }

    function removeDependency(id) {
        const deps = safeStorage('taskDeps', []).filter(d => d.id !== id);
        localStorage.setItem('taskDeps', JSON.stringify(deps));
        renderDependenciesList(); loadReminders(); syncToCloud();
    }

    function isTaskBlocked(taskId) {
        const deps = safeStorage('taskDeps', []);
        const reminders = safeStorage('reminders', []);
        return deps.filter(d => d.blocked === taskId).some(d => {
            const required = reminders.find(r => r.id === d.required);
            return required && required.status !== 'completed';
        });
    }

    // ============================================================
