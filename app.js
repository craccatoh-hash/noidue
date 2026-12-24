// METTI QUI I TUOI DUE VALORI
const URL_SB = "https://zuhbosluqpgudxjipwon.supabase.co";
const KEY = "sb_publishable_VuKgHgMT-6_k4J8ZUlvCeA_q1EYRl7P";

const db = supabase.createClient(URL_SB, KEY);
const $ = id => document.getElementById(id);
const cv = $("foglio"), ctx = cv.getContext("2d");
let strokes = [], current = null, color = "#1d2a4d", sending = false;
let pending = []; // tratti non ancora inviati
try { pending = JSON.parse(localStorage.getItem("bozza")) || []; } catch {}
const keep = () => { try { localStorage.setItem("bozza", JSON.stringify(pending)); } catch {} };

for (const c of ["#1d2a4d","#c8102e","#f5a524","#ffe23a","#30a46c","#3b82f6","#8e4ec6","#e93d82"]) {
  const b = document.createElement("button");
  b.className = "c" + (c === color ? " on" : "");
  b.style.setProperty("--c", c);
  b.setAttribute("aria-label", "Colore " + c);
  b.onclick = () => { color = c; document.querySelector(".c.on")?.classList.remove("on"); b.classList.add("on"); };
  $("colori").append(b);
}

let tool = "penna";
document.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
  tool = b.dataset.t;
  $("testo").hidden = tool !== "testo";
  document.querySelector("[data-t].on").classList.remove("on"); b.classList.add("on");
});
$("libero").oninput = e => { color = e.target.value; document.querySelector(".c.on")?.classList.remove("on"); };

// base = tutto ciò che è già finito, così il secchiello non viene ricalcolato mentre disegni
const base = document.createElement("canvas"); base.width = base.height = 1000;
const bg = base.getContext("2d", { willReadFrequently: true });

function fill(g, [x, y], hex) {
  const img = g.getImageData(0, 0, 1000, 1000), d = img.data;
  const start = (y * 1000 + x) * 4, from = [d[start], d[start+1], d[start+2]];
  const to = [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16));
  const seen = new Uint8Array(1000000), stack = [y * 1000 + x];
  while (stack.length) {
    const n = stack.pop();
    if (seen[n]) continue;
    seen[n] = 1;
    const i = n * 4;
    if (Math.abs(d[i]-from[0]) + Math.abs(d[i+1]-from[1]) + Math.abs(d[i+2]-from[2]) > 120) continue;
    d[i] = to[0]; d[i+1] = to[1]; d[i+2] = to[2];
    if (n % 1000) stack.push(n - 1);
    if (n % 1000 < 999) stack.push(n + 1);
    if (n >= 1000) stack.push(n - 1000);
    if (n < 999000) stack.push(n + 1000);
  }
  g.putImageData(img, 0, 0);
}
function draw(g, s) {
  if (s.t === "riempi") return fill(g, s.p[0], s.c);
  if (s.t === "adesivo") {
    g.font = s.w * 6 + 40 + "px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000";
    return g.fillText(s.e, ...s.p[0]);
  }
  if (s.t === "testo") {
    g.font = `800 ${s.w * 3 + 30}px Nunito, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = s.c;
    return g.fillText(s.e, ...s.p[0]);
  }
  g.save();
  g.strokeStyle = s.c; g.lineWidth = s.w; g.lineCap = g.lineJoin = "round";
  if (s.t === "evidenziatore") { g.globalAlpha = 0.35; g.lineWidth = s.w * 3; }
  g.beginPath(); g.moveTo(...s.p[0]);
  for (const p of s.p) g.lineTo(...p);
  g.stroke(); g.restore();
}
function paint() { ctx.drawImage(base, 0, 0); if (current) draw(ctx, current); }
function redraw() {
  bg.fillStyle = "#fff"; bg.fillRect(0, 0, 1000, 1000);
  [...strokes, ...pending].forEach(s => draw(bg, s));
  paint();
}
async function load() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("strokes").select("data").order("id").range(from, from + 999);
    if (error) return avviso("Non riesco a caricare il foglio: " + error.message);
    all.push(...data.map(r => r.data));
    if (data.length < 1000) break;
  }
  strokes = all; redraw();
}
// salva l'immagine che legge il widget
async function snapshot() {
  const b = await new Promise(r => cv.toBlob(r, "image/png"));
  const { error } = await db.storage.from("foglio").upload("disegno.png", b, { upsert: true, contentType: "image/png", cacheControl: "0" });
  if (error) avviso("Immagine per il widget non salvata: " + error.message);
}

const pos = e => { const r = cv.getBoundingClientRect(); const f = v => Math.max(0, Math.min(999, Math.round(v))); return [f((e.clientX - r.left) * 1000 / r.width), f((e.clientY - r.top) * 1000 / r.height)]; };
const add = s => { pending.push(s); keep(); redraw(); };
cv.onpointerdown = e => {
  if (current || sending) return;
  const w = +$("size").value, p = [pos(e)];
  if (tool === "testo") {
    const e = $("testo").value.trim();
    if (!e) return $("testo").focus();
    add({ t: tool, e, c: color, w, p }); $("testo").value = ""; return;
  }
  if (tool === "riempi") return add({ t: tool, c: color, p });
  if (["❤️", "⭐", "🎄"].includes(tool)) return add({ t: "adesivo", e: tool, w, p });
  cv.setPointerCapture(e.pointerId);
  current = { id: e.pointerId, t: tool, c: tool === "gomma" ? "#ffffff" : color, w: tool === "gomma" ? w * 2 : w, p };
  paint();
};
cv.onpointermove = e => { if (current?.id === e.pointerId) { current.p.push(pos(e)); paint(); } };
cv.onpointerup = cv.onpointercancel = e => {
  if (current?.id !== e.pointerId) return;
  const { id, ...s } = current; current = null; add(s);
};
$("undo").onclick = () => { if (sending) return; pending.pop(); keep(); redraw(); };
$("send").onclick = async () => {
  if (sending || current || !pending.length) return;
  sending = true; $("send").textContent = "Invio...";
  const { error } = await db.from("strokes").insert(pending.map(s => ({ data: s })));
  if (error) avviso("Non inviato: " + error.message);
  else { pending = []; keep(); await load(); await snapshot(); }
  sending = false; $("send").textContent = "Invia 🎁";
};
$("clear").onclick = async () => {
  if (sending || !await chiedi("Cancellare il foglio per tutti e due?")) return;
  const { error } = await db.from("strokes").delete().gt("id", 0);
  if (error) return avviso(error.message);
  pending = []; keep(); await load(); await snapshot();
};

$("foto").onclick = () => $("file").click();
$("file").onchange = async () => {
  $("foto").textContent = "Carico...";
  try {
    for (const f of $("file").files) {
      const img = await createImageBitmap(f);
      const k = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.8));
      const { error } = await db.storage.from("foglio").upload("foto/" + crypto.randomUUID() + ".jpg", b, { contentType: "image/jpeg" });
      if (error) throw error;
    }
    avviso("Foto caricate"); if (!$("galleria").hidden) await gallery();
  } catch (e) { avviso("Foto non caricata: " + e.message); }
  $("foto").textContent = "Aggiungi foto"; $("file").value = "";
};

async function gallery() {
  const box = $("galleria"), bucket = db.storage.from("foglio");
  const { data, error } = await bucket.list("foto", { limit: 100 });
  if (error) return avviso(error.message);
  const names = data.filter(f => f.name.endsWith(".jpg")).map(f => "foto/" + f.name);
  const info = document.createElement("p");
  info.textContent = names.length ? "Tocca una foto per eliminarla" : "Non ci sono foto";
  box.replaceChildren(info);
  if (!names.length) return;
  const { data: links, error: err } = await bucket.createSignedUrls(names, 600);
  if (err) return avviso(err.message);
  links.forEach((l, i) => {
    const img = document.createElement("img");
    img.src = l.signedUrl; img.alt = "Foto " + (i + 1);
    img.onclick = async () => {
      if (!await chiedi("Eliminare questa foto per tutti e due?")) return;
      const { error } = await bucket.remove([names[i]]);
      if (error) return avviso(error.message);
      gallery();
    };
    box.append(img);
  });
}
$("mostra").onclick = () => { $("galleria").hidden = !$("galleria").hidden; if (!$("galleria").hidden) gallery(); };

for (let i = 0; i < 25; i++) {
  const n = document.createElement("span");
  n.className = "neve"; n.textContent = "❄"; n.setAttribute("aria-hidden", "true");
  n.style.cssText = `left:${Math.random()*98}vw;font-size:${8+Math.random()*14}px;animation-duration:${8+Math.random()*10}s;animation-delay:-${Math.random()*15}s`;
  document.body.append(n);
}

let started = false;
async function start() {
  if (started) return; started = true;
  $("login").hidden = true; cv.hidden = $("tools").hidden = false;
  await load();
  db.channel("foglio").on("postgres_changes", { event: "*", schema: "public", table: "strokes" }, load).subscribe();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
}
$("go").onclick = async () => {
  const { error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("pass").value });
  if (error) $("msg").textContent = "Accesso non riuscito. Controlla email e password."; else start();
};
db.auth.getSession().then(({ data }) => { if (data.session) start(); });

// messaggi dentro il sito
function avviso(testo) {
  document.querySelector(".avviso")?.remove();
  const d = document.createElement("div");
  d.className = "avviso"; d.setAttribute("role", "status"); d.textContent = "🎅 " + testo;
  document.body.append(d);
  setTimeout(() => d.remove(), 3500);
}
function chiedi(testo) {
  return new Promise(ok => {
    const d = document.createElement("dialog");
    d.className = "domanda";
    const p = document.createElement("p"); p.textContent = testo;
    const riga = document.createElement("div"); riga.className = "riga";
    for (const [nome, v] of [["Annulla", false], ["Sì", true]]) {
      const b = document.createElement("button");
      b.textContent = nome; b.onclick = () => { d.close(); d.remove(); ok(v); };
      riga.append(b);
    }
    d.oncancel = () => { d.remove(); ok(false); };
    d.append(p, riga); document.body.append(d); d.showModal();
  });
}
