// Speed-dial FAB menu, page switching/navigation, app-lock PIN, Firebase auth (Google/email login, register, logout, password reset), unique ID generation, email verification.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".
    function toggleSidebar() {
        const collapsed = document.body.classList.toggle('sidebar-collapsed');
        const toggle = document.querySelector('.sidebar-toggle');
        if (toggle) {
            toggle.setAttribute('aria-expanded', String(!collapsed));
            toggle.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');
            toggle.setAttribute('title', collapsed ? 'Expand navigation' : 'Collapse navigation');
        }
    }

    function toggleFabMenu() {
        fabMenuOpen = !fabMenuOpen;
        const mainFabBtn = $id('mainFabBtn');
        const fabBackdrop = $id('fabBackdrop');
        if (mainFabBtn) mainFabBtn.classList.toggle('open', fabMenuOpen);
        document.querySelectorAll('.fab-speed-item').forEach(el => el.classList.toggle('show', fabMenuOpen));
        if (fabBackdrop) fabBackdrop.classList.toggle('show', fabMenuOpen);
        hapticFeedback('light');
    }

    function closeFabMenu() {
        if (!fabMenuOpen) return;
        fabMenuOpen = false;
        const mainFabBtn = $id('mainFabBtn');
        const fabBackdrop = $id('fabBackdrop');
        if (mainFabBtn) mainFabBtn.classList.remove('open');
        document.querySelectorAll('.fab-speed-item').forEach(el => el.classList.remove('show'));
        if (fabBackdrop) fabBackdrop.classList.remove('show');
    }

    function fabAction(action) {
        closeFabMenu();
        if (action === 'chat') openAIChat();
        else if (action === 'voice') startSmartVoiceAssistant();
        else if (action === 'search') openGlobalSearch();
        else if (action === 'recommend') openModal('aiRecommendModal');
    }
    let editId = null; 
    let userLevel = 1;
    let selectedDateFilter = null; 
    let currentImageBase64 = null; 
    let isDoc = false;
    let userName = "User"; 
    let userAlarmSound = "https://actions.google.com/sounds/v1/alarms/beep_short.ogg";
    let voiceAlarmEnabled = false; 
    let pomoInterval; 
    let pomoTime = 1500;
    let chartInstance = null;
    let focusAudio = new Audio();
    let currentCalMonth = new Date().getMonth(); 
    let currentCalYear = new Date().getFullYear();
    let deletedTaskTemp = null; 
    let deleteTimeout = null;
    let wakeLock = null; 
    let activeTagFilter = ""; 
    let waterCount = 0;
    // BUGFIX: waterDate was read/written as a bare variable in
    // js/06-lifestyle/05-health-dashboard.js (logWaterCup/getHealthSnapshot)
    // on the mistaken assumption it was already declared here alongside
    // waterCount, matching the pair already synced to the cloud (see
    // js/01-core/03-sync-profile.js). It never was — confirmed via a real
    // ReferenceError in production.
    let waterDate = null;
    let mediaRecorder; 
    let audioChunks = [];
    let voiceMemoBase64 = null;
    let isProUser = false; 
    let appPinCode = localStorage.getItem("appPin") || null;
    let currentEnteredPin = "";
    let isMusicPlaying = false;
    let syncTimeout = null;
    let syncPromiseResolve = null;
    let isLoggingOut = false;
    let calView = 'month'; // 'month' | 'week' | 'agenda'
    let reportPeriod = 'week'; // 'week' | 'month'
    let currentWeekStart = (() => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); d.setHours(0,0,0,0); return d; })();

    // --- Navigation ---
    function switchPage(pageId) {
        const pageEl = document.getElementById('page-' + pageId);
        if (!pageEl) return;
        const isNewPage = !pageEl.classList.contains('active');
        document.querySelectorAll('.page-section').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach(n => { n.classList.remove('active'); n.removeAttribute('aria-current'); });
        pageEl.classList.add('active');
        if (isNewPage) window.scrollTo({ top: 0, behavior: 'instant' });

        // Sub-pages show "More" as active nav
        const navId = ['finance','student','journal'].includes(pageId) ? 'more' : pageId;
        const navEl = document.getElementById('nav-' + navId);
        if (navEl) { navEl.classList.add('active'); navEl.setAttribute('aria-current', 'page'); }

        if(pageId === 'add') {
            loadDraft();
            loadCustomTemplates();
            const advancedPanel = document.getElementById('advancedOptionsPanel');
            if (advancedPanel && !window._editMode) advancedPanel.style.display = 'none';
        }
        if(pageId === 'home') {
            setVal("taskInput", "");
            setTxt("notesInput", "");
            setVal("timeInput", "");
            setVal("repeatInput", "none");
            setVal("priorityInput", "medium");
            setVal("tagsInput", "");
            const asEl = $id("assigneeInput"); if(asEl) asEl.value = "";
            const subtasksContainer = $id("subtasksContainer"); if(subtasksContainer) subtasksContainer.innerHTML = "";
            removeImage(); 
            removeVoiceMemo();
            editId = null; 
            window._editMode = false;
            const customRepeatUI = $id("customRepeatUI"); if(customRepeatUI) customRepeatUI.style.display = "none";
            // Close Advanced Options panel
            const advPanel = $id('advancedOptionsPanel');
            const advArrow = $id('advOptionsArrow');
            if (advPanel) advPanel.style.display = 'none';
            if (advArrow) advArrow.style.transform = '';
            const _sb1 = $id("submitBtn"); if(_sb1) _sb1.innerText = "Save Task"; 
            const _mt2 = $id("modalTitle"); if(_mt2) _mt2.innerText = "New Task";
            setVal("preAlarmInput", "0");
            setVal("categoryOverrideInput", "");
            updateCategoryPreview();
        }
        if (pageId === 'finance') { renderFinanceDashboard(); setFinTab('expenses'); }
        if (pageId === 'student') { renderExamCountdowns(); renderSubjects(); updateStudySubjectSelect(); setTimeout(renderStudyAnalytics, 150); }
        if (pageId === 'journal') {
            setTxt('journalTodayLabel', new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'}));
            renderJournalEntries();
            loadTodayJournalEntry();
            renderJournalStats();
        }
        if (pageId === 'more') {
            renderMorePinned();
            updatePinStars();
            const searchEl = document.getElementById('moreSearchInput');
            if (searchEl) searchEl.value = '';
            filterMoreFeatures();
            if (typeof updateMorePageLabel === 'function') updateMorePageLabel();
        }
    }

    // --- Initialization ---
    window.addEventListener('load', () => {
        setTimeout(() => {
            const splash = $id('splashScreen');
            if (splash) splash.style.opacity = '0';
            setTimeout(() => { 
                if (splash) splash.style.display = 'none'; 
                if(appPinCode && localStorage.getItem("loggedIn") === "true") { 
                    const _ps = $id("pinScreen"); if(_ps) _ps.style.display = "flex"; 
                } else { 
                    checkMorningBriefing(); 
                }
            }, 500);
        }, 1500);
    });

    document.addEventListener("DOMContentLoaded", () => {
        runSchemaMigrations();
        applyTimeOfDayTheme(); 
        isProUser = localStorage.getItem("isPro") === "true";
        const proBadge = document.getElementById("proBadgeDisplay");
        if(isProUser && proBadge) { proBadge.style.display = "inline-flex"; }
        const appLockToggle = document.getElementById("appLockToggle");
        if(appPinCode && appLockToggle) appLockToggle.checked = true;

        // CONSOLIDATED: this used to be three separate online/offline handler
        // pairs spread across js/01, js/06 and js/08 (each added independently,
        // none aware of the others). Net effect was 2-3 overlapping toasts and
        // up to 3 simultaneous syncToCloud() calls every time connectivity
        // changed. This single pair now does everything all three used to do.
        window.addEventListener('offline', () => {
            const _sst4 = document.getElementById("syncStatusText"); if (_sst4) _sst4.innerText = "Offline Mode";
            const _banner = document.getElementById('offlineBanner'); if (_banner) _banner.classList.add('show');
            showToast("Working in Offline Mode.", "error");
        });
        window.addEventListener('online', () => {
            setTxt("syncStatusText", "☁️ Syncing...");
            const _banner = document.getElementById('offlineBanner'); if (_banner) _banner.classList.remove('show');
            showToast("Back online! Syncing...", "success");
            syncToCloud();
            if (window.requestBackgroundSync) window.requestBackgroundSync('sync-reminders');
        });
        
        // પેજ ખુલે ત્યારે તરત જ લિસ્ટ અને કેલેન્ડર બતાવો
        loadReminders();
        renderGettingStartedCard();
        renderHomeCalendar();
        renderProjectDropdown();
        renderMoodTracker();
        renderSleepTracker();
        if (typeof renderTodayShiftWidget === 'function') renderTodayShiftWidget();
        if (typeof renderHomeMoodWidget === 'function') renderHomeMoodWidget();
        if (typeof renderHealthSnapshotWidget === 'function') renderHealthSnapshotWidget();
        if (typeof renderFinanceSnapshotWidget === 'function') renderFinanceSnapshotWidget();
        if (typeof refreshCoinDisplay === 'function') refreshCoinDisplay();
        setFontSize(localStorage.getItem("appFontSize") || "medium", false);
        const webhookInput = document.getElementById("webhookUrlInput");
        const gcalInput = document.getElementById("gcalClientIdInput");
        if (webhookInput) webhookInput.value = localStorage.getItem("webhookUrl") || "";
        if (gcalInput) gcalInput.value = localStorage.getItem("gcalClientId") || "";
        // Regenerate shift reminders daily
        const lastShiftSync = localStorage.getItem('lastShiftSync');
        const todayStr2 = getTodayStr();
        if (lastShiftSync !== todayStr2) {
            syncShiftReminders();
            createBirthdayReminders();
            localStorage.setItem('lastShiftSync', todayStr2);
            // Run automations daily
            setTimeout(() => { if(typeof runAutomations === 'function') runAutomations(); }, 3000);
        }
        // Apply widget preferences
        setTimeout(applyWidgetPrefs, 500);
        // Show notification badge if unread
        setTimeout(() => {
            const log = safeStorage('notifLog', []);
            const unread = log.filter(n => !n.read).length;
            if(unread > 0) showToast(unread + ' unread notification(s)', 'info');
        }, 2000);
    });

    // --- App Lock ---
    function enterPin(num) {
        if (currentEnteredPin.length < 4) {
            currentEnteredPin += num;
            const dot = document.getElementById("dot" + currentEnteredPin.length);
            if (dot) dot.style.background = "var(--primary)";
            if (currentEnteredPin.length === 4) {
                setTimeout(async () => {
                    const storedHash = localStorage.getItem("appPinHash");
                    const storedPlain = localStorage.getItem("appPin"); // legacy
                    let correct = false;
                    if (storedHash) {
                        const hash = await sha256(currentEnteredPin);
                        correct = hash === storedHash;
                    } else if (storedPlain) {
                        correct = currentEnteredPin === storedPlain;
                        // Upgrade to hash on first correct entry
                        if (correct) sha256(storedPlain).then(h => { localStorage.setItem("appPinHash", h); localStorage.removeItem("appPin"); });
                    } else {
                        correct = currentEnteredPin === (appPinCode || '');
                    }
                    if (correct) {
                        appPinCode = currentEnteredPin;
                        const ps = document.getElementById("pinScreen");
                        if (ps) ps.style.display = "none";
                        checkMorningBriefing();
                        hapticFeedback('success');
                    } else {
                        showToast("Incorrect PIN!", "error");
                        hapticFeedback('medium');
                        clearPin();
                    }
                }, 200);
            }
        }
    }
    
    function clearPin() { 
        currentEnteredPin = ""; 
        document.querySelectorAll(".pin-dot").forEach(d => d.style.background = ""); 
    }
    
    function deletePin() { 
        if (currentEnteredPin.length > 0) { 
            const dot = document.getElementById("dot" + currentEnteredPin.length);
            if (dot) dot.style.background = "";
            currentEnteredPin = currentEnteredPin.slice(0, -1); 
        } 
    }
    
    function toggleAppLockSetup() {
        const toggle = document.getElementById("appLockToggle");
        if (toggle.checked) {
            const pin = prompt("Enter a 4-digit PIN for App Lock:");
            if (pin && /^\d{4}$/.test(pin)) {
                sha256(pin).then(hash => {
                    appPinCode = pin; // keep in memory for session
                    localStorage.setItem("appPinHash", hash);
                    localStorage.removeItem("appPin"); // remove old plain-text pin
                    showToast("App Lock Enabled! 🔒", "success");
                });
            } else {
                toggle.checked = false;
                showToast("Use exactly 4 digits!", "error");
            }
        } else {
            appPinCode = null;
            localStorage.removeItem("appPin");
            localStorage.removeItem("appPinHash");
            showToast("App Lock Disabled", "info");
        }
    }

    // --- Morning Briefing ---

    // --- Authentication ---
    auth.onAuthStateChanged(user => {
        if (user) {
            currentUser = user; 
            localStorage.setItem("loggedIn", "true");
            document.getElementById('authScreen').style.display = 'none'; 
            document.getElementById('mainApp').style.display = 'flex';
            switchPage('home');
            if(!appPinCode) showToast("Logged in! Ready.", "success"); 
            // Nudge email/password users to verify (Google sign-in accounts are already verified by Google)
            if (!user.emailVerified && user.providerData.some(p => p.providerId === 'password')) {
                setTimeout(() => showToast("Please verify your email — check your inbox 📧", "warning"), 2500);
            }
            // First-time onboarding (fires once, regardless of signup method)
            if (localStorage.getItem('onboardingComplete') !== 'true') {
                setTimeout(() => openModal('onboardingModal'), 600);
            }
            startCloudSync();
            // Connect the signed-in Firebase identity to the NestJS/MongoDB API.
            // Failure is non-blocking; the existing Firestore app remains usable.
            if (typeof window.EASY_LIFE_API_BASE_URL === 'string' && window.EASY_LIFE_API_BASE_URL.trim() && window.API && typeof window.API.getBackendProfile === 'function') {
                window.API.getBackendProfile().then(function (profile) {
                    if (currentUser !== user) return;
                    window.backendUserProfile = profile;
                    if (window.AppLogger) window.AppLogger.info('Backend profile connected.');
                }).catch(function (error) {
                    if (currentUser !== user) return;
                    window.backendUserProfile = null;
                    if (window.AppLogger) window.AppLogger.warn('Backend profile connection failed:', error.message);
                });
            }
            loadSharedWithMe();
            if (typeof runPostLoginHooks === 'function') runPostLoginHooks();
        } else {
            if (typeof stopCloudSync === "function") stopCloudSync();
            currentUser = null;
            window.backendUserProfile = null;
            localStorage.setItem("loggedIn", "false");
            document.getElementById('authScreen').style.display = 'block'; 
            document.getElementById('mainApp').style.display = 'none';
        }
    });

    function resendVerificationEmail() {
        if (!currentUser) return showToast("Not logged in", "error");
        if (currentUser.emailVerified) return showToast("Already verified! ✅", "success");
        currentUser.sendEmailVerification().then(() => {
            showToast("Verification email sent! 📧", "success");
        }).catch((e) => showToast(e.message, "error"));
    }

    function generateUniqueId() {
        const now = new Date();
        const yyyymm = now.getFullYear() + String(now.getMonth()+1).padStart(2,'0');
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const random = new Uint32Array(10);
        crypto.getRandomValues(random);
        const suffix = Array.from(random, value => alphabet[value % alphabet.length]).join('');
        return yyyymm + suffix;
    }

    function loginWithGoogle() { 
        const provider = new firebase.auth.GoogleAuthProvider(); 
        auth.signInWithRedirect(provider).catch(err => showToast(err.message, "error")); 
    }

    // Handles the result after Google redirects back to the app (signInWithRedirect
    // doesn't resolve inline like signInWithPopup did - it navigates away and back).
    auth.getRedirectResult().then((result) => {
        if (!result || !result.user) return;
        const ref = db.collection("users").doc(result.user.uid);
        ref.get().then(doc => {
            const update = { userName: result.user.displayName };
            if (!doc.exists || !doc.data().uniqueId) {
                update.uniqueId = generateUniqueId();
                update.joinedAt = doc.exists && doc.data().joinedAt ? doc.data().joinedAt : new Date().toISOString();
            }
            if (!doc.exists) { update.userLevel = 1; update.habitXP_tasks = 0; update.termsAcceptedAt = new Date().toISOString(); update.termsVersion = "2026-08-02"; }
            ref.set(update, { merge: true });
            db.collection("public_profiles").doc(result.user.uid).set({
                userName: update.userName,
                habitXP_tasks: update.habitXP_tasks ?? 0,
                uniqueId: update.uniqueId || doc.data()?.uniqueId || null
            }, { merge: true }).catch(() => {});
        });
    }).catch(err => showToast(err.message, "error"));
    
    function passwordStrengthScore(pw) {
        let score = 0;
        if (pw.length >= 8) score++;
        if (pw.length >= 12) score++;
        if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
        if (/[0-9]/.test(pw)) score++;
        if (/[^a-zA-Z0-9]/.test(pw)) score++;
        return score; // 0-5
    }

    function updatePasswordStrengthMeter() {
        const pw = document.getElementById('passwordInput').value;
        const meter = document.getElementById('passwordStrengthMeter');
        const bar = document.getElementById('passwordStrengthBar');
        const label = document.getElementById('passwordStrengthLabel');
        if (!pw) { meter.style.display = 'none'; return; }
        meter.style.display = 'block';
        const score = passwordStrengthScore(pw);
        const pct = Math.min(100, (score / 5) * 100);
        const [color, text] = score <= 2 ? ['#ff3b30', 'Weak — needs at least 8 characters'] : score === 3 ? ['#ff9500', 'Medium'] : ['#34c759', 'Strong'];
        bar.style.width = pct + '%';
        bar.style.background = color;
        label.style.color = color;
        label.innerText = text;
    }

    function registerUser() { 
        if (typeof tosCheckboxOk === 'function' && !tosCheckboxOk()) return;
        const email = document.getElementById("emailInput").value; 
        const password = document.getElementById("passwordInput").value; 
        if(!email) return showToast("Enter a valid email", "error");
        // Minimum raised from Firebase's own bare 6-character floor to a
        // real length+variety check — 8 chars is the length NIST 800-63B
        // recommends focusing on, rather than arbitrary complexity rules.
        // Only enforced here, at registration — existing accounts created
        // under the old 6-char minimum aren't retroactively locked out at
        // login (see loginUser(), unchanged).
        if (passwordStrengthScore(password) < 2) {
            return showToast("Use at least 8 characters for your password.", "error");
        }
        auth.createUserWithEmailAndPassword(email, password).then((u) => { 
            const uid = generateUniqueId();
            db.collection("users").doc(u.user.uid).set({ reminders: [], habits: [], userLevel: 1, habitXP_tasks: 0, userName: "User", alarmSound: userAlarmSound, voiceAlarm: false, uniqueId: uid, joinedAt: new Date().toISOString(), termsAcceptedAt: new Date().toISOString(), termsVersion: "2026-08-02" }); 
            db.collection("public_profiles").doc(u.user.uid).set({ userName: "User", habitXP_tasks: 0, uniqueId: uid }).catch(() => {});
            u.user.sendEmailVerification().then(() => {
                showToast("Account created! Check your email to verify. ✉️", "success");
            }).catch(() => {
                showToast("Account created!", "success");
            });
        }).catch((e) => showToast(e.message, "error")); 
    }
    
    function loginUser() { 
        const email = document.getElementById("emailInput").value; 
        const password = document.getElementById("passwordInput").value; 
        if(!email || !password) return showToast("Enter email and password", "error"); 
        auth.signInWithEmailAndPassword(email, password).catch((e) => {
            if (e.code === 'auth/multi-factor-auth-required' && typeof handleMFASignInChallenge === 'function') {
                handleMFASignInChallenge(e);
            } else {
                showToast(e.message, "error");
            }
        }); 
    }
    
    function resetPassword() { 
        const email = document.getElementById("emailInput").value; 
        if(!email) return showToast("Enter your email address first!", "error"); 
        auth.sendPasswordResetEmail(email).then(() => { 
            showToast("Password reset link sent!", "success"); 
        }).catch((e) => showToast(e.message, "error")); 
    }
    
    async function logoutUser() {
        if (!currentUser || isLoggingOut) return;
        isLoggingOut = true;
        const synced = await syncToCloud(true);
        if (!synced) {
            const discard = window.confirm(
                "Your latest changes could not be saved to the cloud. Logging out will remove this device's local data. Log out anyway?"
            );
            if (!discard) {
                isLoggingOut = false;
                return;
            }
        }
        try {
            await auth.signOut();
            showToast("Logged out.", "info");
            localStorage.clear();
            location.reload();
        } catch (error) {
            isLoggingOut = false;
            showToast("Logout failed. Your local data has been kept.", "error");
        }
    }

    // --- Cloud Syncing ---
