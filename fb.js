// Shared Firebase setup for the shop and the owner dashboard.
export const OWNER = "jadedivinagracia33@gmail.com";
export async function connect() {
  const config = window.FIREBASE_CONFIG;
  if (!config) return null;
  const base = "https://www.gstatic.com/firebasejs/10.12.2/firebase-";
  const [app, auth, db] = await Promise.all(["app", "auth", "firestore"].map(n => import(base + n + ".js")));
  const a = app.initializeApp(config);
  const session = auth.getAuth(a);
  const login = () => {
    const p = new auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: "select_account" });
    return auth.signInWithPopup(session, p);
  };
  const emailLogin = (e, p) => auth.signInWithEmailAndPassword(session, e, p);
  const register = async (e, p) => {
    const c = await auth.createUserWithEmailAndPassword(session, e, p);
    await auth.sendEmailVerification(c.user);
  };
  const reset = e => auth.sendPasswordResetEmail(session, e);
  const verify = u => auth.sendEmailVerification(u);
  return { emailLogin, register, reset, verify, auth, db, session, store: db.getFirestore(a), login, logout: () => auth.signOut(session) };
}

const errors = {
  "auth/invalid-credential": "Wrong email or password.",
  "auth/email-already-in-use": "That email already has an account. Sign in, or use Google.",
  "auth/weak-password": "Use at least 6 characters for the password.",
  "auth/invalid-email": "Check the email address.",
  "auth/missing-password": "Enter your password.",
  "auth/operation-not-allowed": "This sign-in method is not turned on yet.",
  "auth/unauthorized-domain": "This website is not yet allowed in Firebase.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes."
};

export function explain(e) {
  if (/FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent)) return "Open this page in Chrome or Safari, then try again.";
  return errors[e.code] || "That did not work (" + (e.code || e.message) + "). Please send us a screenshot.";
}

// Wires the #authForm and Google button that both pages share.
export function wireLogin(fb, say) {
  const form = document.getElementById("authForm");
  const run = async (task, done) => {
    say("");
    try { await task(); if (done) say(done); }
    catch (e) { console.error(e); say(explain(e)); }
  };
  const email = () => form.elements.email.value.trim();
  const password = () => form.elements.password.value;
  document.getElementById("login").onclick = () => run(fb.login);
  form.onsubmit = e => { e.preventDefault(); run(() => fb.emailLogin(email(), password())); };
  document.getElementById("register").onclick = () => {
    if (form.reportValidity()) run(() => fb.register(email(), password()), "Account created. Check your email to verify it.");
  };
  document.getElementById("reset").onclick = () => {
    if (form.elements.email.reportValidity() && email()) run(() => fb.reset(email()), "If that email has an account, a reset link is on its way.");
  };
}
