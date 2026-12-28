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
  return { auth, db, session, store: db.getFirestore(a), login, logout: () => auth.signOut(session) };
}
