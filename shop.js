import { connect, wireLogin, explain, OWNER } from "./fb.js";
const $ = id => document.getElementById(id);
const dlg = $("order"), form = $("orderForm"), note = $("orderNote");
let fb = null, user = null, plan = "", prices = {};

const ready = connect().then(async x => {
  fb = x;
  if (!fb) return;
  wireLogin(fb, t => { note.textContent = t; });
  fb.auth.onAuthStateChanged(fb.session, u => { user = u; paint(); });
  const snap = await fb.db.getDoc(fb.db.doc(fb.store, "settings", "prices"));
  prices = snap.exists() ? snap.data() : {};
  document.querySelectorAll("[data-price]").forEach(el => { el.textContent = prices[el.dataset.price] || "Price on request"; });
}).catch(e => console.error(e));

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
