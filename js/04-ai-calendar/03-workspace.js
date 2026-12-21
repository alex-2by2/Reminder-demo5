// Kanban board, project progress/milestones/timeline (Gantt-lite), shared workspace (family/team shared lists).
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".
    // BATCH 5 — KANBAN BOARD
    // ============================================================
    let kanbanSortables = [];

    function openKanbanModal() {
        openModal('kanbanModal');
        renderKanban();
        setTimeout(initKanbanSortable, 150);
    }

    function renderKanban() {
        const storedReminders = safeStorage('reminders', []);
        const active = (Array.isArray(storedReminders) ? storedReminders : []).filter(r =>
            r && typeof r === 'object' && !Array.isArray(r) && !r.archived &&
            (typeof r.id === 'number' || (typeof r.id === 'string' && r.id.trim().length > 0)) &&
            Number.isSafeInteger(Number(r.id)) && Number(r.id) >= 0
        );
        const cols = { todo: [], inprogress: [], done: [] };

        active.forEach(r => {
            const col = r.status === 'completed'
                ? 'done'
                : (['todo', 'inprogress', 'done'].includes(r.kanbanCol) ? r.kanbanCol : 'todo');
            cols[col].push(r);
        });

        ['todo','inprogress','done'].forEach(col => {
            const idSuffix = col.charAt(0).toUpperCase() + col.slice(1);
            const container = document.getElementById('kanbanCol' + idSuffix);
            const countEl = document.getElementById('kanbanCount' + idSuffix);
            const list = cols[col];
            countEl.innerText = list.length;
            container.innerHTML = list.map(r => {
                const safeId = Number(r.id);
                const prioColor = r.priority === 'high' ? '#ff3b30' : r.priority === 'low' ? '#34c759' : '#ff9500';
                const date = r.time ? new Date(r.time) : null;
                const dateStr = date && Number.isFinite(date.getTime())
                    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                    : '';
                return `<div class="kanban-card" data-id="${safeId}">
                    <div class="kanban-card-title"><span class="kanban-priority-dot" style="background:${prioColor};"></span>${sanitizeHTML(r.task||'')}</div>
                    <div style="font-size:10px; color:#8e8e93; margin-top:4px;">📅 ${dateStr}</div>
                </div>`;
            }).join('') || `<p style="text-align:center; font-size:11px; color:#8e8e93; padding:25px 0;">Empty</p>`;
        });
    }

    function initKanbanSortable() {
        kanbanSortables.forEach(s => s.destroy());
        kanbanSortables = [];
        ['kanbanColTodo','kanbanColInprogress','kanbanColDone'].forEach(id => {
            const el = document.getElementById(id);
            const s = new Sortable(el, {
                group: 'kanban',
                animation: 150,
                delay: 100,
                delayOnTouchOnly: true,
                onEnd: function(evt) {
                    const taskId = Number(evt.item.getAttribute('data-id'));
                    const newCol = evt.to.getAttribute('data-col');
                    updateKanbanCard(taskId, newCol);
                }
            });
            kanbanSortables.push(s);
        });
    }

    function updateKanbanCard(id, newCol) {
        const safeId = Number(id);
        if (!Number.isSafeInteger(safeId) || safeId < 0 || !['todo', 'inprogress', 'done'].includes(newCol)) return;
        let reminders = safeStorage('reminders', []);
        if (!Array.isArray(reminders)) return;
        const r = reminders.find(x => x && typeof x === 'object' && Number(x.id) === safeId);
        if (!r) return;
        r.kanbanCol = newCol;
        r.status = (newCol === 'done') ? 'completed' : 'pending';
        localStorage.setItem('reminders', JSON.stringify(reminders));
        renderKanban();
        loadReminders();
        syncToCloud();
    }

    // ============================================================
    // BATCH 5 — PROJECT PROGRESS / MILESTONES / TIMELINE (GANTT-LITE)
    // ============================================================
    let currentProjectDetailId = null;

    function openProjectDetail(projectId) {
        const safeId = Number(projectId);
        if (!Number.isSafeInteger(safeId) || safeId < 0) return;
        currentProjectDetailId = safeId;
        const projects = safeStorage('projects', []);
        const proj = projects.find(project => Number(project.id) === safeId);
        if (!proj) return;
        proj.milestones = Array.isArray(proj.milestones) ? proj.milestones.filter(milestone => milestone && typeof milestone === 'object') : [];

        document.getElementById('projectDetailTitle').innerHTML = `${sanitizeHTML(proj.emoji||'')} ${sanitizeHTML(proj.name||'')}`;
        renderProjectDetailProgress(proj);
        renderProjectTimeline(proj);
        renderMilestones(proj);
        openModal('projectDetailModal');
    }

    function renderProjectDetailProgress(proj) {
        const reminders = safeStorage('reminders', []);
        const tasks = reminders.filter(r => String(r.project) === String(proj.id) && !r.archived);
        const completed = tasks.filter(r => r.status === 'completed').length;
        const pct = tasks.length > 0 ? Math.round((completed/tasks.length)*100) : 0;
        const projectColor = normalizeProjectColor(proj.color);
        document.getElementById('projectDetailProgress').innerHTML = `
            <div class="report-stat-row" style="border-bottom:none; padding-bottom:4px;">
                <span style="font-size:13px; font-weight:600;">Progress</span>
                <span style="font-weight:800; color:${projectColor};">${completed}/${tasks.length} (${pct}%)</span>
            </div>
            <div class="project-progress-track" style="height:8px;"><div class="project-progress-fill" style="width:${pct}%; background:${projectColor};"></div></div>
        `;
    }

    function renderProjectTimeline(proj) {
        const container = document.getElementById('projectTimeline');
        const reminders = safeStorage('reminders', []);
        const tasks = reminders.filter(r => String(r.project) === String(proj.id) && !r.archived && typeof r.time === 'string');
        const milestones = Array.isArray(proj.milestones) ? proj.milestones.filter(milestone => milestone && typeof milestone === 'object') : [];

        const allDates = tasks.map(task => new Date(task.time)).concat(milestones.map(milestone => new Date(String(milestone.date || '') + 'T00:00:00'))).filter(date => Number.isFinite(date.getTime()));
        if (allDates.length === 0) {
            container.style.width = '100%';
            container.innerHTML = '<p style="position:absolute; top:-6px; width:100%; text-align:center; font-size:12px; color:#8e8e93;">No dated tasks/milestones yet.</p>';
            return;
        }
        allDates.push(new Date());

        let minDate = new Date(Math.min(...allDates));
        let maxDate = new Date(Math.max(...allDates));
        minDate.setHours(0,0,0,0); minDate.setDate(minDate.getDate()-1);
        maxDate.setHours(0,0,0,0); maxDate.setDate(maxDate.getDate()+1);
        const totalMs = Math.max(1, maxDate - minDate);
        const totalDays = Math.max(1, Math.ceil(totalMs/86400000));
        const widthPerDay = 36;
        container.style.width = Math.max(totalDays*widthPerDay, 280) + 'px';

        let html = '';
        const labelStep = Math.max(1, Math.ceil(totalDays/8));
        for(let d=0; d<=totalDays; d+=labelStep){
            const dt = new Date(minDate); dt.setDate(dt.getDate()+d);
            const pct = (d/totalDays)*100;
            html += `<div class="timeline-date-label" style="left:${pct}%;">${dt.getDate()}/${dt.getMonth()+1}</div>`;
        }
        tasks.forEach(t => {
            const pos = ((new Date(t.time) - minDate)/totalMs)*100;
            const color = t.status === 'completed' ? '#34c759' : (t.priority === 'high' ? '#ff3b30' : t.priority === 'low' ? '#34c759' : '#ff9500');
            html += `<div class="timeline-marker" style="left:${pos}%; background:${color};" title="${sanitizeHTML(t.task||'')}"></div>`;
        });
        milestones.forEach(m => {
            const pos = ((new Date(m.date + 'T00:00:00') - minDate)/totalMs)*100;
            html += `<div class="timeline-milestone" style="left:${pos}%; background:${m.done ? '#34c759' : '#5e5ce6'};" title="🏁 ${sanitizeHTML(m.name||'')}"></div>`;
        });
        const todayPos = ((new Date() - minDate)/totalMs)*100;
        html += `<div class="timeline-today" style="left:${todayPos}%;" title="Today"></div>`;

        container.innerHTML = html;
    }

    function addMilestone() {
        const name = document.getElementById('milestoneNameInput').value.trim();
        const date = document.getElementById('milestoneDateInput').value;
        if (!name || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(new Date(date + 'T00:00:00').getTime())) return showToast('Enter milestone name & date!', 'error');
        let projects = safeStorage('projects', []);
        const proj = projects.find(project => Number(project.id) === Number(currentProjectDetailId));
        if (!proj) return;
        if (!Array.isArray(proj.milestones)) proj.milestones = [];
        proj.milestones.push({ id: Date.now(), name, date, done: false });
        localStorage.setItem('projects', JSON.stringify(projects));
        document.getElementById('milestoneNameInput').value = '';
        document.getElementById('milestoneDateInput').value = '';
        renderMilestones(proj);
        renderProjectTimeline(proj);
        syncToCloud();
        showToast('Milestone added! 🏁', 'success');
    }

    function toggleMilestone(id) {
        let projects = safeStorage('projects', []);
        const proj = projects.find(p => p.id === currentProjectDetailId);
        if (!proj || !proj.milestones) return;
        const safeId = Number(id);
        if (!Number.isSafeInteger(safeId) || safeId < 0 || !Array.isArray(proj.milestones)) return;
        const m = proj.milestones.find(milestone => Number(milestone.id) === safeId);
        if (m) m.done = !m.done;
        localStorage.setItem('projects', JSON.stringify(projects));
        renderMilestones(proj);
        renderProjectTimeline(proj);
        syncToCloud();
    }

    function deleteMilestone(id) {
        let projects = safeStorage('projects', []);
        const proj = projects.find(p => p.id === currentProjectDetailId);
        if (!proj || !proj.milestones) return;
        const safeId = Number(id);
        if (!Number.isSafeInteger(safeId) || safeId < 0 || !Array.isArray(proj.milestones)) return;
        proj.milestones = proj.milestones.filter(milestone => Number(milestone.id) !== safeId);
        localStorage.setItem('projects', JSON.stringify(projects));
        renderMilestones(proj);
        renderProjectTimeline(proj);
        syncToCloud();
    }

    function renderMilestones(proj) {
        const container = document.getElementById('milestonesContainer');
        if (!container) return;
        const milestones = (Array.isArray(proj.milestones) ? proj.milestones : []).filter(m => m && typeof m === 'object').slice().sort((a,b) => new Date(a.date) - new Date(b.date));
        if (milestones.length === 0) {
            container.innerHTML = '<p style="font-size:12px; color:#8e8e93; text-align:center; padding:10px 0;">No milestones yet. Add one above! 🏁</p>';
            return;
        }
        container.innerHTML = milestones.map(m => {
            const milestoneId = Number(m.id);
            if (!Number.isSafeInteger(milestoneId) || milestoneId < 0) return '';
            const milestoneDate = new Date(m.date + 'T00:00:00');
            const dateLabel = Number.isFinite(milestoneDate.getTime()) ? milestoneDate.toLocaleDateString('en-IN',{day:'2-digit',month:'short'}) : 'Date unavailable';
            return `
            <div class="milestone-item ${m.done ? 'done' : ''}">
                <input type="checkbox" ${m.done ? 'checked' : ''} onchange="toggleMilestone(${milestoneId})" style="width:18px; height:18px; margin:0; flex-shrink:0;">
                <span class="milestone-name" style="flex:1;">${sanitizeHTML(m.name||'')}</span>
                <span style="font-size:11px; color:#8e8e93;">${dateLabel}</span>
                <button onclick="deleteMilestone(${milestoneId})" style="background:none; border:none; color:#ff3b30; cursor:pointer; font-size:15px; padding:0;">✖</button>
            </div>
        `;
        }).join('');
    }

    // ============================================================
    // BATCH 5 — SHARED WORKSPACE (Family Shared Lists / Team Workspace)
    // ============================================================
    function generateWorkspaceCode() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const random = new Uint32Array(12);
        crypto.getRandomValues(random);
        return Array.from(random, value => alphabet[value % alphabet.length]).join('');
    }

    async function openWorkspaceModal() {
        openModal('workspaceModal');
        await loadActiveWorkspace();
    }

    function getActiveWorkspace() {
        const active = safeStorage('activeWorkspace', null);
        if (!active || typeof active !== 'object' || Array.isArray(active)
            || typeof active.code !== 'string' || !/^[A-Z0-9]{6,12}$/.test(active.code)) return null;
        return { ...active, name: typeof active.name === 'string' ? active.name : 'Workspace' };
    }

    async function loadActiveWorkspace() {
        const active = getActiveWorkspace();
        if (!active) {
            document.getElementById('workspaceSetup').style.display = 'block';
            document.getElementById('workspaceActive').style.display = 'none';
            return;
        }
        document.getElementById('workspaceSetup').style.display = 'none';
        document.getElementById('workspaceActive').style.display = 'block';
        document.getElementById('workspaceActiveName').innerText = active.name;
        document.getElementById('workspaceActiveCode').innerText = active.code;
        await syncWorkspace();
    }

    async function createWorkspace() {
        if (!currentUser) return showToast('Login required!', 'error');
        if (!currentUser.email || !currentUser.emailVerified) return showToast('Verify your email before creating a workspace.', 'warning');
        const name = document.getElementById('workspaceNameInput').value.trim();
        if (!name) return showToast('Enter workspace name!', 'error');
        if (name.length > 80) return showToast('Workspace name must be 80 characters or fewer.', 'error');
        const code = generateWorkspaceCode();
        try {
            const workspaceRef = db.collection('workspaces').doc(code);
            await db.runTransaction(async transaction => {
                const existing = await transaction.get(workspaceRef);
                if (existing.exists) throw new Error('Invite code collision. Please try again.');
                transaction.set(workspaceRef, {
                    name, members: [currentUser.email.toLowerCase()], tasks: [],
                    createdAt: new Date().toISOString(), ownerUid: currentUser.uid
                });
            });
            localStorage.setItem('activeWorkspace', JSON.stringify({code, name}));
            showToast(`Workspace created! Code: ${code} 🎉`, 'success');
            await loadActiveWorkspace();
        } catch(e) { showToast('Error: ' + e.message, 'error'); }
    }

    async function joinWorkspace() {
        if (!currentUser) return showToast('Login required!', 'error');
        if (!currentUser.email || !currentUser.emailVerified) return showToast('Verify your email before joining a workspace.', 'warning');
        const code = document.getElementById('workspaceJoinCode').value.trim().toUpperCase();
        if (!code) return showToast('Enter a code!', 'error');
        try {
            const ref = db.collection('workspaces').doc(code);
            const doc = await ref.get();
            if (!doc.exists) return showToast('Workspace not found!', 'error');
            const data = doc.data();
            const email = currentUser.email.toLowerCase();
            if (!(data.members||[]).includes(email)) {
                await ref.update({ members: [...(data.members||[]), email] });
            }
            localStorage.setItem('activeWorkspace', JSON.stringify({code, name: data.name}));
            showToast(`Joined "${data.name}"! 🎉`, 'success');
            await loadActiveWorkspace();
        } catch(e) { showToast('Error: ' + e.message, 'error'); }
    }

    function leaveWorkspace() {
        localStorage.removeItem('activeWorkspace');
        document.getElementById('workspaceSetup').style.display = 'block';
        document.getElementById('workspaceActive').style.display = 'none';
        showToast('Left workspace', 'info');
    }

    async function syncWorkspace() {
        const active = getActiveWorkspace();
        if (!active) return;
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email to access shared workspace data.', 'warning');
        try {
            const doc = await db.collection('workspaces').doc(active.code).get();
            if (!doc.exists) { showToast('Workspace no longer exists', 'error'); leaveWorkspace(); return; }
            const data = doc.data() || {};
            const members = Array.isArray(data.members) ? data.members.filter(member => typeof member === 'string') : [];
            const memberCount = document.getElementById('workspaceMemberCount');
            if (memberCount) memberCount.innerText = members.length;
            const tasksRef = db.collection('workspaces').doc(active.code).collection('tasks');
            const taskSnapshot = await tasksRef.get();
            let tasks = taskSnapshot.docs.map(taskDoc => ({ ...(taskDoc.data() || {}), id: taskDoc.id }));
            const legacyTasks = Array.isArray(data.tasks)
                ? data.tasks.filter(task => task && typeof task === 'object' && /^[A-Za-z0-9_-]{1,128}$/.test(String(task.id || '')))
                : [];
            if (!taskSnapshot.size && legacyTasks.length) {
                const batch = db.batch();
                legacyTasks.forEach(task => batch.set(tasksRef.doc(String(task.id)), task));
                await batch.commit();
                tasks = legacyTasks.map(task => ({ ...task, id: String(task.id) }));
            }
            renderWorkspaceTasks(tasks);
        } catch(e) { showToast('Sync error: ' + e.message, 'error'); }
    }

    function renderWorkspaceTasks(tasks) {
        const container = document.getElementById('workspaceTasksContainer');
        if (!container) return;
        tasks = Array.isArray(tasks) ? tasks.filter(task => task && typeof task === 'object') : [];
        if (tasks.length === 0) {
            container.innerHTML = '<p style="text-align:center; font-size:12px; color:#8e8e93; padding:15px 0;">No shared tasks yet. Add one! 👆</p>';
            return;
        }
        container.innerHTML = tasks.map(t => {
            const taskId = String(t.id || '');
            if (!/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) return '';
            return `
            <div class="workspace-task-item ${t.done ? 'done' : ''}">
                <input type="checkbox" data-workspace-toggle="${sanitizeHTML(taskId)}" ${t.done ? 'checked' : ''} style="width:18px; height:18px; margin:0; flex-shrink:0;">
                <span class="workspace-task-text" style="flex:1; font-size:13px;">${sanitizeHTML(t.text||'')}</span>
                <span style="font-size:10px; color:#8e8e93;">${sanitizeHTML(t.addedBy||'')}</span>
                <button data-workspace-delete="${sanitizeHTML(taskId)}" style="background:none; border:none; color:#ff3b30; cursor:pointer; font-size:15px; padding:0;">✖</button>
            </div>`;
        }).join('');
        container.querySelectorAll('[data-workspace-toggle]').forEach(input => {
            input.addEventListener('change', () => toggleWorkspaceTask(input.getAttribute('data-workspace-toggle')));
        });
        container.querySelectorAll('[data-workspace-delete]').forEach(button => {
            button.addEventListener('click', () => deleteWorkspaceTask(button.getAttribute('data-workspace-delete')));
        });
    }

    async function addWorkspaceTask() {
        const active = getActiveWorkspace();
        if (!active) return;
        const input = document.getElementById('workspaceTaskInput');
        const text = input.value.trim();
        if (!text) return;
        if (text.length > 500) return showToast('Workspace tasks must be 500 characters or fewer.', 'error');
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email before adding shared tasks.', 'warning');
        try {
            const ref = db.collection('workspaces').doc(active.code);
            const doc = await ref.get();
            const workspaceData = doc.data() || {};
            const members = Array.isArray(workspaceData.members) ? workspaceData.members.filter(member => typeof member === 'string') : [];
            if (!members.includes(currentUser.email.toLowerCase())) {
                throw new Error('You are not a member of this workspace.');
            }
            const id = db.collection('workspaces').doc().id;
            const task = { id, text, done: false, addedBy: String(userName || 'Member').slice(0, 64), addedByUid: currentUser.uid };
            await ref.collection('tasks').doc(id).set(task);
            input.value = '';
            await syncWorkspace();
        } catch(e) { showToast('Error: ' + e.message, 'error'); }
    }

    async function toggleWorkspaceTask(id) {
        const active = getActiveWorkspace();
        if (!active) return;
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email before changing shared tasks.', 'warning');
        try {
            const ref = db.collection('workspaces').doc(active.code);
            const doc = await ref.get();
            const workspaceData = doc.data() || {};
            const members = Array.isArray(workspaceData.members) ? workspaceData.members.filter(member => typeof member === 'string') : [];
            if (!members.includes(currentUser.email.toLowerCase())) {
                throw new Error('You are not a member of this workspace.');
            }
            const taskRef = ref.collection('tasks').doc(id);
            const taskDoc = await taskRef.get();
            if (taskDoc.exists) await taskRef.update({ done: !taskDoc.data().done });
            await syncWorkspace();
        } catch(e) { showToast('Error: ' + e.message, 'error'); }
    }

    async function deleteWorkspaceTask(id) {
        const active = getActiveWorkspace();
        if (!active) return;
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email before changing shared tasks.', 'warning');
        try {
            const ref = db.collection('workspaces').doc(active.code);
            const doc = await ref.get();
            const workspaceData = doc.data() || {};
            const members = Array.isArray(workspaceData.members) ? workspaceData.members.filter(member => typeof member === 'string') : [];
            if (!members.includes(currentUser.email.toLowerCase())) {
                throw new Error('You are not a member of this workspace.');
            }
            await ref.collection('tasks').doc(id).delete();
            await syncWorkspace();
        } catch(e) { showToast('Error: ' + e.message, 'error'); }
    }

    // ============================================================
