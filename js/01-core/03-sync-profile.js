// Cloud sync (startCloudSync/syncToCloud), theme & calendar color settings, profile settings/modal, generic modal open/close, leaderboard.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".
    let cloudSyncUnsubscribe = null;

    function stopCloudSync() {
        if (typeof cloudSyncUnsubscribe === "function") {
            cloudSyncUnsubscribe();
            cloudSyncUnsubscribe = null;
        }
    }

    function startCloudSync() {
        stopCloudSync();
        if (!currentUser) return;
        const syncUid = currentUser.uid;
        cloudSyncUnsubscribe = db.collection("users").doc(syncUid).onSnapshot((doc) => {
            // Ignore callbacks already queued for a previous signed-in account.
            if (!currentUser || currentUser.uid !== syncUid) return;
            if (doc.exists) {
                const data = doc.data();
                if(!doc.metadata.hasPendingWrites) {
                    // Apply conflict resolution for critical data
                    if (typeof applyCloudDataWithConflictResolution === 'function') {
                        applyCloudDataWithConflictResolution(data);
                    } else {
                        localStorage.setItem("reminders", JSON.stringify(data.reminders || [])); 
                        localStorage.setItem("habits", JSON.stringify(data.habits || []));
                    }
                    localStorage.setItem("userLevel", data.userLevel || 1); 
                    localStorage.setItem("habitXP_tasks", data.habitXP_tasks || 0);
                    userName = data.userName || "User"; 
                    userAlarmSound = data.alarmSound || "https://actions.google.com/sounds/v1/alarms/beep_short.ogg";
                    voiceAlarmEnabled = data.voiceAlarm || false;
                    if(data.waterDate === getTodayStr()) { 
                        waterCount = data.waterCount || 0; 
                    } else { 
                        waterCount = 0; 
                    } 
                    waterDate = getTodayStr();
                    if(data.customTemplates) localStorage.setItem("customTemplates", JSON.stringify(data.customTemplates));
                    if(data.projects) localStorage.setItem("projects", JSON.stringify(data.projects));
                    if(data.moodLog) localStorage.setItem("moodLog", JSON.stringify(data.moodLog));
                    if(data.sleepLog) localStorage.setItem("sleepLog", JSON.stringify(data.sleepLog));
                    if(data.savingsGoals) localStorage.setItem("savingsGoals", JSON.stringify(data.savingsGoals));
                    if(data.eventColor) localStorage.setItem("eventColor", data.eventColor);
                    if(data.khataData) localStorage.setItem("khataData", JSON.stringify(data.khataData));
                    // Keep finance data and the daily goal symmetric with syncToCloud().
                    // These fields were uploaded but never restored on another device.
                    if(data.finData !== undefined) localStorage.setItem("finData", JSON.stringify(data.finData));
                    if(data.dailyTaskGoal !== undefined) localStorage.setItem("dailyTaskGoal", String(data.dailyTaskGoal));
                    if(data.morePinnedFeatures) localStorage.setItem("morePinnedFeatures", JSON.stringify(data.morePinnedFeatures));
                    if(data.coinBalance !== undefined) localStorage.setItem("coinBalance", String(data.coinBalance));
                    if(data.rewards) localStorage.setItem("rewards", JSON.stringify(data.rewards));
                    if(data.weeklyMissions) localStorage.setItem("weeklyMissions", JSON.stringify(data.weeklyMissions));
                    if(data.emergencyContacts) localStorage.setItem("emergencyContacts", JSON.stringify(data.emergencyContacts));
                    if(data.analyticsConsent) localStorage.setItem("analyticsConsent", data.analyticsConsent);
                    if (typeof refreshCoinDisplay === 'function') refreshCoinDisplay();
                    if(data.familyMembers) localStorage.setItem("familyMembers", JSON.stringify(data.familyMembers));
                    if(data.smartSettings) localStorage.setItem("smartSettings", JSON.stringify(data.smartSettings));
                    updateNotifBadge();
                    if(data.holidayColor) localStorage.setItem("holidayColor", data.holidayColor);
                    applyCalendarColors();
                    if(data.warranties) localStorage.setItem("warranties", JSON.stringify(data.warranties));
                    if(data.vehicleLogs) localStorage.setItem("vehicleLogs", JSON.stringify(data.vehicleLogs));
                    if(data.birthdays) localStorage.setItem("birthdays", JSON.stringify(data.birthdays));
                    if(data.homeManagement) localStorage.setItem("homeManagement", JSON.stringify(data.homeManagement));
                    if(data.quickNotes) localStorage.setItem("quickNotes", JSON.stringify(data.quickNotes));
                    if(data.pomodoroHistory) localStorage.setItem("pomodoroHistory", JSON.stringify(data.pomodoroHistory));
                    if(data.webhookUrl !== undefined) localStorage.setItem("webhookUrl", data.webhookUrl);
                    if(data.gcalClientId !== undefined) localStorage.setItem("gcalClientId", data.gcalClientId);
                    if(data.appFontSize) localStorage.setItem("appFontSize", data.appFontSize);
                    if(data.shiftConfig) localStorage.setItem("shiftConfig", JSON.stringify(data.shiftConfig));
                    // Entitlement comes from the server-owned Firestore fields,
                    // and is valid only while its explicit expiry is in the future.
                    const proExpiryMs = Date.parse(data.proExpiresAt || "");
                    const hasValidPro = data.isProUser === true
                        && Number.isFinite(proExpiryMs)
                        && proExpiryMs > Date.now();
                    isProUser = hasValidPro;
                    localStorage.setItem("isPro", hasValidPro ? "true" : "false");
                    if (hasValidPro) {
                        localStorage.setItem("proExpiresAt", data.proExpiresAt);
                    } else {
                        localStorage.removeItem("proExpiresAt");
                    }
                    const _pb = document.getElementById("proBadgeDisplay");
                    if (_pb) _pb.style.display = hasValidPro ? "inline-flex" : "none";
                    // js/09-new-features/* — new feature data, synced the same way as everything above.
                    if(data.cyclePeriods) localStorage.setItem("cyclePeriods", JSON.stringify(data.cyclePeriods));
                    if(data.cycleSymptoms) localStorage.setItem("cycleSymptoms", JSON.stringify(data.cycleSymptoms));
                    if(data.cycleSettings) localStorage.setItem("cycleSettings", JSON.stringify(data.cycleSettings));
                    if(data.myFamilyWalletCodes) localStorage.setItem("myFamilyWalletCodes", JSON.stringify(data.myFamilyWalletCodes));
                    if(data.fitnessLog) localStorage.setItem("fitnessLog", JSON.stringify(data.fitnessLog));
                    if(data.webhooks) localStorage.setItem("webhooks", JSON.stringify(data.webhooks));
                    if(data.pinnedWidgets) localStorage.setItem("pinnedWidgets", JSON.stringify(data.pinnedWidgets));
                    if(data.recipes) localStorage.setItem("recipes", JSON.stringify(data.recipes));
                    if(data.mealPlan) localStorage.setItem("mealPlan", JSON.stringify(data.mealPlan));
                    if(data.shoppingList) localStorage.setItem("shoppingList", JSON.stringify(data.shoppingList));
                    // BUGFIX: recurringExps (js/07-automation/03-engagement-reports.js's
                    // recurring bills/EMI feature) had no cloud sync at all — same class of
                    // gap as the finData fix above. Switching devices silently lost every
                    // recurring-expense rule.
                    if(data.recurringExps) localStorage.setItem("recurringExps", JSON.stringify(data.recurringExps));
                    if(data.ratingFeedback) localStorage.setItem("ratingFeedback", JSON.stringify(data.ratingFeedback));
                    if(typeof renderFreeTierBadges === 'function') renderFreeTierBadges();

                    // Unique ID - retroactive backfill for existing accounts
                    let uid = data.uniqueId;
                    if (!uid) {
                        uid = generateUniqueId();
                        db.collection("users").doc(syncUid).set({ uniqueId: uid, joinedAt: data.joinedAt || new Date().toISOString() }, { merge: true });
                        db.collection("public_profiles").doc(syncUid).set({ uniqueId: uid, userName: data.userName || userName }, { merge: true }).catch(() => {});
                    }
                    localStorage.setItem("uniqueId", uid);
                    localStorage.setItem("joinedAt", data.joinedAt || new Date().toISOString());
                    const pcId = document.getElementById("profileCardId");
                    const pcName = document.getElementById("profileCardName");
                    if (pcId) pcId.innerText = "ID: " + uid;
                    if (pcName) pcName.innerText = userName;
                    
                    const displayNameEls = document.querySelectorAll(".user-display-name");
                    const profileNameInput = document.getElementById("profileNameInput");
                    const alarmSoundInput = document.getElementById("alarmSoundInput");
                    const voiceAlarmToggle = document.getElementById("voiceAlarmToggle");
                    displayNameEls.forEach((element) => { element.innerText = userName; });
                    if (profileNameInput) profileNameInput.value = userName;
                    if (alarmSoundInput) alarmSoundInput.value = userAlarmSound; 
                    if (voiceAlarmToggle) voiceAlarmToggle.checked = voiceAlarmEnabled;
                    const webhookInput = document.getElementById("webhookUrlInput");
                    const gcalInput = document.getElementById("gcalClientIdInput");
                    if (webhookInput) webhookInput.value = localStorage.getItem("webhookUrl") || "";
                    if (gcalInput) gcalInput.value = localStorage.getItem("gcalClientId") || "";
                    setFontSize(localStorage.getItem("appFontSize") || "medium", false);
                    renderSleepTracker();
                    renderTodayShiftWidget();
                    userLevel = data.userLevel || 1; 
                    
                    renderCustomTemplates();
                    renderProjectDropdown();
                    renderMoodTracker();
                    loadReminders(); 
                    loadHabits(); 
                    const _sst1=document.getElementById("syncStatusText"); if(_sst1) _sst1.innerText = "Synced";
                }
            }
        }, (err) => {
            // BUGFIX: this listener previously had no error callback — a permission
            // or connectivity error here failed completely silently, leaving the
            // user on stale data with zero indication sync had stopped.
            window.AppLogger && window.AppLogger.error('Realtime sync listener failed', err.message);
            const _sst = document.getElementById("syncStatusText"); if (_sst) _sst.innerText = "⚠️ Sync error";
            showToast("Couldn't stay connected to sync. Your changes are still saved locally.", "error");
        });
    }

    function syncToCloud(force = false) {
        if (isLoggingOut && !force) return Promise.resolve(false);
        if (!currentUser) return Promise.resolve(false);
        if (!navigator || !navigator.onLine) return Promise.resolve(false);
        const syncUid = currentUser.uid;
        const statusEl = document && document.getElementById ? document.getElementById("syncStatusText") : null;
        if (statusEl) {
            statusEl.innerText = "☁️ Saving...";
            if (statusEl.dataset) statusEl.dataset.state = "saving";
        }
        
        clearTimeout(syncTimeout);
        if (typeof syncPromiseResolve === "function") syncPromiseResolve(false);
        return new Promise((resolve) => {
            syncPromiseResolve = resolve;
            syncTimeout = setTimeout(() => {
                if (syncPromiseResolve === resolve) syncPromiseResolve = null;
                syncTimeout = null;
                try {
                    const dataToSave = {
                reminders: safeStorage("reminders", []), 
                habits: safeStorage("habits", []),
                userLevel: parseInt(localStorage.getItem("userLevel")) || 1, 
                habitXP_tasks: parseInt(localStorage.getItem("habitXP_tasks")) || 0,
                userName: userName, 
                alarmSound: userAlarmSound, 
                voiceAlarm: voiceAlarmEnabled, 
                customTemplates: safeStorage("customTemplates", []), 
                projects: safeStorage("projects", []),
                moodLog: safeStorage("moodLog", {}),
                sleepLog: safeStorage("sleepLog", {}),
                savingsGoals: safeStorage("savingsGoals", []),
                eventColor: localStorage.getItem("eventColor") || "#ff3b30",
                khataData: safeStorage("khataData", {"parties":[],"entries":[]}),
                // BUGFIX: finData (expenses/income/budgets/bills/EMIs/investments) was
                // never included here, so the Finance feature had no cloud backup at all —
                // reinstalling the app or switching devices silently lost every recorded
                // expense. Default shape matches getFinData() in 05-work-finance/02-finance.js.
                finData: safeStorage("finData", {"expenses":[],"income":[],"budgets":[],"bills":[],"emis":[],"investments":[]}),
                morePinnedFeatures: safeStorage("morePinnedFeatures", []),
                coinBalance: safeNum(localStorage.getItem("coinBalance"), 0),
                rewards: safeStorage("rewards", []),
                weeklyMissions: safeStorage("weeklyMissions", {}),
                emergencyContacts: safeStorage("emergencyContacts", []),
                analyticsConsent: localStorage.getItem("analyticsConsent") || null,
                familyMembers: safeStorage("familyMembers", []),
                smartSettings: safeStorage("smartSettings", {}),
                holidayColor: localStorage.getItem("holidayColor") || "#ff9500",
                warranties: safeStorage("warranties", []),
                vehicleLogs: safeStorage("vehicleLogs", []),
                birthdays: safeStorage("birthdays", []),
                homeManagement: safeStorage("homeManagement", []),
                quickNotes: safeStorage("quickNotes", []),
                pomodoroHistory: safeStorage("pomodoroHistory", []).slice(0,50),
                webhookUrl: localStorage.getItem("webhookUrl") || "",
                gcalClientId: localStorage.getItem("gcalClientId") || "",
                appFontSize: localStorage.getItem("appFontSize") || "medium",
                shiftConfig: safeStorage('shiftConfig', null),
                waterCount: waterCount, 
                waterDate: getTodayStr(), 
                // Pro entitlements are server-owned; never sync them from browser state.
                dailyTaskGoal: parseInt(localStorage.getItem("dailyTaskGoal")) || 5,
                // js/09-new-features/* — new feature data, same upload pattern as everything above.
                cyclePeriods: safeStorage("cyclePeriods", []),
                cycleSymptoms: safeStorage("cycleSymptoms", {}),
                cycleSettings: safeStorage("cycleSettings", {}),
                myFamilyWalletCodes: safeStorage("myFamilyWalletCodes", []),
                fitnessLog: safeStorage("fitnessLog", {}),
                webhooks: safeStorage("webhooks", []),
                pinnedWidgets: safeStorage("pinnedWidgets", ["tasks","habits","finance","mood"]),
                recipes: safeStorage("recipes", []),
                mealPlan: safeStorage("mealPlan", {}),
                shoppingList: safeStorage("shoppingList", []),
                recurringExps: safeStorage("recurringExps", []),
                ratingFeedback: safeStorage("ratingFeedback", [])
            };
            db.collection("users").doc(syncUid).set(dataToSave, {merge: true}).then(() => { 
                const statusEl = document && document.getElementById ? document.getElementById("syncStatusText") : null;
                if (statusEl) {
                    statusEl.innerText = "Synced";
                    if (statusEl.dataset) statusEl.dataset.state = "success";
                }
                resolve(true);
            }).catch((e) => { 
                const statusEl = document && document.getElementById ? document.getElementById("syncStatusText") : null;
                if (statusEl) {
                    statusEl.innerText = "Sync Error";
                    if (statusEl.dataset) statusEl.dataset.state = "error";
                }
                resolve(false);
            });
            // SECURITY: public_profiles holds ONLY the fields other users legitimately need to read
            // (leaderboard, family-member lookup by uniqueId). Everything else above — khataData,
            // moodLog, finance, journal, etc. — stays exclusively in the owner-only `users` document.
                    db.collection("public_profiles").doc(syncUid).set({
                        userName: userName,
                        habitXP_tasks: dataToSave.habitXP_tasks,
                        uniqueId: localStorage.getItem("uniqueId") || null
                    }, {merge: true}).catch(() => {});
                } catch (error) {
                    const statusEl = document && document.getElementById ? document.getElementById("syncStatusText") : null;
                    if (statusEl) {
                        statusEl.innerText = "Sync Error";
                        if (statusEl.dataset) statusEl.dataset.state = "error";
                    }
                    resolve(false);
                }
            }, 2000);
        });
    }

    // --- Settings & UI Helpers -->
    function setCalendarColors() {
        const eventColor = document.getElementById('eventColorInput').value;
        const holidayColor = document.getElementById('holidayColorInput').value;
        document.documentElement.style.setProperty('--event-color', eventColor);
        document.documentElement.style.setProperty('--holiday-color', holidayColor);
        document.documentElement.style.setProperty('--holiday-bg', holidayColor + '1a');
        localStorage.setItem('eventColor', eventColor);
        localStorage.setItem('holidayColor', holidayColor);
        syncToCloud();
        showToast('Calendar colors updated!', 'success');
    }

    function applyCalendarColors() {
        const eventColor = localStorage.getItem('eventColor') || '#ff3b30';
        const holidayColor = localStorage.getItem('holidayColor') || '#ff9500';
        document.documentElement.style.setProperty('--event-color', eventColor);
        document.documentElement.style.setProperty('--holiday-color', holidayColor);
        document.documentElement.style.setProperty('--holiday-bg', holidayColor + '1a');
        const eInput = document.getElementById('eventColorInput');
        const hInput = document.getElementById('holidayColorInput');
        if(eInput) eInput.value = eventColor;
        if(hInput) hInput.value = holidayColor;
    }

    // Applies the saved dark-mode preference on load. Used to also restore a
    // saved accent-color theme here too, before themes were removed in favor
    // of one fixed Liquid Glass identity — that branch is gone, this now only
    // does the one thing its name still promises.
    function applyTimeOfDayTheme() { 
        if (localStorage.getItem("darkMode") === "true") { 
            document.body.classList.add("dark-mode"); 
        } 
    }
    
    function saveProfileSettings() { 
        const profileNameInput = $id("profileNameInput");
        const alarmSoundInput = $id("alarmSoundInput");
        const voiceAlarmToggle = $id("voiceAlarmToggle");
        const webhookInput = $id("webhookUrlInput");
        const gcalInput = $id("gcalClientIdInput");
        const displayUserNames = document.querySelectorAll(".user-display-name");
        userName = profileNameInput ? profileNameInput.value.trim() || "User" : "User";
        userAlarmSound = alarmSoundInput ? alarmSoundInput.value : userAlarmSound;
        voiceAlarmEnabled = voiceAlarmToggle ? voiceAlarmToggle.checked : voiceAlarmEnabled;
        if (webhookInput) localStorage.setItem("webhookUrl", webhookInput.value.trim());
        if (gcalInput) localStorage.setItem("gcalClientId", gcalInput.value.trim());
        displayUserNames.forEach((element) => { element.innerText = userName; });
        updateMiniDashboard(); 
        syncToCloud(); 
        showToast("Settings saved!", "success"); 
    }

    function testAlarmSound() {
        const alarmSoundInput = $id("alarmSoundInput");
        if (!alarmSoundInput) return showToast("Alarm sound input unavailable.", "error");
        const sound = alarmSoundInput.value;
        new Audio(sound).play().catch(e => showToast("Could not play sound", "error"));
        hapticFeedback('light');
    }

    function openProfileModal() {
        const reminders = safeStorage('reminders', []);
        const habits = safeStorage('habits', []);
        const completedReminders = reminders.filter(r => r.status === 'completed').length;
        const habitXP = parseInt(localStorage.getItem('habitXP_tasks') || '0');
        const totalXP = (completedReminders + habitXP) * 10;
        const level = Math.floor((completedReminders + habitXP) / 5) + 1;
        const bestStreak = Math.max(0, ...habits.map(h => h.streak || 0));
        const uid = localStorage.getItem('uniqueId') || 'Generating...';
        const joined = localStorage.getItem('joinedAt');

        setTxt('profModalName', userName || 'User');
        setTxt('profModalEmail', currentUser?.email || '');
        setTxt('profModalUid', uid);
        setTxt('profModalJoined', joined ? new Date(joined).toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric'}) : '—');
        setTxt('profModalLevel', level);
        setTxt('profModalXP', totalXP);
        setTxt('profModalTasks', completedReminders);
        setTxt('profModalStreak', bestStreak);

        const verifyBanner = $id('profModalVerifyBanner');
        if (verifyBanner) {
            const needsVerification = !!(currentUser && !currentUser.emailVerified && (!window.Features || window.Features.isEnabled('emailVerificationBanner')));
            verifyBanner.style.display = needsVerification ? 'flex' : 'none';
        }

        openModal('profileModal');
    }

    function copyProfileId() {
        const uid = localStorage.getItem('uniqueId') || '';
        navigator.clipboard?.writeText(uid).then(() => showToast('ID Copied: ' + uid, 'success'))
            .catch(() => showToast('ID: ' + uid, 'info'));
        hapticFeedback('success');
    }

    const modalOpeners = new Map();

    function getActiveDialog() {
        return [...modalOpeners.keys()].reverse().find(overlay =>
            overlay.classList.contains('active') && overlay.getClientRects().length
        );
    }

    document.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const content = getActiveDialog()?.querySelector('.modal-content');
        if (!content) return;
        const stops = [...content.querySelectorAll('a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]')]
            .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') &&
                !el.closest('[inert]') && el.getClientRects().length &&
                getComputedStyle(el).visibility === 'visible');
        const edge = event.shiftKey ? stops[0] : stops.at(-1);
        if (!stops.includes(document.activeElement) || document.activeElement === edge) {
            event.preventDefault();
            (event.shiftKey ? stops.at(-1) ?? content : stops[0] ?? content).focus();
        }
    });

    function openModal(modalId) { 
        const overlay = document.getElementById(modalId);
        if (!overlay) return;
        if (!modalOpeners.has(overlay)) modalOpeners.set(overlay, document.activeElement);
        overlay.classList.add('active'); 
        if(modalId === 'analyticsModal') setTimeout(() => setReportPeriod(reportPeriod), 100); 

        const content = overlay.querySelector('.modal-content');
        if (content) {
            content.setAttribute('role', 'dialog');
            content.setAttribute('aria-modal', 'true');
            if (!content.hasAttribute('tabindex')) content.setAttribute('tabindex', '-1');
            const heading = content.querySelector('h2, h3, h4');
            if (heading) {
                if (!heading.id) heading.id = modalId + '-title';
                content.setAttribute('aria-labelledby', heading.id);
            }
            if (getActiveDialog() === overlay) content.focus();
        }
    }
    
    function closeModal(modalId) { 
        const overlay = document.getElementById(modalId);
        if (!overlay) return;
        const wasActive = getActiveDialog() === overlay;
        const opener = modalOpeners.get(overlay);
        overlay.classList.remove('active');
        modalOpeners.delete(overlay);
        if (wasActive) {
            const remainingDialog = getActiveDialog();
            if (opener?.getClientRects().length && (!remainingDialog || remainingDialog.contains(opener))) {
                opener.focus({ preventScroll: true });
            } else {
                remainingDialog?.querySelector('.modal-content')?.focus();
            }
        }
        // BUGFIX: closing a modal (e.g. via Escape, or tapping outside it) while a
        // voice memo was mid-recording used to leave the mic + MediaRecorder running
        // indefinitely — the browser's recording indicator stayed on with no way to
        // stop it short of reopening the modal and hitting "Stop." Release it here too.
        if (typeof mediaRecorder !== 'undefined' && mediaRecorder && mediaRecorder.state !== 'inactive') {
            try {
                mediaRecorder.stop();
                mediaRecorder.stream.getTracks().forEach(t => t.stop());
            } catch (e) { /* already stopped/released */ }
        }
    }

    // ACCESSIBILITY: .close-modal-btn elements are <span onclick="">, which are invisible to
    // keyboard/screen-reader users by default (no label, not tabbable, no Enter/Space activation).
    // Patch all of them once, in place, rather than editing every modal's markup individually.
    // Extended to cover .feature-tile (the 44-item "More" page grid) and .template-chip
    // (6 instances) — same gap, same fix.
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('.close-modal-btn, .nav-item, .feature-tile, .template-chip').forEach(btn => {
            if (btn.classList.contains('close-modal-btn') && !btn.hasAttribute('aria-label')) {
                btn.setAttribute('aria-label', 'Close');
            }
            if (!btn.hasAttribute('role')) btn.setAttribute('role', 'button');
            if (!btn.hasAttribute('tabindex')) btn.setAttribute('tabindex', '0');
            btn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    btn.click();
                }
            });
        });
        const toastContainer = document.getElementById('toastContainer');
        if (toastContainer) {
            toastContainer.setAttribute('aria-live', 'polite');
            toastContainer.setAttribute('role', 'status');
        }
    });

    // --- Leaderboard ---
    // Now one tab (of four) inside the merged Achievements modal — see
    // switchAchieveTab() in js/09-new-features/00-glue.js for the others
    // (Weekly Missions, Share Win, Refer & Earn). openLeaderboard() is kept
    // as the name people click from the single remaining feature tile.
    function openLeaderboard() {
        openModal('leaderboardModal');
        switchAchieveTab('rank');
    }

    function loadLeaderboardData() {
        const cont = $id("leaderboardContainer");
        if (!cont) return;
        cont.innerHTML = "<p style='text-align:center;'>Fetching...</p>";
        window.API.getLeaderboard(10).then((querySnapshot) => {
            let html = ""; 
            let rank = 1;
            let foundSelf = false;
            querySnapshot.forEach((doc) => {
                const data = doc.data(); 
                let trophy = rank === 1 ? "🥇" : (rank === 2 ? "🥈" : (rank === 3 ? "🥉" : "🏅"));
                const isMe = currentUser && doc.id === currentUser.uid;
                if (isMe) foundSelf = true;
                html += `<div style="padding:12px; background:${isMe ? '#e5f1ff' : '#ffffff'}; margin-bottom:8px; border-radius:12px; display:flex; justify-content:space-between; box-shadow:0 2px 4px rgba(0,0,0,0.02); ${isMe ? 'border:2px solid var(--primary);' : ''}"><span>${trophy} ${sanitizeHTML(data.userName || "Unknown")}${isMe ? ' (You)' : ''}</span><span style="font-weight:700; color:var(--primary);">${(data.habitXP_tasks||0)*10} XP</span></div>`;
                rank++;
            }); 
            cont.innerHTML = html || "<p>No data found.</p>";
            if (!foundSelf && currentUser) {
                const myXP = (parseInt(localStorage.getItem('habitXP_tasks')) || 0) * 10;
                cont.innerHTML += `<div style="margin-top:10px; padding:12px; background:#fff8e8; border-radius:12px; display:flex; justify-content:space-between; border:2px dashed #ff9500;"><span>🎯 You (not in top 10)</span><span style="font-weight:700; color:#ff9500;">${myXP} XP</span></div>`;
            }
        }).catch((err) => {
            // BUGFIX: this query previously had no .catch() at all — a network
            // or permissions error left the modal stuck on "Fetching..." forever.
            window.AppLogger && window.AppLogger.error('Leaderboard fetch failed', err.message);
            cont.innerHTML = "<p style='text-align:center; color:#8e8e93;'>Couldn't load the leaderboard. Check your connection and try again.</p>";
        });
    }

    // --- Full Calendar ---
