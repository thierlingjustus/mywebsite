"use strict";
const $ = (id) => document.getElementById(id);
const kurz = new URLSearchParams(location.search).has("test"); // ?test = Timer in Sekunden statt Minuten
const DENKEN = kurz ? 5 : 300;
const REDEN = kurz ? 3 : 60;

const LISTEN = Object.fromEntries(
  Object.entries(BEGRIFFE).map(([stufe, text]) => [stufe, text.split("\n").map((z) => z.trim()).filter(Boolean)])
);
const SPEICHER = "red-mal-ueber";

let stand = { stufe: "leicht", weg: [] };
try { stand = { ...stand, ...JSON.parse(localStorage.getItem(SPEICHER)) }; } catch {}
const sichern = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch {} };

let phase = "start"; // start, mischen, wort, denken, bereit, reden, fertig
let begriff = null;
let ende = 0, rest = 0, dauer = 0, pause = false, ticker = 0, ton = null, wach = null;

const stufeVon = (w) => (LISTEN.leicht.includes(w) ? "leicht" : "schwer");
const zufall = (liste) => liste[Math.floor(Math.random() * liste.length)];

function topf() {
  const alle = stand.stufe === "gemischt" ? [...LISTEN.leicht, ...LISTEN.schwer] : LISTEN[stand.stufe];
  let frei = alle.filter((w) => !stand.weg.includes(w) && w !== begriff);
  if (!frei.length) { // alles durch: diese Liste fängt von vorn an
    stand.weg = stand.weg.filter((w) => !alle.includes(w));
    sichern();
    frei = alle.filter((w) => w !== begriff);
  }
  return frei;
}

function zeigeWort(text) {
  const el = $("wort");
  el.textContent = text;
  el.style.fontSize = "";
  let px = parseFloat(getComputedStyle(el).fontSize);
  if (phase === "denken" || phase === "reden") px *= 0.6;
  el.style.fontSize = px + "px";
  while (el.scrollWidth > el.clientWidth && px > 24) el.style.fontSize = (px *= 0.95) + "px";
}

const zeigeZeit = () => {
  const s = Math.max(0, Math.ceil(rest));
  $("zeit").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  document.body.style.setProperty("--rest", dauer ? Math.max(0, rest / dauer) : 0);
};

function zeichnen() {
  document.body.dataset.phase = phase;
  document.body.dataset.farbe = begriff ? stufeVon(begriff) : stand.stufe;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.body).getPropertyValue("--grund").trim();
  document.querySelectorAll("[data-stufe]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.stufe === stand.stufe));
  const t = {
    start: ["Red mal über", "Begriff ziehen", ""],
    mischen: ["Red mal über", "Moment …", ""],
    wort: ["Red mal über", "5 Minuten überlegen", "Anderer Begriff"],
    denken: [rest > 0 ? "Überleg dir was zu" : "Zeit ist um", "Ich bin bereit", rest > 0 ? (pause ? "Weiter" : "Pause") : ""],
    bereit: ["Red mal über", "1 Minute reden", ""],
    reden: ["Du redest über", "Stopp", ""],
    fertig: ["Geschafft:", "Nächster Begriff", "Nochmal reden"],
  }[phase];
  $("zeile").textContent = t[0];
  $("haupt").textContent = t[1];
  $("haupt").disabled = phase === "mischen";
  $("neben").textContent = t[2];
  $("neben").hidden = !t[2];
  $("zeit").hidden = !["denken", "reden"].includes(phase);
  zeigeWort(begriff || "irgendwas");
}

function gehe(neu) {
  clearInterval(ticker);
  pause = false;
  dauer = rest = 0;
  phase = neu;
  zeigeZeit();
  if (neu !== "denken" && neu !== "reden") { wach?.release().catch(() => {}); wach = null; }
  zeichnen();
}

function ziehen() {
  const ziel = zufall(topf());
  begriff = null;
  gehe("mischen");
  const fertig = () => { begriff = ziel; gehe("wort"); $("ansage").textContent = "Red mal über " + ziel; };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return fertig();
  const alle = [...LISTEN.leicht, ...LISTEN.schwer];
  let n = 0;
  (function weiter() {
    if (n++ > 13) return fertig();
    const w = zufall(alle);
    if (stand.stufe === "gemischt") document.body.dataset.farbe = stufeVon(w);
    zeigeWort(w);
    setTimeout(weiter, 45 + n * 9);
  })();
}

function laufen(neu, sekunden) {
  gehe(neu);
  dauer = rest = sekunden;
  ende = Date.now() + sekunden * 1000;
  ton ??= window.AudioContext ? new AudioContext() : null; // braucht einen Klick, deshalb hier
  ton?.resume();
  bildschirmAn();
  ticker = setInterval(tick, 100);
  zeigeZeit();
  zeichnen();
}
function tick() {
  if (pause) return;
  rest = (ende - Date.now()) / 1000;
  zeigeZeit();
  if (rest > 0) return;
  clearInterval(ticker);
  rest = 0;
  piep();
  phase === "reden" ? gehe("fertig") : zeichnen();
}
function piep() {
  if (!ton) return;
  [0, 0.25].forEach((t) => {
    const o = ton.createOscillator(), g = ton.createGain();
    o.frequency.value = 660;
    g.gain.setValueAtTime(0.2, ton.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.001, ton.currentTime + t + 0.2);
    o.connect(g).connect(ton.destination);
    o.start(ton.currentTime + t);
    o.stop(ton.currentTime + t + 0.2);
  });
}
async function bildschirmAn() {
  try { wach ??= await navigator.wakeLock?.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ["denken", "reden"].includes(phase)) { wach = null; bildschirmAn(); }
});

$("haupt").onclick = () => {
  if (phase === "start" || phase === "fertig") ziehen();
  else if (phase === "wort") {
    if (!stand.weg.includes(begriff)) stand.weg.push(begriff);
    sichern();
    laufen("denken", DENKEN);
  } else if (phase === "denken") gehe("bereit");
  else if (phase === "bereit") laufen("reden", REDEN);
  else if (phase === "reden") gehe("fertig");
};
$("neben").onclick = () => {
  if (phase === "wort") ziehen();
  else if (phase === "fertig") gehe("bereit");
  else if (phase === "denken") {
    pause = !pause;
    if (!pause) ende = Date.now() + rest * 1000;
    zeichnen();
  }
};
document.querySelectorAll("[data-stufe]").forEach((b) => (b.onclick = () => {
  if (phase === "mischen") return;
  stand.stufe = b.dataset.stufe;
  sichern();
  begriff = null;
  gehe("start");
}));

function listeFuellen() {
  for (const stufe of ["leicht", "schwer"]) {
    $("liste-" + stufe).replaceChildren(...LISTEN[stufe].map((w) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button";
      b.textContent = w;
      b.classList.toggle("weg", stand.weg.includes(w));
      b.onclick = () => { $("liste").close(); begriff = w; gehe("wort"); };
      li.append(b);
      return li;
    }));
  }
}
$("liste-auf").onclick = () => { if (phase !== "mischen") { listeFuellen(); $("liste").showModal(); } };
$("liste-zu").onclick = () => $("liste").close();
$("leeren").onclick = () => { stand.weg = []; sichern(); listeFuellen(); };

document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || $("liste").open || e.target.closest("button")) return;
  e.preventDefault();
  $("haupt").click();
});
addEventListener("resize", () => phase !== "mischen" && zeigeWort(begriff || "irgendwas"));
document.fonts?.ready.then(() => phase !== "mischen" && zeichnen());
zeichnen();
