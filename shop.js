import { connect, OWNER } from "./fb.js";
const $ = id => document.getElementById(id);
const dlg = $("order"), form = $("orderForm"), note = $("orderNote");
let fb = null, user = null, plan = "", prices = {};

const ready = connect().then(async x => {
  fb = x;
  if (!fb) return;
  fb.auth.onAuthStateChanged(fb.session, u => { user = u; paint(); });
  const snap = await fb.db.getDoc(fb.db.doc(fb.store, "settings", "prices"));
  prices = snap.exists() ? snap.data() : {};
  document.querySelectorAll("[data-price]").forEach(el => { el.textContent = prices[el.dataset.price] || "Price on request"; });
}).catch(e => console.error(e));

function paint() {
  $("signedOut").hidden = !!user;
  form.hidden = !user;
  $("who").textContent = user ? "Signed in as " + user.email : "";
  $("ownerLink").hidden = !(user && user.email === OWNER);
  const price = prices[plan];
  $("orderPrice").textContent = price || "Price on request";
  $("payFields").hidden = !price;
  form.elements.reference.required = !!price;
  $("send").textContent = price ? "Place order" : "Request a quote";
}

document.querySelectorAll("[data-buy]").forEach(b => b.addEventListener("click", async () => {
  plan = b.dataset.buy;
  $("orderTitle").textContent = b.dataset.name;
  note.textContent = "";
  await ready;
  if (!fb) {
    $("signedOut").hidden = true; form.hidden = true;
    $("orderPrice").textContent = "";
    note.textContent = "Online ordering is opening soon. For now, message us on Facebook.";
  } else paint();
  dlg.showModal();
}));
$("close").addEventListener("click", () => dlg.close());
$("login").addEventListener("click", async () => {
  note.textContent = "";
  try { await fb.login(); }
  catch (e) { note.textContent = "Sign-in did not finish. If you opened this inside Facebook or Messenger, open it in Chrome or Safari."; }
});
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
