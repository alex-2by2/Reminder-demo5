import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { AlertCircle, CheckCircle2, LogOut, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { Button, Card, Input } from "./ui";
import { firebaseAuth, firestore, authPersistenceReady } from "../lib/firebase";
import { isValidEmail, needsTermsAcceptance, normalizeEmail, passwordStrengthScore } from "../lib/auth-utils";

const TERMS_VERSION = "2026-12-21";

function makeUniqueId() {
  const date = new Date();
  const month = date.getFullYear() + String(date.getMonth() + 1).padStart(2, "0");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = new Uint32Array(10);
  crypto.getRandomValues(random);
  const suffix = Array.from(random, (value) => alphabet[value % alphabet.length]).join("");
  return month + suffix;
}

async function ensureUserProfile(user: User, allowCreate = false) {
  const userRef = doc(firestore, "users", user.uid);
  const profileRef = doc(firestore, "public_profiles", user.uid);
  const existing = await getDoc(userRef);
  const data = existing.exists() ? existing.data() : null;
  const uniqueId = typeof data?.uniqueId === "string" && data.uniqueId
    ? data.uniqueId
    : makeUniqueId();
  const userName = typeof data?.userName === "string" && data.userName
    ? data.userName
    : user.displayName || user.email?.split("@")[0] || "User";

  if (!existing.exists() && !allowCreate) {
    throw new Error("profile-missing");
  }

  if (!existing.exists()) {
    await setDoc(userRef, {
      reminders: [],
      habits: [],
      userLevel: 1,
      habitXP_tasks: 0,
      userName,
      alarmSound: "https://actions.google.com/sounds/v1/alarms/beep_short.ogg",
      voiceAlarm: false,
      uniqueId,
      joinedAt: new Date().toISOString(),
      termsAcceptedAt: new Date().toISOString(),
      termsVersion: TERMS_VERSION,
    });
  } else if (!data?.uniqueId) {
    await setDoc(userRef, {
      uniqueId,
      joinedAt: data?.joinedAt || new Date().toISOString(),
    }, { merge: true });
  }

  const publicUserName = userName.slice(0, 64);
  const publicXp = typeof data?.habitXP_tasks === "number" && Number.isFinite(data.habitXP_tasks)
    ? Math.max(0, data.habitXP_tasks)
    : 0;
  await setDoc(profileRef, {
    userName: publicUserName,
    habitXP_tasks: publicXp,
    uniqueId,
  }, { merge: true });
}

type AuthMode = "login" | "register" | "reset";

export function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [termsCheckReady, setTermsCheckReady] = useState(false);
  const [needsTermsConsent, setNeedsTermsConsent] = useState(false);
  const [acceptedUpdatedTerms, setAcceptedUpdatedTerms] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let authGeneration = 0;
    let unsubscribe = () => {};
    authPersistenceReady
      .then(() => {
        if (!active) return;
        unsubscribe = onAuthStateChanged(firebaseAuth, async (nextUser) => {
          if (!active) return;
          const generation = ++authGeneration;
          setUser(nextUser);
          setReady(true);
          setProfileReady(false);
          setTermsCheckReady(false);
          setNeedsTermsConsent(false);
          setAcceptedUpdatedTerms(false);
          setError("");
          try { localStorage.setItem("loggedIn", nextUser ? "true" : "false"); } catch { /* session remains valid */ }
          if (!nextUser) {
            setTermsCheckReady(true);
            return;
          }
          try {
            const profile = await getDoc(doc(firestore, "users", nextUser.uid));
            if (active && generation === authGeneration && firebaseAuth.currentUser?.uid === nextUser.uid) {
              setProfileReady(profile.exists());
              setNeedsTermsConsent(profile.exists() && needsTermsAcceptance(profile.data().termsVersion, TERMS_VERSION));
              setTermsCheckReady(true);
              if (!profile.exists()) setError("Your account profile could not be found. Sign out and contact support so existing data can be checked safely.");
            }
          } catch {
            if (active && generation === authGeneration && firebaseAuth.currentUser?.uid === nextUser.uid) {
              setTermsCheckReady(true);
              setError("We could not verify your account profile. Your saved data has not been changed.");
            }
          }
        });
      })
      .catch(() => {
        if (!active) return;
        setError("Authentication could not initialize. Please refresh and try again.");
        setTermsCheckReady(true);
        setReady(true);
      });
    return () => { active = false; authGeneration += 1; unsubscribe(); };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) return setError("Enter a valid email address.");
    if (mode !== "reset" && !password) return setError("Enter your password.");
    if (mode === "register" && passwordStrengthScore(password) < 2) {
      return setError("Use at least 8 characters for your password.");
    }
    if (mode === "register" && !acceptedTerms) return setError("Please accept the Terms and Privacy Policy to create your account.");

    setBusy(true);
    if (mode !== "reset") setTermsCheckReady(false);
    try {
      await authPersistenceReady;
      if (mode === "reset") {
        await sendPasswordResetEmail(firebaseAuth, cleanEmail);
        setMessage("Password reset link sent. Check your inbox.");
      } else if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
        await ensureUserProfile(credential.user, true);
        setProfileReady(true);
        setError("");
        await sendEmailVerification(credential.user);
        setMessage("Account created. Please verify your email using the link we sent.");
      } else {
        const credential = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
        await ensureUserProfile(credential.user);
        setProfileReady(true);
        setError("");
        if (!credential.user.emailVerified) {
          setMessage("You are signed in. Please verify your email; sharing features may require verification.");
        }
      }
    } catch (cause) {
      const code = (cause as { code?: string })?.code;
      if (mode === "reset" && code === "auth/user-not-found") {
        setMessage("If an account exists for this email, a password reset link has been sent.");
        return;
      }
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "An account already exists with this email. Sign in instead.",
        "auth/invalid-credential": "Email or password is incorrect.",
        "auth/user-not-found": "Email or password is incorrect.",
        "auth/weak-password": "Choose a stronger password with at least 8 characters.",
        "auth/too-many-requests": "Too many attempts. Please wait and try again.",
        "auth/popup-closed-by-user": "Google sign-in was cancelled.",
        "permission-denied": "Your account could not be initialized because Firestore denied access. No local data was cleared.",
      };
      setError(code === "auth/invalid-credential" ? messages[code] : (cause instanceof Error && cause.message === "profile-missing" ? "Your account profile is missing. Contact support so your existing data can be checked safely." : messages[code || ""] || "Authentication failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError("");
    setMessage("");
    setBusy(true);
    setTermsCheckReady(false);
    try {
      await authPersistenceReady;
      const result = await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
      const existingProfile = await getDoc(doc(firestore, "users", result.user.uid));
      if (!existingProfile.exists() && !acceptedTerms) {
        await signOut(firebaseAuth);
        setError("Please accept the Terms and Privacy Policy before creating a Google account.");
        return;
      }
      await ensureUserProfile(result.user, !existingProfile.exists());
      setProfileReady(true);
      setError("");
    } catch (cause) {
      const code = (cause as { code?: string })?.code;
      setError(code === "auth/popup-closed-by-user" ? "Google sign-in was cancelled." : "Google sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    if (!user) return;
    setError("");
    setMessage("");
    try {
      await sendEmailVerification(user);
      setMessage("Verification email sent. Check your inbox.");
    } catch {
      setError("Could not send the verification email. Please try again later.");
    }
  }

  async function acceptUpdatedTerms() {
    if (!user || !acceptedUpdatedTerms || busy) return;
    setBusy(true);
    setError("");
    try {
      await setDoc(doc(firestore, "users", user.uid), {
        termsAcceptedAt: new Date().toISOString(),
        termsVersion: TERMS_VERSION,
      }, { merge: true });
      setNeedsTermsConsent(false);
      setMessage("Thank you. Your updated Terms and Privacy Policy acceptance has been saved.");
    } catch {
      setError("We could not save your acceptance. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut(firebaseAuth);
      // Keep reminders, habits, theme, and all other local data intact.
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <div className="grid min-h-dvh place-items-center p-6"><Card className="w-full max-w-sm p-6 text-center"><Sparkles className="mx-auto mb-3 text-[var(--accent)]" /><p className="text-sm muted">Connecting your secure account…</p></Card></div>;
  }

  if (user && (!profileReady || !termsCheckReady)) {
    return <main className="grid min-h-dvh place-items-center px-4 py-8"><Card className="w-full max-w-md p-6 text-center"><ShieldCheck className="mx-auto mb-3 text-[var(--accent)]" size={25} /><h1 className="text-lg font-bold">Checking your account</h1><p className="mt-2 text-sm muted">{error || "Verifying your existing account data…"}</p><Button className="mt-5 w-full" variant="glass" onClick={handleSignOut} disabled={busy}>Sign out</Button></Card></main>;
  }

  if (user && profileReady && needsTermsConsent) {
    return <main className="grid min-h-dvh place-items-center px-4 py-8"><Card className="w-full max-w-lg p-6 sm:p-8">
      <ShieldCheck className="mb-3 text-[var(--accent)]" size={26} />
      <h1 className="text-xl font-bold">Our policies have been updated</h1>
      <p className="mt-2 text-sm muted">Please review and accept the updated Terms of Service and Privacy Policy to continue using Easy Life Tools.</p>
      <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
        <a className="text-[var(--accent)] underline" href="/terms-of-service.html" target="_blank" rel="noopener noreferrer">Read Terms of Service</a>
        <a className="text-[var(--accent)] underline" href="/privacy-policy.html" target="_blank" rel="noopener noreferrer">Read Privacy Policy</a>
      </div>
      <label className="mt-5 flex items-start gap-2 text-sm leading-6"><input type="checkbox" checked={acceptedUpdatedTerms} onChange={(event) => setAcceptedUpdatedTerms(event.target.checked)} className="mt-1" /><span>I have read and agree to the updated Terms of Service and Privacy Policy.</span></label>
      {error && <p role="alert" className="mt-4 text-sm text-red-500">{error}</p>}
      <Button className="mt-5 w-full" onClick={acceptUpdatedTerms} disabled={busy || !acceptedUpdatedTerms}>{busy ? "Saving…" : "Accept and continue"}</Button>
      <Button className="mt-2 w-full" variant="glass" onClick={handleSignOut} disabled={busy}>Sign out</Button>
    </Card></main>;
  }

  if (user && profileReady) {
    return <><div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pt-3 text-xs"><span className="flex min-w-0 items-center gap-2 muted"><ShieldCheck size={15} className="shrink-0 text-emerald-500" /><span className="truncate">{user.email || user.displayName || "Signed in"}</span>{!user.emailVerified && user.providerData.some((item) => item.providerId === "password") && <button className="font-semibold text-[var(--accent)]" onClick={resendVerification}>Verify email</button>}</span><button className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-2 font-semibold" onClick={handleSignOut} disabled={busy}><LogOut size={14} /> Sign out</button></div>{message && <p role="status" className="mx-auto max-w-5xl px-4 pt-2 text-xs text-emerald-600">{message}</p>}{error && <p role="alert" className="mx-auto max-w-5xl px-4 pt-2 text-xs text-red-500">{error}</p>}{children}</>;
  }

  return <main className="grid min-h-dvh place-items-center px-4 py-8">
    <Card className="w-full max-w-md overflow-hidden p-6 sm:p-8">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg"><Sparkles size={25} /></span>
        <h1 className="text-2xl font-extrabold tracking-tight">EASY LIFE TOOLS</h1>
        <p className="mt-1 text-sm muted">{mode === "login" ? "Welcome back. Your day, made lighter." : mode === "register" ? "Create your secure account." : "Recover access to your account."}</p>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-muted)] p-1">
        <button className={`rounded-xl px-3 py-2 text-sm font-semibold ${mode === "login" ? "bg-[var(--surface)] shadow-sm" : "muted"}`} onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Sign in</button>
        <button className={`rounded-xl px-3 py-2 text-sm font-semibold ${mode === "register" ? "bg-[var(--surface)] shadow-sm" : "muted"}`} onClick={() => { setMode("register"); setError(""); setMessage(""); }}>Create account</button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-semibold">Email address<Input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
        {mode !== "reset" && <label className="block space-y-1.5 text-sm font-semibold">Password<Input type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required minLength={mode === "register" ? 8 : 1} /></label>}
        <label className="flex items-start gap-2 text-xs leading-5 muted"><input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-1" /><span>I agree to the <a className="underline" href="/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> and <a className="underline" href="/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>. Required when creating a new account with email or Google.</span></label>
        {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-500/10 p-3 text-sm text-red-600"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}
        {message && <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600"><CheckCircle2 size={17} className="mt-0.5 shrink-0" />{message}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : "Send reset link"}</Button>
      </form>
      <div className="mt-4 flex justify-between text-xs"><button className="font-semibold text-[var(--accent)]" onClick={() => { setMode(mode === "reset" ? "login" : "reset"); setError(""); setMessage(""); }}>{mode === "reset" ? "Back to sign in" : "Forgot password?"}</button>{mode === "login" && <span className="muted">Secure Firebase login</span>}</div>
      {mode !== "reset" && <><div className="my-5 flex items-center gap-3 text-xs muted"><span className="h-px flex-1 bg-[var(--line)]" />OR<span className="h-px flex-1 bg-[var(--line)]" /></div><Button type="button" variant="glass" className="w-full" onClick={handleGoogle} disabled={busy}><Mail size={16} /> Continue with Google</Button></>}
      <p className="mt-5 text-center text-[11px] leading-5 muted">Your existing Firebase account is reused. Your existing reminders and habits are not reset when you sign in or out.</p>
    </Card>
  </main>;
}
