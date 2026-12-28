import { connect, wireLogin, explain, OWNER } from "./fb.js";
import { mountChat, deleteChat } from "./chat.js";
const $ = id => document.getElementById(id);
const msg = $("msg"), form = $("prices");
const names = { starter: "One-page website", business: "Business website", custom: "Full custom site" };
let stops = [], closeChat = null, openUid = "";
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const day = back => new Date(Date.now() - back * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach(x => { x.classList.toggle("on", x === b); $(x.dataset.tab).hidden = x !== b; });
});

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
    $("resend").onclick = () => fb.verify(user).then(() => { msg.textContent = "Sent. Open the link, then reload this page."; }, e => { msg.textContent = explain(e); });
    $("signedOut").hidden = !!user; $("logout").hidden = !user; $("panel").hidden = !owner;
    msg.textContent = !user ? "Sign in with the owner account." : owner ? "Signed in as " + user.email : mine ? "Verify your email first, or sign out and use Google." : "This account is not the owner.";
    stops.forEach(s => s()); stops = []; leaveChat();
    for (const id of ["orders", "chatList", "reviews", "tally"]) $(id).replaceChildren();
    if (!owner) return;
    const snap = await fb.db.getDoc(fb.db.doc(fb.store, "settings", "prices"));
    for (const [k, v] of Object.entries(snap.data() || {})) if (form.elements[k]) form.elements[k].value = v;
    watch();
  });
}

function watch() {
  const d = fb.db, col = n => d.collection(fb.store, n), fail = () => { msg.textContent = "Could not load. Publish the newest Firestore rules."; };
  const newest = (n, f) => d.query(col(n), d.orderBy(f, "desc"));
  stops.push(d.onSnapshot(newest("orders", "created"), list, fail));
  stops.push(d.onSnapshot(col("visits"), snap => {
    const by = {};
    snap.forEach(x => { by[x.id] = x.data().total; });
    $("today").textContent = by[day(0)] || 0;
    $("all").textContent = Object.values(by).reduce((a, b) => a + b, 0);
    const week = [6, 5, 4, 3, 2, 1, 0].map(day), top = Math.max(1, ...week.map(k => by[k] || 0));
    $("bars").replaceChildren(...week.map(k => {
      const c = el("div"), bar = el("i");
      bar.style.height = (by[k] || 0) / top * 90 + "px";
      c.append(el("span", { textContent: by[k] || 0 }), bar, el("span", { textContent: k.slice(5) }));
      return c;
    }));
  }, fail));
  const sales = d.doc(fb.store, "stats", "sales");
  stops.push(d.onSnapshot(sales, snap => {
    const n = snap.data() || {};
    $("sold").textContent = Object.keys(names).reduce((a, k) => a + (n[k] || 0), 0);
    $("tally").replaceChildren(...Object.keys(names).map(k => {
      const row = el("div", { className: "card tally" });
      const bump = by => d.setDoc(sales, { [k]: d.increment(by) }, { merge: true }).catch(fail);
      const minus = el("button", { type: "button", className: "quiet", textContent: "−", disabled: !n[k], ariaLabel: "Remove one " + names[k], onclick: () => bump(-1) });
      const plus = el("button", { type: "button", textContent: "+", ariaLabel: "Add one " + names[k], onclick: () => bump(1) });
      row.append(el("span", { textContent: names[k] }), minus, el("b", { textContent: n[k] || 0 }), plus);
      return row;
    }));
  }, fail));
  stops.push(d.onSnapshot(newest("chats", "updated"), snap => {
    const rows = [];
    snap.forEach(x => {
      const c = x.data();
      rows.push(el("button", { type: "button", className: "chatrow", textContent: `${c.email || x.id}: ${c.last || ""}`, onclick: () => showChat(x.id, c.email) }));
    });
    $("chatList").replaceChildren(...rows);
    if (!rows.length) $("chatList").textContent = "No chats yet.";
  }, fail));
  stops.push(d.onSnapshot(newest("reviews", "created"), snap => {
    const cards = [];
    snap.forEach(x => {
      const r = x.data(), card = el("div", { className: "card", textContent: `${"★".repeat(r.rating)} ${names[r.plan]}\n${r.name}: ${r.text}\n` });
      card.append(el("button", { type: "button", className: "quiet", textContent: "Delete review", onclick: () => confirm("Delete this review?") && d.deleteDoc(x.ref).catch(fail) }));
      cards.push(card);
    });
    $("reviews").replaceChildren(...cards);
    if (!cards.length) $("reviews").textContent = "No reviews yet.";
  }, fail));
}

function leaveChat() {
  if (closeChat) closeChat();
  closeChat = null; openUid = "";
  $("thread").hidden = true; $("chatList").hidden = false;
}
function showChat(uid, email) {
  leaveChat();
  openUid = uid;
  $("chatList").hidden = true; $("thread").hidden = false;
  $("withWho").textContent = email || uid;
  closeChat = mountChat(fb, $("chatBox"), uid, fb.session.currentUser.uid);
}
$("back").onclick = leaveChat;
$("wipe").onclick = async () => {
  const uid = openUid;
  if (!confirm("Delete this whole conversation and its files? This cannot be undone.")) return;
  try { await deleteChat(fb, uid); leaveChat(); } catch { msg.textContent = "Could not delete everything. Try again."; }
};

// textContent only: order fields are typed by strangers.
function list(snap) {
  const box = $("orders");
  box.replaceChildren();
  $("count").textContent = snap.size;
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
