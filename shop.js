import { connect, wireLogin, explain, OWNER } from "./fb.js";
import { mountChat } from "./chat.js";
const $ = id => document.getElementById(id);
const dlg = $("order"), form = $("orderForm"), note = $("orderNote");
let fb = null, user = null, plan = "", prices = {};

const ready = connect().then(async x => {
  fb = x;
  if (!fb) return;
  wireLogin(fb, t => { note.textContent = t; });
  fb.auth.onAuthStateChanged(fb.session, u => {
    user = u; endChat(); paint(); mine();
    if (wantChat && u) openChat();
  });
  reviews(); visit(); addEventListener("consent", visit);
  const snap = await fb.db.getDoc(fb.db.doc(fb.store, "settings", "prices"));
  prices = snap.exists() ? snap.data() : {};
  document.querySelectorAll("[data-price]").forEach(el => { el.textContent = prices[el.dataset.price] || "Price on request"; });
}).catch(e => console.error(e));

const names = { starter: "One-page website", business: "Business website", custom: "Full custom site" };
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
let wantChat = false, closeChat = null;

// One count per browser per day, only if the visitor accepted.
async function visit() {
  try {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    if (localStorage.getItem("consent") !== "all" || localStorage.getItem("counted") === today) return;
    localStorage.setItem("counted", today);
    await fb.db.setDoc(fb.db.doc(fb.store, "visits", today), { total: fb.db.increment(1) }, { merge: true });
  } catch (e) { console.error(e); }
}

async function reviews() {
  const d = fb.db;
  const snap = await d.getDocs(d.query(d.collection(fb.store, "reviews"), d.orderBy("created", "desc"), d.limit(30)));
  const cards = [];
  snap.forEach(x => {
    const r = x.data(), card = el("div", { className: "card" });
    card.append(el("h3", { textContent: "★".repeat(r.rating) + "☆".repeat(5 - r.rating) }), el("p", { textContent: r.text }), el("p", { textContent: `${r.name} · ${names[r.plan]}` }));
    cards.push(card);
  });
  if (cards.length) $("reviewList").replaceChildren(...cards);
}

// The signed-in customer's orders, with a review form once payment is confirmed.
async function mine() {
  const box = $("myOrders");
  box.replaceChildren();
  if (!user) return;
  const d = fb.db, snap = await d.getDocs(d.query(d.collection(fb.store, "orders"), d.where("uid", "==", user.uid)));
  for (const o of snap.docs) {
    const data = o.data(), row = el("div", { className: "myorder", textContent: `${names[data.plan]}: ${data.status}` });
    box.append(row);
    if (!["paid", "building", "done"].includes(data.status)) continue;
    const ref = d.doc(fb.store, "reviews", o.id);
    if ((await d.getDoc(ref)).exists()) continue;
    const f = el("form");
    f.innerHTML = '<label>Your rating<select name="rating"><option value="5">★★★★★</option><option value="4">★★★★</option><option value="3">★★★</option><option value="2">★★</option><option value="1">★</option></select></label><label>Name to show<input name="name" required maxlength="40"></label><label>Your review (public)<textarea name="text" required maxlength="500" rows="2"></textarea></label><button class="btn">Post review</button>';
    f.onsubmit = async e => {
      e.preventDefault();
      try {
        await d.setDoc(ref, { uid: user.uid, plan: data.plan, rating: Number(f.elements.rating.value), name: f.elements.namedItem("name").value.trim(), text: f.elements.namedItem("text").value.trim(), created: d.serverTimestamp() });
        f.replaceWith(el("p", { textContent: "Thank you for your review." }));
        reviews();
      } catch { note.textContent = "Could not post your review."; }
    };
    box.append(f);
  }
}

function endChat() {
  if (closeChat) closeChat();
  closeChat = null;
}
function openChat() {
  wantChat = false;
  if (dlg.open) dlg.close();
  if (!closeChat) closeChat = mountChat(fb, $("chatBox"), user.uid, user.uid, user.email);
  if (!$("chat").open) $("chat").showModal();
}
async function askChat() {
  await ready;
  if (fb && user) return openChat();
  wantChat = true;
  open("", "Sign in to chat");
}
$("chatButton").addEventListener("click", askChat);
$("chatClose").addEventListener("click", () => $("chat").close());
dlg.addEventListener("close", () => { wantChat = false; });

function paint() {
  $("signedOut").hidden = !!user;
  form.hidden = !user || !plan;
  $("account").hidden = !user;
  $("resend").hidden = !user || user.emailVerified;
  $("navLogin").textContent = user ? "Account" : "Sign in";
  $("who").textContent = user ? "Signed in as " + user.email : "";
  $("ownerLink").hidden = !(user && user.email === OWNER);
  const price = prices[plan];
  $("orderPrice").textContent = plan ? price || "Price on request" : "";
  $("payFields").hidden = !price;
  form.elements.reference.required = !!price;
  $("send").textContent = price ? "Place order" : "Request a quote";
}

async function open(key, title) {
  plan = key;
  $("orderTitle").textContent = title;
  note.textContent = "";
  if (!dlg.open) dlg.showModal();
  await ready;
  if (!fb) {
    $("signedOut").hidden = true; form.hidden = true;
    note.textContent = "Online sign-in is not available right now. Please message us on Facebook.";
  } else paint();
}
document.querySelectorAll("[data-buy]").forEach(b => b.addEventListener("click", () => open(b.dataset.buy, b.dataset.name)));
$("navLogin").addEventListener("click", () => open("", "Your account"));
$("resend").addEventListener("click", () => fb.verify(user).then(
  () => { note.textContent = "Verification email sent. Check your inbox and spam."; },
  e => { note.textContent = explain(e); }));
$("close").addEventListener("click", () => dlg.close());
$("logout").addEventListener("click", () => fb.logout());
form.addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(form), price = prices[plan] || "";
  const ref = price ? f.get("reference").trim() : "";
  $("send").disabled = true;
  try {
    await fb.db.addDoc(fb.db.collection(fb.store, "orders"), {
      uid: user.uid, email: user.email, plan, price,
      business: f.get("business").trim(), phone: f.get("phone").trim(), details: f.get("details").trim(),
      method: price ? f.get("method") : "", reference: ref,
      status: "new", created: fb.db.serverTimestamp()
    });
    form.reset(); form.hidden = true;
    note.textContent = "Sent. We will contact you shortly.";
  } catch (err) {
    note.textContent = "Could not send your order. Please try again or message us on Facebook.";
  }
  $("send").disabled = false;
});
