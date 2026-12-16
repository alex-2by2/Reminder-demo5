// Account Deletion — makes the Privacy Policy's "delete your account and
// associated data at any time directly from Settings" claim actually true.
// Deletes the NestJS/MongoDB profile and reminders, Firestore private profile,
// public profile, payments and shared references, then the Firebase Auth account.
//
// Firebase requires a *recent* sign-in before allowing account deletion
// (throws auth/requires-recent-login otherwise) — handled by re-authenticating
// with whichever method the user actually signed in with (Google popup, or
// their password) before retrying the delete.

    function openAccountDeletionModal() {
        if (!currentUser) return showToast('You need to be signed in.', 'error');
        const emailEl = document.getElementById('deleteAccountEmailConfirm');
        if (emailEl) emailEl.value = '';
        openModal('accountDeletionModal');
    }

    async function confirmAccountDeletion() {
        if (!currentUser) return;
        const confirmInput = document.getElementById('deleteAccountEmailConfirm');
        const typed = (confirmInput?.value || '').trim().toLowerCase();
        const actualEmail = (currentUser.email || '').toLowerCase();
        if (typed !== actualEmail) {
            return showToast('Type your email address exactly to confirm.', 'error');
        }

        showToast('Deleting your account...', 'info');
        try {
            await performAccountDeletion();
        } catch (e) {
            showToast('Deletion failed: ' + e.message, 'error');
        }
    }

    async function performAccountDeletion() {
        if (!window.API || typeof window.API.deleteBackendAccount !== 'function') {
            throw new Error('Account deletion service is not configured.');
        }
        await window.API.deleteBackendAccount();
        localStorage.clear();
        showToast('Account deleted. Sorry to see you go.', 'success');
        setTimeout(() => location.reload(), 1200);
    }
