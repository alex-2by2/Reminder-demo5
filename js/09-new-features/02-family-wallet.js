// Shared Family Wallet — a Firestore-backed shared expense ledger between family
// members, addressed by a cryptographically random 12-character invite code (legacy 6-character codes remain joinable). Mirrors the exact pattern already
// proven by workspaces/{code} in js/04-ai-calendar/03-workspace.js (members
// keyed by email, join-by-code, single-doc-with-array-field storage) — same
// tradeoffs and same KNOWN LIMITATION documented in firestore.rules apply here
// (a member could in theory overwrite another member's entry; fixing that needs
// a subcollection, a real data-model change, not just a rules tweak).

    // Local record of every wallet code this user has created or joined, used
    // only for the free-tier count (js/09-new-features/15-free-tier-limits.js)
    // — the source of truth for wallet membership is still the Firestore doc.
    function recordOwnedFamilyWalletCode(code) {
        const list = safeStorage('myFamilyWalletCodes', []);
        if (!list.includes(code)) list.push(code);
        localStorage.setItem('myFamilyWalletCodes', JSON.stringify(list));
        syncToCloud();
    }

    function generateWalletCode() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const random = new Uint32Array(12);
        crypto.getRandomValues(random);
        return Array.from(random, value => alphabet[value % alphabet.length]).join('');
    }

    // Kept for backward compatibility — anyone who already pinned the old
    // standalone "Family Wallet" shortcut before the merge still has this
    // exact function name stored in their pin action, so it needs to keep
    // working. Now opens the unified Family modal straight to its Wallet tab
    // instead of a separate modal.
    async function openFamilyWalletModal() {
        openModal('familyModal');
        if (typeof switchFamilyTab === 'function') switchFamilyTab('wallet');
        else await loadActiveWallet();
    }

    function getActiveFamilyWallet() {
        const active = safeStorage('activeFamilyWallet', null);
        if (!active || typeof active !== 'object' || Array.isArray(active)
            || typeof active.code !== 'string' || !/^[A-Z0-9]{6,12}$/.test(active.code)) return null;
        return { ...active, name: typeof active.name === 'string' ? active.name : 'Family wallet' };
    }

    async function loadActiveWallet() {
        const active = getActiveFamilyWallet();
        const setup = document.getElementById('familyWalletSetup');
        const activeEl = document.getElementById('familyWalletActive');
        if (!active) { setup.style.display = 'block'; activeEl.style.display = 'none'; return; }
        setup.style.display = 'none'; activeEl.style.display = 'block';
        document.getElementById('familyWalletActiveName').innerText = active.name;
        document.getElementById('familyWalletActiveCode').innerText = active.code;
        await syncFamilyWallet();
    }

    async function createFamilyWallet() {
        if (!currentUser) return showToast('Login required!', 'error');
        if (!currentUser.email || !currentUser.emailVerified) return showToast('Verify your email before creating a family wallet.', 'warning');
        if (!checkFreeTierLimit('familyWallets')) return;
        const name = document.getElementById('familyWalletNameInput').value.trim();
        if (!name) return showToast('Enter a wallet name!', 'error');
        if (name.length > 80) return showToast('Wallet name must be 80 characters or fewer.', 'error');
        const code = generateWalletCode();
        const email = currentUser.email.toLowerCase();
        try {
            const walletRef = db.collection('family_wallets').doc(code);
            await db.runTransaction(async transaction => {
                const existing = await transaction.get(walletRef);
                if (existing.exists) throw new Error('Invite code collision. Please try again.');
                transaction.set(walletRef, {
                    name, members: [email], memberNames: { [email]: String(userName || 'Member').slice(0, 64) },
                    entries: [], ownerUid: currentUser.uid, createdAt: new Date().toISOString()
                });
            });
            localStorage.setItem('activeFamilyWallet', JSON.stringify({ code, name }));
            recordOwnedFamilyWalletCode(code);
            showToast(`Wallet created! Share code: ${code} 🎉`, 'success');
            await loadActiveWallet();
        } catch (e) { showToast('Error: ' + e.message, 'error'); }
    }

    async function joinFamilyWallet() {
        if (!currentUser) return showToast('Login required!', 'error');
        if (!currentUser.email || !currentUser.emailVerified) return showToast('Verify your email before joining a family wallet.', 'warning');
        const code = document.getElementById('familyWalletJoinCode').value.trim().toUpperCase();
        if (!code) return showToast('Enter a code!', 'error');
        try {
            const ref = db.collection('family_wallets').doc(code);
            const doc = await ref.get();
            if (!doc.exists) return showToast('Wallet not found!', 'error');
            const data = doc.data();
            const email = currentUser.email.toLowerCase();
            if (!(data.members || []).includes(email)) {
                const memberNames = { ...(data.memberNames || {}), [email]: String(userName || 'Member').slice(0, 64) };
                await ref.update({ members: [...(data.members || []), email], memberNames });
            }
            localStorage.setItem('activeFamilyWallet', JSON.stringify({ code, name: data.name }));
            recordOwnedFamilyWalletCode(code);
            showToast(`Joined "${data.name}"! 🎉`, 'success');
            await loadActiveWallet();
        } catch (e) { showToast('Error: ' + e.message, 'error'); }
    }

    function leaveFamilyWallet() {
        localStorage.removeItem('activeFamilyWallet');
        document.getElementById('familyWalletSetup').style.display = 'block';
        document.getElementById('familyWalletActive').style.display = 'none';
        showToast('Left wallet', 'info');
    }

    async function syncFamilyWallet() {
        const active = getActiveFamilyWallet();
        if (!active) return;
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email to access family wallet data.', 'warning');
        try {
            const doc = await db.collection('family_wallets').doc(active.code).get();
            if (!doc.exists) { showToast('Wallet no longer exists', 'error'); leaveFamilyWallet(); return; }
            const rawData = doc.data() || {};
            const data = {
                ...rawData,
                members: Array.isArray(rawData.members) ? rawData.members.filter(member => typeof member === 'string' && member.includes('@')) : [],
                memberNames: rawData.memberNames && typeof rawData.memberNames === 'object' && !Array.isArray(rawData.memberNames) ? rawData.memberNames : {},
                entries: Array.isArray(rawData.entries) ? rawData.entries.filter(entry => entry && typeof entry === 'object' && !Array.isArray(entry)) : []
            };
            document.getElementById('familyWalletMemberCount').innerText = data.members.length;
            const entriesRef = db.collection('family_wallets').doc(active.code).collection('entries');
            const entrySnapshot = await entriesRef.get();
            let entries = entrySnapshot.docs.map(entryDoc => ({ ...(entryDoc.data() || {}), id: entryDoc.id }));
            const legacyEntries = Array.isArray(data.entries)
                ? data.entries.filter(entry => entry && typeof entry === 'object' && /^[A-Za-z0-9_-]{1,128}$/.test(String(entry.id || '')))
                : [];
            if (!entrySnapshot.size && legacyEntries.length) {
                const batch = db.batch();
                legacyEntries.forEach(entry => batch.set(entriesRef.doc(String(entry.id)), entry));
                await batch.commit();
                entries = legacyEntries;
            }
            const normalized = { ...data, entries };
            renderWalletBalances(normalized);
            renderWalletEntries(normalized);
        } catch (e) { showToast('Sync error: ' + e.message, 'error'); }
    }

    function computeWalletBalances(data) {
        const members = Array.isArray(data.members) ? data.members.filter(member => typeof member === 'string') : [];
        const paid = Object.create(null), fairShare = Object.create(null);
        members.forEach(m => { paid[m] = 0; fairShare[m] = 0; });
        (Array.isArray(data.entries) ? data.entries : []).forEach(e => {
            if (!e || typeof e !== 'object') return;
            const amount = Number(e.amount);
            if (!Number.isFinite(amount) || amount < 0) return;
            const among = Array.isArray(e.splitAmong) && e.splitAmong.length ? e.splitAmong.filter(member => members.includes(member)) : members;
            const share = amount / (among.length || 1);
            if (typeof e.paidBy === 'string' && paid[e.paidBy] !== undefined) paid[e.paidBy] += amount;
            among.forEach(member => { if (fairShare[member] !== undefined) fairShare[member] += share; });
        });
        return members.map(m => ({ email: m, name: (data.memberNames || {})[m] || m, net: Math.round((paid[m] - fairShare[m]) * 100) / 100 }));
    }

    function renderWalletBalances(data) {
        const c = document.getElementById('familyWalletBalances');
        if (!c) return;
        const balances = computeWalletBalances(data);
        c.innerHTML = balances.map(b => `
            <div style="display:flex; justify-content:space-between; padding:6px 0; font-size:13px;">
                <span>${sanitizeHTML(b.name)}</span>
                <span style="font-weight:700; color:${b.net >= 0 ? '#34c759' : '#ff3b30'};">${b.net >= 0 ? '+' : ''}₹${b.net.toLocaleString('en-IN')}</span>
            </div>
        `).join('');
    }

    function renderWalletEntries(data) {
        const c = document.getElementById('familyWalletEntries');
        if (!c) return;
        const entries = (Array.isArray(data.entries) ? data.entries : []).filter(entry => entry && typeof entry === 'object').slice().reverse();
        if (!entries.length) { c.innerHTML = '<p style="text-align:center; font-size:12px; color:#8e8e93; padding:15px 0;">No expenses yet. Add one below! 👇</p>'; return; }
        c.innerHTML = entries.map(e => `
            <div class="expense-item">
                <div><b style="font-size:13px;">${sanitizeHTML(e.desc || '')}</b><br>
                <span style="font-size:11px; color:#8e8e93;">Paid by ${sanitizeHTML((data.memberNames || {})[e.paidBy] || e.paidBy)} · ${sanitizeHTML(String(e.date || ''))}</span></div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-weight:700; color:#ff3b30;">₹${Number.isFinite(Number(e.amount)) && Number(e.amount) >= 0 ? Number(e.amount).toLocaleString('en-IN') : '0'}</span>
                    <button data-entry-index="${entries.indexOf(e)}" style="background:none; border:none; color:#ff3b30; cursor:pointer; font-size:16px;">✖</button>
                </div>
            </div>
        `).join('');
        c.querySelectorAll('[data-entry-index]').forEach(button => {
            button.addEventListener('click', () => deleteWalletEntry(entries[Number(button.dataset.entryIndex)].id));
        });
    }

    async function addWalletEntry() {
        const active = getActiveFamilyWallet();
        if (!active || !currentUser) return;
        if (!currentUser.email || !currentUser.emailVerified) return showToast('Verify your email before adding shared expenses.', 'warning');
        const desc = document.getElementById('familyWalletDescInput').value.trim();
        const amount = safeNum(document.getElementById('familyWalletAmtInput').value);
        if (!desc || desc.length > 200 || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
            return showToast('Enter a description (max 200 characters) and a valid amount.', 'error');
        }
        try {
            const ref = db.collection('family_wallets').doc(active.code);
            const doc = await ref.get();
            const data = doc.data() || {};
            const members = Array.isArray(data.members) ? data.members.filter(member => typeof member === 'string') : [];
            const email = typeof currentUser.email === 'string' ? currentUser.email.toLowerCase() : '';
            if (!email || !members.includes(email)) throw new Error('You are not a member of this wallet.');
            const id = db.collection('family_wallets').doc().id;
            const entry = {
                id, desc, amount, paidBy: email, paidByUid: currentUser.uid,
                date: getTodayStr(), splitAmong: members
            };
            await ref.collection('entries').doc(id).set(entry);
            document.getElementById('familyWalletDescInput').value = '';
            document.getElementById('familyWalletAmtInput').value = '';
            await syncFamilyWallet();
            hapticFeedback && hapticFeedback('success');
            showToast('Expense added! 💸', 'success');
        } catch (e) { showToast('Error: ' + e.message, 'error'); }
    }

    async function deleteWalletEntry(id) {
        const active = getActiveFamilyWallet();
        if (!active) return;
        if (!currentUser?.email || !currentUser.emailVerified) return showToast('Verify your email before deleting shared expenses.', 'warning');
        try {
            const ref = db.collection('family_wallets').doc(active.code);
            const doc = await ref.get();
            const data = doc.data() || {};
            const members = Array.isArray(data.members) ? data.members.filter(member => typeof member === 'string') : [];
            const email = typeof currentUser.email === 'string' ? currentUser.email.toLowerCase() : '';
            if (!email || !members.includes(email)) throw new Error('You are not a member of this wallet.');
            await ref.collection('entries').doc(id).delete();
            await syncFamilyWallet();
        } catch (e) { showToast('Error: ' + e.message, 'error'); }
    }
