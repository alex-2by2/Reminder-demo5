// Push notification permission & settings, Projects/Folders CRUD and rendering.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".

    // FEATURE 1: PUSH NOTIFICATIONS
    // ============================================================
    function requestNotificationPermission() {
        if (!('Notification' in window)) {
            return showToast('Browser does not support notifications', 'error');
        }
        window.Permissions.requestNotifications().then(granted => {
            if (granted) {
                localStorage.setItem('pushNotif', 'true');
                const btn = document.getElementById('notifBtn');
                if (btn) { btn.innerText = '✅ On'; btn.style.background = '#34c759'; }
                showPushNotification('Master App', 'Notifications are now active! ✅');
                showToast('Push Notifications Enabled!', 'success');
            } else {
                localStorage.setItem('pushNotif', 'false');
                showToast('Notification permission denied', 'error');
            }
        });
    }
    // Alias so Settings button works
    const requestPushNotification = requestNotificationPermission;

    function showPushNotification(title, body, reminderId, priority) {
        if (typeof isQuietHours === 'function' && isQuietHours()) {
            if (window.AppLogger) window.AppLogger.log('Quiet hours suppressed notification.', title);
            return;
        }
        if (Notification.permission !== 'granted' || localStorage.getItem('pushNotif') !== 'true') return;

        // NOTIFICATION IMPROVEMENT: vibration now reflects urgency instead of
        // every notification feeling the same; icon/badge give it a branded
        // look instead of the browser's generic placeholder.
        const vibrate = priority === 'high' ? [200, 100, 200, 100, 200] : priority === 'low' ? [120] : [150, 75, 150];
        const options = {
            body: body || 'Time to complete this task!',
            requireInteraction: true,
            tag: 'reminder-' + title,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            vibrate,
            data: { reminderId: reminderId || null }
        };
        // Action buttons (Mark Done / Snooze) only make sense when there's
        // an actual single reminder to act on (not e.g. a multi-task summary).
        if (reminderId) {
            options.actions = [
                { action: 'done', title: '✅ Mark Done' },
                { action: 'snooze', title: '⏰ Snooze 10m' }
            ];
        }

        // BUGFIX: this used to fall back to `new Notification(...)` when the
        // service worker wasn't ready yet. Confirmed via a real production
        // error that this fallback was broken: once a service worker is
        // controlling the page (which this PWA always has, unconditionally
        // registered — see index.html), Chrome-family browsers throw
        // "Failed to construct 'Notification': Illegal constructor" — and
        // it's a *synchronous* throw, not something the .catch() on the SW
        // promise below could ever actually reach. Always going through the
        // service worker is both the reliable path and the recommended one.
        if (navigator.serviceWorker) {
            navigator.serviceWorker.ready.then(reg => {
                reg.showNotification('⏰ ' + title, options);
            }).catch(() => {
                // No working service worker at all (very old browser) — a
                // last-resort attempt, wrapped so a failure here can't crash
                // the caller the way the unwrapped version used to.
                try {
                    const n = new Notification('⏰ ' + title, options);
                    n.onclick = function() { window.focus(); n.close(); };
                } catch (e) { /* nothing more we can safely do */ }
            });
        } else {
            try {
                const n = new Notification('⏰ ' + title, options);
                n.onclick = function() { window.focus(); n.close(); };
            } catch (e) { /* nothing more we can safely do */ }
        }
    }

    // Handles a tap on a notification's action button, relayed here via
    // postMessage from sw.js's notificationclick listener (see index.html's
    // service worker message handler).
    function handleNotificationAction(action, reminderId) {
        if (!reminderId) return;
        if (action === 'done' && typeof toggleStatus === 'function') {
            toggleStatus(reminderId);
        } else if (action === 'snooze' && typeof snoozeTask === 'function') {
            snoozeTask(reminderId, 10);
        }
    }

    // Init notification button state on load
    document.addEventListener('DOMContentLoaded', () => {
        if (localStorage.getItem('pushNotif') === 'true' && Notification.permission === 'granted') {
            const btn = document.getElementById('notifBtn');
            if (btn) { btn.innerText = '✅ On'; btn.style.background = '#34c759'; }
        }
        applyCalendarColors();
    });

    // ============================================================
    // FEATURE 2: PROJECTS / FOLDERS
    // ============================================================
    let activeProjectFilter = '';

    function openProjectsModal() {
        renderProjectsList();
        openModal('projectsModal');
    }

    function normalizeProjectColor(value) {
        return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#007aff';
    }

    function addProject() {
        const nameEl = document.getElementById('newProjectName');
        const name = nameEl.value.trim();
        if (!name) return showToast('Enter project name!', 'error');
        const emojiEl = document.getElementById('newProjectEmoji');
        const colorEl = document.getElementById('newProjectColor');
        const projects = safeStorage('projects', []);
        projects.push({
            id: Date.now(),
            name,
            color: colorEl.value || '#007aff',
            emoji: emojiEl.value || '📁',
            milestones: []
        });
        localStorage.setItem('projects', JSON.stringify(projects));
        nameEl.value = ''; emojiEl.value = '';
        renderProjectsList();
        renderProjectFilter();
        renderProjectDropdown();
        syncToCloud();
        showToast('Project added! 📁', 'success');
    }

    function deleteProject(id) {
        const safeId = Number(id);
        if (!Number.isSafeInteger(safeId) || safeId < 0) return;
        let projects = safeStorage('projects', []);
        projects = projects.filter(project => Number(project.id) !== safeId);
        localStorage.setItem('projects', JSON.stringify(projects));
        const reminders = safeStorage('reminders', []);
        let remindersChanged = false;
        reminders.forEach(reminder => {
            if (Number(reminder.project) === safeId) {
                reminder.project = null;
                remindersChanged = true;
            }
        });
        if (remindersChanged) localStorage.setItem('reminders', JSON.stringify(reminders));
        renderProjectsList();
        renderProjectFilter();
        renderProjectDropdown();
        syncToCloud();
        showToast('Project deleted.', 'error');
    }

    function renderProjectsList() {
        const container = document.getElementById('projectsListContainer');
        if (!container) return;
        const projects = safeStorage('projects', []);
        if (projects.length === 0) {
            container.innerHTML = emptyStateHTML('📁', 'No projects yet. Add one above!');
            return;
        }
        const reminders = safeStorage('reminders', []);
        container.innerHTML = projects.map(p => {
            const projectId = Number(p.id);
            if (!Number.isSafeInteger(projectId) || projectId < 0) return '';
            const projectColor = normalizeProjectColor(p.color);
            const tasks = reminders.filter(r => String(r.project) === String(projectId) && !r.archived);
            const completed = tasks.filter(r => r.status === 'completed').length;
            const pct = tasks.length > 0 ? Math.round((completed/tasks.length)*100) : 0;
            return `
            <div style="background:#f2f2f7; padding:12px 14px; border-radius:12px; margin-bottom:8px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div style="display:flex; align-items:center; gap:10px; cursor:pointer; flex:1;" onclick="openProjectDetail(${projectId})">
                        <div style="width:10px; height:10px; border-radius:50%; background:${projectColor}; flex-shrink:0;"></div>
                        <span style="font-size:18px;">${sanitizeHTML(p.emoji||'')}</span>
                        <span style="font-weight:600; font-size:14px;">${sanitizeHTML(p.name||'')}</span>
                    </div>
                    <button onclick="deleteProject(${projectId})" style="background:#ffe5e5; color:#ff3b30; border:none; border-radius:8px; padding:6px 10px; cursor:pointer; font-size:13px;">🗑️</button>
                </div>
                <div class="project-progress-track"><div class="project-progress-fill" style="width:${pct}%; background:${projectColor};"></div></div>
                <p style="margin:5px 0 0; font-size:11px; color:#8e8e93;">${completed}/${tasks.length} tasks · ${pct}% · tap for details 👆</p>
            </div>
        `;
        }).join('');
    }

    function renderProjectFilter() {
        const container = document.getElementById('projectFilterContainer');
        if (!container) return;
        const projects = safeStorage('projects', []);
        if (projects.length === 0) { container.innerHTML = ''; return; }
        let html = `<button class="template-chip ${activeProjectFilter === '' ? 'active' : ''}" onclick="filterByProject('')">📋 All</button>`;
        projects.forEach(p => {
            const projectId = Number(p.id);
            if (!Number.isSafeInteger(projectId) || projectId < 0) return;
            const isActive = String(activeProjectFilter) === String(projectId);
            html += `<button class="template-chip ${isActive ? 'active' : ''}" onclick="filterByProject(${projectId})">${sanitizeHTML(p.emoji||'')} ${sanitizeHTML(p.name||'')}</button>`;
        });
        container.innerHTML = html;
    }

    function filterByProject(projectId) {
        activeProjectFilter = projectId;
        renderProjectFilter();
        loadReminders();
    }

    function renderProjectDropdown() {
        const select = document.getElementById('taskProjectInput');
        if (!select) return;
        const projects = safeStorage('projects', []);
        let html = '<option value="">📋 No Project</option>';
        projects.forEach(p => {
            const projectId = Number(p.id);
            if (!Number.isSafeInteger(projectId) || projectId < 0) return;
            html += `<option value="${projectId}">${sanitizeHTML(p.emoji||'')} ${sanitizeHTML(p.name||'')}</option>`;
        });
        select.innerHTML = html;
    }

    // ============================================================
