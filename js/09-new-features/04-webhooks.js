// IFTTT / Zapier Webhook Triggers — multi-webhook event dispatcher.
// ADDITIVE to the existing single-URL webhook in js/03-wellbeing/04-integrations.js
// (sendWebhookNotification / localStorage 'webhookUrl') — that one keeps working
// exactly as before. This adds: multiple named webhooks, each subscribed to a
// specific event type (or 'any'), a Send Test button, enable/disable per hook,
// and a delivery log. fireWebhookEvent() is exposed globally so it can be
// called from any future event source, not just reminders.

    const WEBHOOK_EVENTS = ['reminder.due', 'task.completed', 'habit.checkedIn', 'expense.added', 'budget.exceeded', 'period.logged', 'any'];

    function validWebhookUrl(value) {
        if (typeof value !== 'string' || !value.trim() || value.length > 2048) return false;
        try {
            const url = new URL(value);
            return (url.protocol === 'https:' || url.protocol === 'http:') &&
                !url.username && !url.password && Boolean(url.hostname);
        } catch (_) { return false; }
    }

    const MAX_WEBHOOKS = 50;
    const MAX_WEBHOOK_PAYLOAD_CHARS = 16_384;

    function normalizeWebhook(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
        if (!(typeof item.id === 'string' || (typeof item.id === 'number' && Number.isFinite(item.id)))) return null;
        if (typeof item.label !== 'string' || !item.label.trim() || item.label.length > 80) return null;
        if (!validWebhookUrl(item.url) || !WEBHOOK_EVENTS.includes(item.event)) return null;
        return { id: item.id, label: item.label.trim(), url: item.url, event: item.event, enabled: item.enabled === true };
    }

    function getWebhooks() {
        const stored = safeStorage('webhooks', []);
        return Array.isArray(stored) ? stored.map(normalizeWebhook).filter(Boolean) : [];
    }
    function saveWebhooks(list) { localStorage.setItem('webhooks', JSON.stringify(list)); syncToCloud(); }
    function getWebhookLog() { const stored = safeStorage('webhookLog', []); return Array.isArray(stored) ? stored.filter(item => item && typeof item === 'object') : []; }
    function pushWebhookLog(entry) {
        const log = getWebhookLog();
        log.unshift(entry);
        localStorage.setItem('webhookLog', JSON.stringify(log.slice(0, 20)));
        renderWebhookLog();
    }

    function addWebhook() {
        if (!checkFreeTierLimit('webhooks')) return;
        const label = document.getElementById('webhookLabelInput').value.trim();
        const url = document.getElementById('newWebhookUrlInput').value.trim();
        const event = document.getElementById('webhookEventInput').value;
        if (!label || !url) return showToast('Enter a label and URL!', 'error');
        if (label.length > 80) return showToast('Webhook label must be 80 characters or fewer.', 'error');
        if (!validWebhookUrl(url)) return showToast('URL must start with http(s)://', 'error');
        if (!WEBHOOK_EVENTS.includes(event)) return showToast('Choose a valid webhook event.', 'error');
        const list = getWebhooks();
        if (list.length >= MAX_WEBHOOKS) return showToast('You have reached the webhook limit.', 'error');
        let id = Date.now();
        while (list.some(item => item.id === id)) id += 1;
        list.push({ id, label, url, event, enabled: true });
        saveWebhooks(list);
        document.getElementById('webhookLabelInput').value = '';
        document.getElementById('newWebhookUrlInput').value = '';
        renderWebhooks();
        showToast('Webhook added! 🔗', 'success');
    }

    function deleteWebhook(id) {
        saveWebhooks(getWebhooks().filter(w => w.id !== id));
        renderWebhooks();
    }

    function toggleWebhook(id) {
        const list = getWebhooks();
        const w = list.find(x => x.id === id);
        if (w) w.enabled = !w.enabled;
        saveWebhooks(list);
        renderWebhooks();
    }

    async function testWebhook(id) {
        const w = getWebhooks().find(x => x.id === id);
        if (!w) return;
        await deliverWebhook(w, { test: true, message: 'Test event from Easy Life Tools', ts: new Date().toISOString() });
        showToast('Test completed — check the delivery log', 'info');
    }

    async function deliverWebhook(webhook, payload) {
        let status = 'sent';
        try {
            const safeWebhook = normalizeWebhook(webhook);
            if (!safeWebhook || !safeWebhook.enabled && !payload?.test) throw new Error('Invalid or disabled webhook');
            const body = JSON.stringify(payload);
            if (typeof body !== 'string' || body.length > MAX_WEBHOOK_PAYLOAD_CHARS) throw new Error('Webhook payload too large');
            const response = await fetch(safeWebhook.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                credentials: 'omit',
                redirect: 'error',
                referrerPolicy: 'no-referrer',
                signal: AbortSignal.timeout(10000)
            });
            if (!response.ok) status = 'failed';
        } catch (e) { status = 'failed'; }
        pushWebhookLog({ id: Date.now(), label: typeof webhook?.label === 'string' ? webhook.label.slice(0, 80) : 'Webhook', event: typeof payload?.event === 'string' ? payload.event.slice(0, 40) : 'test', status, time: new Date().toLocaleString('en-IN') });
    }

    // Call this from anywhere in the app to notify all subscribed webhooks.
    // e.g. fireWebhookEvent('habit.checkedIn', { habit: name, streak: n })
    function fireWebhookEvent(eventName, payload) {
        if (!WEBHOOK_EVENTS.includes(eventName) || eventName === 'any') return;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
        const list = getWebhooks().filter(w => w.enabled && (w.event === eventName || w.event === 'any')).slice(0, MAX_WEBHOOKS);
        if (!list.length) return;
        let body;
        try {
            body = JSON.stringify({ ...payload, event: eventName });
            if (body.length > MAX_WEBHOOK_PAYLOAD_CHARS) {
                console.warn('Webhook event skipped: payload exceeds the size limit.');
                return;
            }
            body = JSON.parse(body);
        } catch (_) {
            console.warn('Webhook event skipped: payload is not valid JSON.');
            return;
        }
        list.forEach(w => deliverWebhook(w, body));
    }

    function renderWebhooks() {
        const c = document.getElementById('webhooksList');
        if (!c) return;
        const list = getWebhooks();
        if (!list.length) { c.innerHTML = '<p style="text-align:center; font-size:12px; color:#8e8e93; padding:12px 0;">No webhooks yet.</p>'; return; }
        c.innerHTML = list.map((w, index) => {
            if (!w || typeof w !== 'object' || typeof w.label !== 'string') return '';
            const hookIndex = index;
            return `
            <div style="background:var(--card-bg,#f7f7f9); border-radius:12px; padding:10px 12px; margin-bottom:8px; opacity:${w.enabled ? '1' : '0.5'};">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <b style="font-size:13px;">${sanitizeHTML(w.label)}</b>
                    <div style="display:flex; gap:10px; align-items:center;">
                        <input type="checkbox" ${w.enabled ? 'checked' : ''} data-hook-index="${hookIndex}" data-action="toggle">
                        <span data-hook-index="${hookIndex}" data-action="test" role="button" tabindex="0" style="font-size:11px; color:var(--primary); cursor:pointer;">Test</span>
                        <span data-hook-index="${list.indexOf(w)}" data-action="delete" role="button" tabindex="0" style="color:#ff3b30; cursor:pointer;">✖</span>
                    </div>
                </div>
                <div style="font-size:11px; color:#8e8e93; margin-top:3px; word-break:break-all;">${sanitizeHTML(w.event)} → ${sanitizeHTML(w.url)}</div>
            </div>
        `;
        }).join('');
        c.querySelectorAll('[data-hook-index]').forEach(el => {
            const id = list[Number(el.dataset.hookIndex)].id;
            el.addEventListener(el.dataset.action === 'toggle' ? 'change' : 'click', () => {
                if (el.dataset.action === 'toggle') toggleWebhook(id);
                else if (el.dataset.action === 'test') testWebhook(id);
                else deleteWebhook(id);
            });
        });
    }

    function renderWebhookLog() {
        const c = document.getElementById('webhookLogList');
        if (!c) return;
        const log = getWebhookLog();
        c.innerHTML = (Array.isArray(log) ? log : []).filter(l => l && typeof l === 'object').map(l => `
            <div style="display:flex; justify-content:space-between; font-size:11px; padding:4px 0; border-bottom:1px solid var(--border-color,#e5e5ea);">
                <span>${sanitizeHTML(l.label)} · ${sanitizeHTML(l.event)}</span>
                <span style="color:${l.status === 'sent' ? '#34c759' : '#ff3b30'};">${sanitizeHTML(String(l.status))} · ${sanitizeHTML(String(l.time))}</span>
            </div>
        `).join('') || '<p style="font-size:11px; color:#8e8e93;">No deliveries yet.</p>';
    }

    function openWebhooksModal() {
        renderWebhooks();
        renderWebhookLog();
        openModal('webhooksModal');
    }
