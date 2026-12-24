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

for (const c of ["#1d2a4d","#c8102e","#f5a524","#30a46c","#3b82f6","#e93d82","#ffffff"]) {
  const b = document.createElement("button");
  b.className = "c" + (c === color ? " on" : "");
  b.style.setProperty("--c", c);
  b.setAttribute("aria-label", c === "#ffffff" ? "Gomma" : "Colore " + c);
  b.onclick = () => { color = c; document.querySelector(".c.on").classList.remove("on"); b.classList.add("on"); };
  $("colori").append(b);
}

function line(s) {
  ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(...s.p[0]);
  for (const p of s.p) ctx.lineTo(...p);
  ctx.stroke();
}
function redraw() {
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1000, 1000);
  strokes.forEach(line);
  pending.forEach(line);
  if (current) line(current);
}
async function load() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("strokes").select("data").order("id").range(from, from + 999);
    if (error) return alert("Non riesco a caricare il foglio: " + error.message);
    all.push(...data.map(r => r.data));
    if (data.length < 1000) break;
  }
  strokes = all; redraw();
}
// salva l'immagine che legge il widget
async function snapshot() {
  const b = await new Promise(r => cv.toBlob(r, "image/png"));
  const { error } = await db.storage.from("foglio").upload("disegno.png", b, { upsert: true, contentType: "image/png", cacheControl: "0" });
  if (error) alert("Immagine per il widget non salvata: " + error.message);
}

const pos = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 1000 / r.width), Math.round((e.clientY - r.top) * 1000 / r.height)]; };
cv.onpointerdown = e => { if (current || sending) return; cv.setPointerCapture(e.pointerId); current = { id: e.pointerId, c: color, w: +$("size").value, p: [pos(e)] }; redraw(); };
cv.onpointermove = e => { if (current?.id === e.pointerId) { current.p.push(pos(e)); redraw(); } };
cv.onpointerup = cv.onpointercancel = e => {
  if (current?.id !== e.pointerId) return;
  const { id, ...s } = current; current = null;
  pending.push(s); keep(); redraw();
};
$("send").onclick = async () => {
  if (sending || current || !pending.length) return;
  sending = true; $("send").textContent = "Invio...";
  const { error } = await db.from("strokes").insert(pending.map(s => ({ data: s })));
  if (error) alert("Non inviato: " + error.message);
  else { pending = []; keep(); await load(); await snapshot(); }
  sending = false; $("send").textContent = "Invia 🎁";
};
$("clear").onclick = async () => {
  if (sending || !confirm("Cancellare il foglio per tutti e due?")) return;
  const { error } = await db.from("strokes").delete().gt("id", 0);
  if (error) return alert(error.message);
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
    alert("Foto caricate");
  } catch (e) { alert("Foto non caricata: " + e.message); }
  $("foto").textContent = "Aggiungi foto"; $("file").value = "";
};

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
