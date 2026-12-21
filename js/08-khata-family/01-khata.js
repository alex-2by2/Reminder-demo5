// Khata (ledger) — parties, entries, running balances.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".

    // KHATA BOOK (LEDGER) - Party-wise debit/credit tracker
    // ============================================================
    function getKhataData() {
        const stored = safeStorage('khataData', { parties: [], entries: [] });
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return { parties: [], entries: [] };
        return { ...stored, parties: Array.isArray(stored.parties) ? stored.parties.filter(item => item && typeof item === 'object') : [], entries: Array.isArray(stored.entries) ? stored.entries.filter(item => item && typeof item === 'object') : [] };
    }
    function saveKhataData(d) {
        localStorage.setItem('khataData', JSON.stringify(d));
        syncToCloud();
    }

    function getKhataBalance(partyId) {
        const d = getKhataData();
        const safePartyId = Number(partyId);
        const entries = d.entries.filter(e => Number(e.partyId) === safePartyId);
        const gave = entries.filter(e => e.type === 'gave').reduce((sum,e) => { const amount=Number(e.amount); return sum+(Number.isFinite(amount)&&amount>=0?amount:0); }, 0);
        const got = entries.filter(e => e.type === 'got').reduce((sum,e) => { const amount=Number(e.amount); return sum+(Number.isFinite(amount)&&amount>=0?amount:0); }, 0);
        return gave - got;
    }

    function addKhataParty() {
        const name = document.getElementById('khataPartyName').value.trim();
        const phone = document.getElementById('khataPartyPhone').value.trim();
        if (!name) return showToast('Enter party name!', 'error');
        const d = getKhataData();
        d.parties.unshift({ id: Date.now(), name, phone });
        saveKhataData(d);
        document.getElementById('khataPartyName').value = '';
        document.getElementById('khataPartyPhone').value = '';
        renderKhataPartyList();
        hapticFeedback('success');
        showToast('Party added!', 'success');
    }

    function renderKhataPartyList() {
        const container = document.getElementById('khataPartyList');
        if (!container) return;
        const d = getKhataData();

        let totalReceive = 0, totalPay = 0;
        d.parties.forEach(p => {
            const bal = getKhataBalance(Number(p.id));
            if (bal > 0) totalReceive += bal;
            else totalPay += Math.abs(bal);
        });
        const tr = document.getElementById('khataTotalReceive');
        const tp = document.getElementById('khataTotalPay');
        if (tr) tr.innerText = '₹' + totalReceive.toLocaleString('en-IN');
        if (tp) tp.innerText = '₹' + totalPay.toLocaleString('en-IN');

        container.innerHTML = d.parties.map(p => {
            const partyId = Number(p.id);
            if (!Number.isSafeInteger(partyId) || partyId < 0) return '';
            const bal = getKhataBalance(partyId);
            const color = bal > 0 ? '#34c759' : bal < 0 ? '#ff3b30' : '#8e8e93';
            const label = bal > 0 ? 'will get' : bal < 0 ? 'will give' : 'settled';
            return `<div class="khata-party-card" onclick="openKhataPartyModal(${partyId})">
                <div>
                    <b style="font-size:14px;">${sanitizeHTML(p.name||'')}</b>
                    ${p.phone ? `<br><span style="font-size:11px; color:#8e8e93;">${sanitizeHTML(p.phone)}</span>` : ''}
                </div>
                <div style="text-align:right;">
                    <span style="font-weight:800; color:${color}; font-size:14px;">₹${Math.abs(bal).toLocaleString('en-IN')}</span>
                    <br><span style="font-size:10px; color:#8e8e93; font-weight:700; text-transform:uppercase;">${label}</span>
                </div>
            </div>`;
        }).join('') || emptyStateHTML('🤝', 'No parties yet. Add someone to start tracking!');
    }

    let currentKhataPartyId = null;
    let currentKhataEntryType = 'gave';

    function openKhataPartyModal(partyId) {
        currentKhataPartyId = Number(partyId);
        if (!Number.isSafeInteger(currentKhataPartyId) || currentKhataPartyId < 0) return;
        currentKhataEntryType = 'gave';
        const d = getKhataData();
        const party = d.parties.find(p => Number(p.id) === currentKhataPartyId);
        if (!party) return;

        document.getElementById('khataPartyModalName').innerText = party.name;
        document.getElementById('khataPartyModalPhone').innerText = party.phone || '';
        document.getElementById('khataEntryDate').value = getTodayStr();
        setKhataEntryType('gave');
        renderKhataPartyDetail();
        openModal('khataPartyModal');
    }

    function setKhataEntryType(type) {
        currentKhataEntryType = type;
        document.getElementById('khataTypeGave').classList.toggle('active', type === 'gave');
        document.getElementById('khataTypeGot').classList.toggle('active', type === 'got');
    }

    function renderKhataPartyDetail() {
        const d = getKhataData();
        const bal = getKhataBalance(currentKhataPartyId);
        const balEl = document.getElementById('khataPartyBalance');
        const labelEl = document.getElementById('khataPartyBalanceLabel');
        balEl.innerText = '₹' + Math.abs(bal).toLocaleString('en-IN');
        balEl.style.color = bal > 0 ? '#34c759' : bal < 0 ? '#ff3b30' : '#8e8e93';
        labelEl.innerText = bal > 0 ? 'WILL GET (They owe you)' : bal < 0 ? 'WILL GIVE (You owe them)' : 'SETTLED';

        const entries = d.entries.filter(e => Number(e.partyId) === Number(currentKhataPartyId)).sort((a,b) => new Date(b.date) - new Date(a.date) || b.id - a.id);
        const historyEl = document.getElementById('khataPartyHistory');
        historyEl.innerHTML = entries.map(e => {
            const entryId = Number(e.id);
            if (!Number.isSafeInteger(entryId) || entryId < 0) return '';
            return `
            <div class="khata-entry-row">
                <div>
                    <span style="font-weight:700; color:${e.type==='gave'?'#ff3b30':'#34c759'};">${e.type==='gave'?'You Gave':'You Got'}</span>
                    ${e.note ? `<br><span style="color:#8e8e93; font-style:italic;">${sanitizeHTML(e.note)}</span>` : ''}
                    <br><span style="color:#8e8e93;">${sanitizeHTML(String(e.date || ''))}</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-weight:800; color:${e.type==='gave'?'#ff3b30':'#34c759'};">₹${Number.isFinite(Number(e.amount)) && Number(e.amount) >= 0 ? Number(e.amount).toLocaleString('en-IN') : '0'}</span>
                    <button onclick="deleteKhataEntry(${entryId})" style="background:none; border:none; color:#8e8e93; cursor:pointer; font-size:14px;">✖</button>
                </div>
            </div>
            `;
        }).join('') || emptyStateHTML('🧾', 'No transactions yet.');
    }

    function addKhataEntry() {
        const amount = Number(document.getElementById('khataEntryAmt').value);
        const date = document.getElementById('khataEntryDate').value || getTodayStr();
        const note = document.getElementById('khataEntryNote').value.trim();
        if (!Number.isFinite(amount) || amount <= 0) return showToast('Enter a valid positive amount!', 'error');
        if (!Number.isSafeInteger(Number(currentKhataPartyId)) || Number(currentKhataPartyId) < 0) return showToast('Select a valid party first!', 'error');
        if (currentKhataEntryType !== 'gave' && currentKhataEntryType !== 'got') return showToast('Select a valid transaction type!', 'error');

        const d = getKhataData();
        d.entries.push({ id: Date.now(), partyId: currentKhataPartyId, type: currentKhataEntryType, amount, date, note });
        saveKhataData(d);

        document.getElementById('khataEntryAmt').value = '';
        document.getElementById('khataEntryNote').value = '';
        renderKhataPartyDetail();
        renderKhataPartyList();
        hapticFeedback('success');
        showToast('Entry added!', 'success');
    }

    function deleteKhataEntry(entryId) {
        const safeId = Number(entryId);
        if (!Number.isSafeInteger(safeId) || safeId < 0) return;
        const d = getKhataData();
        d.entries = d.entries.filter(e => Number(e.id) !== safeId);
        saveKhataData(d);
        renderKhataPartyDetail();
        renderKhataPartyList();
    }

    function deleteKhataParty() {
        if (!confirm('Delete this party and all their transaction history?')) return;
        const safeId = Number(currentKhataPartyId);
        if (!Number.isSafeInteger(safeId) || safeId < 0) return;
        const d = getKhataData();
        d.parties = d.parties.filter(p => Number(p.id) !== safeId);
        d.entries = d.entries.filter(e => Number(e.partyId) !== safeId);
        saveKhataData(d);
        closeModal('khataPartyModal');
        renderKhataPartyList();
        showToast('Party deleted', 'info');
    }


    // ============================================================
