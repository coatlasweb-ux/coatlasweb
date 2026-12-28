// Private chat between one customer and the owner. Files are stored in Firestore in pieces.
const PIECE = 900000, LIMIT = 10 * 1024 * 1024;
const SHOW = ["image/jpeg", "image/png", "image/gif", "image/webp", "video/mp4", "video/webm", "video/quicktime"];
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

export function mountChat(fb, box, uid, me, email) {
  const d = fb.db, chat = d.doc(fb.store, "chats", uid), msgs = d.collection(fb.store, "chats", uid, "messages");
  const log = el("div", { className: "log" }), note = el("p", { className: "note" });
  const form = el("form", { className: "send" });
  const text = el("input", { placeholder: "Type a message", maxLength: 2000 });
  const file = el("input", { type: "file" });
  const send = el("button", { textContent: "Send", className: "btn" });
  form.append(text, file, send);
  box.replaceChildren(log, form, note);
  const urls = [];

  async function load(id, m) {
    const parts = [];
    for (let i = 0; i < m.pieces; i++) {
      const s = await d.getDoc(d.doc(fb.store, "chats", uid, "messages", id, "pieces", String(i)));
      parts.push(s.data().data.toUint8Array());
    }
    // Only known picture and video types keep their type, so no file can run as a page.
    const url = URL.createObjectURL(new Blob(parts, { type: SHOW.includes(m.type) ? m.type : "application/octet-stream" }));
    urls.push(url);
    return url;
  }

  const cache = new Map();
  function bubble(id, m) {
    const b = el("div", { className: "bubble" + (m.from === me ? " mine" : "") });
    if (m.text) b.append(el("div", { textContent: m.text }));
    if (m.pieces) {
      const open = el("button", { type: "button", className: "file", textContent: "Open " + m.name });
      open.onclick = async () => {
        open.disabled = true;
        try {
          const url = await load(id, m);
          if (m.type.startsWith("image/") && SHOW.includes(m.type)) open.replaceWith(el("img", { src: url, alt: m.name }));
          else if (SHOW.includes(m.type)) open.replaceWith(el("video", { src: url, controls: true, playsInline: true }));
          else open.replaceWith(el("a", { href: url, download: m.name, textContent: "Save " + m.name }));
        } catch { open.disabled = false; note.textContent = "Could not open the file."; }
      };
      b.append(open);
    }
    return b;
  }

  const stop = d.onSnapshot(d.query(msgs, d.orderBy("created")), snap => {
    const items = [];
    snap.forEach(s => {
      if (!cache.has(s.id)) cache.set(s.id, bubble(s.id, s.data()));
      items.push(cache.get(s.id));
    });
    log.replaceChildren(...items);
    if (!items.length) log.textContent = "No messages yet.";
    log.scrollTop = log.scrollHeight;
  }, () => { note.textContent = "Chat is not available right now."; });

  form.onsubmit = async e => {
    e.preventDefault();
    const f = file.files[0], words = text.value.trim();
    if (!f && !words) return;
    if (f && f.size > LIMIT) { note.textContent = "Files can be up to 10 MB. For bigger ones, send a Google Drive link."; return; }
    send.disabled = true;
    try {
      const ref = d.doc(msgs), pieces = f ? Math.ceil(f.size / PIECE) : 0;
      for (let i = 0; i < pieces; i++) {
        note.textContent = `Uploading ${i + 1} of ${pieces}…`;
        const bytes = new Uint8Array(await f.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer());
        await d.setDoc(d.doc(fb.store, "chats", uid, "messages", ref.id, "pieces", String(i)), { data: d.Bytes.fromUint8Array(bytes) });
      }
      const info = { updated: d.serverTimestamp(), last: (words || f.name).slice(0, 100) };
      if (email) info.email = email;
      await d.setDoc(chat, info, { merge: true });
      await d.setDoc(ref, { from: me, text: words, name: f ? f.name.slice(0, 120) : "", type: f ? f.type.slice(0, 100) : "", pieces, created: d.serverTimestamp() });
      form.reset(); note.textContent = "";
    } catch { note.textContent = "Could not send. Please try again."; }
    send.disabled = false;
  };

  return () => { stop(); urls.forEach(URL.revokeObjectURL); box.replaceChildren(); };
}

export async function deleteChat(fb, uid) {
  const d = fb.db, all = await d.getDocs(d.collection(fb.store, "chats", uid, "messages"));
  for (const s of all.docs) {
    for (let i = 0; i < s.data().pieces; i++) await d.deleteDoc(d.doc(fb.store, "chats", uid, "messages", s.id, "pieces", String(i)));
    await d.deleteDoc(s.ref);
  }
  await d.deleteDoc(d.doc(fb.store, "chats", uid));
}
