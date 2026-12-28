import { connect, wireLogin, OWNER } from "./fb.js";
const $ = id => document.getElementById(id);
const msg = $("msg"), form = $("prices");
const names = { starter: "One-page website", business: "Business website", custom: "Full custom site" };
let stop = null;

const fb = await connect();
if (!fb) msg.textContent = "Firebase is not set up yet.";
else {
  wireLogin(fb, t => { msg.textContent = t; });
  $("logout").onclick = () => fb.logout();
  form.onsubmit = async e => {
    e.preventDefault();
    const data = {};
    for (const [k, v] of new FormData(form)) data[k] = v.trim();
    try { await fb.db.setDoc(fb.db.doc(fb.store, "settings", "prices"), data); $("saved").textContent = "Saved"; }
    catch { $("saved").textContent = "Could not save"; }
  };
  fb.auth.onAuthStateChanged(fb.session, async user => {
    // Refresh so a just-clicked verification link counts.
    if (user && !user.emailVerified) { await user.reload(); await user.getIdToken(true); }
    const mine = !!user && user.email === OWNER;
    const owner = mine && user.emailVerified;
    $("resend").hidden = !(mine && !owner);
    $("resend").onclick = () => fb.verify(user).then(() => { msg.textContent = "Sent. Open the link, then reload this page."; }, () => { msg.textContent = "Could not send. Try again later."; });
    $("signedOut").hidden = !!user; $("logout").hidden = !user; $("panel").hidden = !owner;
    msg.textContent = !user ? "Sign in with the owner account." : owner ? "Signed in as " + user.email : mine ? "Verify your email first, or sign out and use Google." : "This account is not the owner.";
    if (stop) { stop(); stop = null; }
    $("orders").replaceChildren();
    if (!owner) return;
    const snap = await fb.db.getDoc(fb.db.doc(fb.store, "settings", "prices"));
    for (const [k, v] of Object.entries(snap.data() || {})) if (form.elements[k]) form.elements[k].value = v;
    const q = fb.db.query(fb.db.collection(fb.store, "orders"), fb.db.orderBy("created", "desc"));
    stop = fb.db.onSnapshot(q, list, () => { msg.textContent = "Could not load orders. Check the Firestore rules."; });
  });
}

// textContent only: order fields are typed by strangers.
function list(snap) {
  const box = $("orders");
  box.replaceChildren();
  if (snap.empty) box.textContent = "No orders yet.";
  snap.forEach(d => {
    const o = d.data(), card = document.createElement("div"), text = document.createElement("div"), sel = document.createElement("select");
    card.className = "card";
    text.textContent = [
      `${names[o.plan] || o.plan}: ${o.price || "quote request"}`,
      `Business: ${o.business}`, `Email: ${o.email}`, `Phone: ${o.phone}`, `Details: ${o.details}`,
      o.method ? `Paid via ${o.method}, ref ${o.reference} (check your account)` : "",
      o.created ? o.created.toDate().toLocaleString("en-PH") : ""
    ].filter(Boolean).join("\n");
    for (const s of ["new", "paid", "building", "done", "cancelled"]) sel.add(new Option(s, s, false, s === o.status));
    sel.onchange = () => fb.db.updateDoc(d.ref, { status: sel.value }).catch(() => { msg.textContent = "Could not update."; });
    card.append(text, sel);
    box.append(card);
  });
}
