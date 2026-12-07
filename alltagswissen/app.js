/*
  Alltagswissen in 1 Minute
  Begriff ziehen, 10 Minuten ohne KI recherchieren, in 1 Minute erklären.

  Kein Tracking, keine Cookies, keine externen Skripte.
  Gespeichert wird nur im localStorage des Browsers. Wenn das nicht geht, läuft die Seite trotzdem.
  Die Begriffe kommen aus terms.json im selben Ordner.

  Zum Testen: ?debug=1 verkürzt die Timer und speichert getrennt vom echten Stand.
*/
(function () {
  "use strict";

  var DEBUG = /[?&]debug=1(&|$)/.test(window.location.search);
  var SPEICHER_KEY = DEBUG ? "alltagswissen.debug.v1" : "alltagswissen.v1";
  var RECHERCHE_MS = DEBUG ? 20 * 1000 : 10 * 60 * 1000;
  var SPRECHEN_MS = DEBUG ? 15 * 1000 : 60 * 1000;
  var WARNUNG_MS = DEBUG ? 8 * 1000 : 60 * 1000;
  var ROT_MS = 10 * 1000;
  var SLOT_MS = 2000;

  function $(id) {
    return document.getElementById(id);
  }

  var el = {
    folge: $("folge"),
    filter: $("filter"),
    filterKnopf: $("filter-knopf"),
    filterText: $("filter-text"),
    topfZahl: $("topf-zahl"),
    filterMenue: $("filter-menue"),
    kategorien: $("kategorien"),
    status: $("status"),
    titel: $("titel"),
    meta: $("meta"),
    kategorie: $("kategorie"),
    leitfrage: $("leitfrage"),
    hinweis: $("hinweis"),
    ansage: $("ansage"),
    aktionenStart: $("aktionen-start"),
    aktionenBegriff: $("aktionen-begriff"),
    ziehen: $("ziehen"),
    recherche: $("recherche"),
    neu: $("neu"),
    timer: $("timer"),
    timerStatus: $("timer-status"),
    ohneKi: $("ohne-ki"),
    zeit: $("zeit"),
    balken: $("balken"),
    erledigt: $("erledigt"),
    bereit: $("bereit"),
    start: $("start"),
    startText: $("start-text"),
    zuruecksetzen: $("zuruecksetzen"),
    zuruecksetzenText: $("zuruecksetzen-text"),
    neuTimer: $("neu-timer"),
    uebersicht: $("uebersicht"),
    fortschritt: $("fortschritt"),
    reset: $("reset"),
    panel: $("panel"),
    resetJa: $("reset-ja"),
    resetNein: $("reset-nein"),
    debugBadge: $("debug-badge"),
    toast: $("toast"),
  };

  /* ---------- Speicher (alles in try/catch) ---------- */

  var speicher = {
    lesen: function () {
      try {
        var roh = window.localStorage.getItem(SPEICHER_KEY);
        return roh ? JSON.parse(roh) : null;
      } catch (e) {
        return null;
      }
    },
    schreiben: function (daten) {
      try {
        window.localStorage.setItem(SPEICHER_KEY, JSON.stringify(daten));
        return true;
      } catch (e) {
        return false;
      }
    },
  };

  var zustand = {
    folge: 1,
    erledigt: [],
    aktuell: null,
    aus: [],
  };

  function istText(x) {
    return typeof x === "string";
  }

  function laden() {
    var d = speicher.lesen();
    if (!d || typeof d !== "object") return;
    if (typeof d.folge === "number" && d.folge >= 1 && Math.floor(d.folge) === d.folge) zustand.folge = d.folge;
    if (Array.isArray(d.erledigt)) zustand.erledigt = d.erledigt.filter(istText);
    if (Array.isArray(d.aus)) zustand.aus = d.aus.filter(istText);
    var a = d.aktuell;
    if (a && typeof a === "object" && istText(a.id) && istText(a.titel)) {
      zustand.aktuell = {
        id: a.id,
        titel: a.titel,
        kategorie: istText(a.kategorie) ? a.kategorie : "",
        leitfrage: istText(a.leitfrage) ? a.leitfrage : "",
      };
    }
  }

  function sichern() {
    speicher.schreiben(zustand);
  }

  /* ---------- Begriffe ---------- */

  var begriffe = [];
  var geladen = false;
  var ladeFehler = false;

  function begriffId(titel) {
    return titel.toLocaleLowerCase("de-DE").replace(/\s+/g, " ").trim();
  }

  function begriffeLesen(daten) {
    var gesehen = {};
    var liste = [];
    daten.forEach(function (e) {
      if (!e || !istText(e.begriff) || !e.begriff.trim()) return;
      var titel = e.begriff.trim();
      var id = begriffId(titel);
      if (gesehen[id]) return;
      gesehen[id] = true;
      liste.push({
        id: id,
        titel: titel,
        kategorie: istText(e.kategorie) && e.kategorie.trim() ? e.kategorie.trim() : "Sonstiges",
        leitfrage: istText(e.leitfrage) ? e.leitfrage.trim() : "",
      });
    });
    return liste;
  }

  function alleKategorien() {
    var namen = [];
    begriffe.forEach(function (t) {
      if (namen.indexOf(t.kategorie) === -1) namen.push(t.kategorie);
    });
    return namen;
  }

  function istErledigt(t) {
    return zustand.erledigt.indexOf(t.id) !== -1;
  }

  function topf() {
    return begriffe.filter(function (t) {
      return !istErledigt(t) && zustand.aus.indexOf(t.kategorie) === -1;
    });
  }

  function zufallszahl() {
    try {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] / 4294967296;
    } catch (e) {
      return Math.random();
    }
  }

  /* ---------- Töne (WebAudio) ---------- */

  var ton = (function () {
    var ctx = null;

    function context() {
      try {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
        }
        if (ctx.state === "suspended") ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function piep(frequenz, verzoegerung, dauer, lautstaerke) {
      var c = context();
      if (!c) return;
      try {
        var t0 = c.currentTime + verzoegerung;
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(frequenz, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(lautstaerke || 0.25, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dauer);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + dauer + 0.05);
      } catch (e) {
        /* Ton ist nur Zugabe */
      }
    }

    return {
      entsperren: function () {
        context();
      },
      start: function (verzoegerung) {
        piep(880, verzoegerung || 0, 0.2);
      },
      warnung: function () {
        piep(660, 0, 0.16);
        piep(660, 0.24, 0.16);
      },
      ende: function (schluss) {
        piep(784, 0, 0.24);
        piep(523, 0.26, 0.5);
        if (schluss) piep(392, 0.6, 0.8);
      },
    };
  })();

  /* ---------- Timer ---------- */

  // phase: "recherche" (10:00 läuft), "bereit" (Recherche vorbei, wartet), "sprechen", "fertig"
  var timer = {
    offen: false,
    phase: "recherche",
    laeuft: false,
    rest: RECHERCHE_MS,
    ende: 0,
    warnungGespielt: false,
    intervall: null,
  };

  function phasenDauer() {
    return timer.phase === "recherche" || timer.phase === "bereit" ? RECHERCHE_MS : SPRECHEN_MS;
  }

  function schleifeStarten() {
    if (timer.intervall) return;
    timer.intervall = window.setInterval(tick, 200);
  }

  function schleifeStoppen() {
    if (!timer.intervall) return;
    window.clearInterval(timer.intervall);
    timer.intervall = null;
  }

  function timerWeiter() {
    if (!timer.offen || timer.laeuft || timer.phase === "bereit" || timer.phase === "fertig") return;
    ton.entsperren();
    timer.ende = Date.now() + timer.rest;
    timer.laeuft = true;
    ton.start();
    schleifeStarten();
    render();
  }

  function timerPause() {
    if (!timer.laeuft) return;
    timer.rest = Math.max(0, timer.ende - Date.now());
    timer.laeuft = false;
    schleifeStoppen();
    render();
  }

  function timerUmschalten() {
    if (timer.laeuft) timerPause();
    else timerWeiter();
  }

  function timerSchliessen() {
    schleifeStoppen();
    timer.offen = false;
    timer.phase = "recherche";
    timer.laeuft = false;
    timer.rest = RECHERCHE_MS;
    timer.warnungGespielt = false;
  }

  function rechercheStarten() {
    if (!zustand.aktuell || dreht || timer.offen) return;
    timer.offen = true;
    timerWeiter();
    window.scrollTo(0, 0);
  }

  function zumSprechen() {
    if (!timer.offen || (timer.phase !== "recherche" && timer.phase !== "bereit")) return;
    timer.phase = "sprechen";
    timer.laeuft = false;
    timer.rest = SPRECHEN_MS;
    schleifeStoppen();
    timerWeiter();
    window.scrollTo(0, 0);
  }

  // Setzt die aktuelle Phase auf volle Zeit und hält an.
  function timerZuruecksetzen() {
    if (!timer.offen) return;
    schleifeStoppen();
    timer.phase = timer.phase === "sprechen" || timer.phase === "fertig" ? "sprechen" : "recherche";
    timer.laeuft = false;
    timer.rest = phasenDauer();
    timer.warnungGespielt = false;
    render();
  }

  function tick() {
    if (!timer.laeuft) return;
    timer.rest = Math.max(0, timer.ende - Date.now());

    if (timer.phase === "recherche" && !timer.warnungGespielt && timer.rest <= WARNUNG_MS) {
      timer.warnungGespielt = true;
      if (timer.rest > 0) ton.warnung();
    }

    if (timer.rest <= 0) {
      var sprechen = timer.phase === "sprechen";
      ton.ende(sprechen);
      timer.phase = sprechen ? "fertig" : "bereit";
      timer.laeuft = false;
      schleifeStoppen();
      render();
      return;
    }

    renderTimer();
  }

  function zeitText(ms) {
    var s = Math.ceil(ms / 1000);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  var letzteZeit = "";
  var letzterStatus = "";

  function renderTimer() {
    var phase = timer.phase;
    var gesamt = phasenDauer();
    var zustandName;
    if (phase === "fertig" || phase === "bereit") zustandName = "fertig";
    else if (timer.laeuft) zustandName = "laeuft";
    else if (timer.rest < gesamt) zustandName = "pause";
    else zustandName = "bereit";

    var knapp = phase === "recherche" && timer.rest <= WARNUNG_MS;
    var rot = phase === "sprechen" && timer.rest <= ROT_MS;

    el.timer.setAttribute("data-phase", phase);
    el.timer.setAttribute("data-state", zustandName);
    el.timer.classList.toggle("is-knapp", knapp);
    el.timer.classList.toggle("is-rot", rot);
    document.body.classList.toggle("is-sprechen", timer.offen && (phase === "sprechen" || phase === "fertig"));
    document.body.classList.toggle("is-rot", timer.offen && rot);

    var text = phase === "fertig" ? "Zeit!" : zeitText(phase === "bereit" ? 0 : timer.rest);
    if (text !== letzteZeit) {
      letzteZeit = text;
      if (phase === "fertig") {
        el.zeit.textContent = text;
        el.zeit.setAttribute("aria-label", text);
      } else {
        el.zeit.innerHTML = text
          .split("")
          .map(function (z) {
            return z === ":" ? '<span class="c">:</span>' : '<span class="d">' + z + "</span>";
          })
          .join("");
        el.zeit.setAttribute("aria-label", "Restzeit " + text);
      }
    }

    var anteil = phase === "fertig" || phase === "bereit" ? 1 : 1 - timer.rest / gesamt;
    el.balken.style.transform = "scaleX(" + Math.min(1, Math.max(0, anteil)).toFixed(4) + ")";

    var status;
    if (phase === "fertig") status = "1 Minute ist um";
    else if (phase === "bereit") status = "Recherche vorbei";
    else if (phase === "sprechen") status = timer.laeuft ? "Jetzt sprechen" : zustandName === "pause" ? "Sprechen pausiert" : "Bereit zum Sprechen";
    else if (zustandName === "pause") status = "Recherche pausiert";
    else if (knapp) status = "Letzte Minute";
    else status = timer.laeuft ? "Recherche läuft" : "Bereit für die Recherche";
    if (status !== letzterStatus) {
      letzterStatus = status;
      el.timerStatus.textContent = status;
    }

    var recherche = phase === "recherche" || phase === "bereit";
    el.ohneKi.hidden = !recherche;
    el.erledigt.hidden = phase !== "fertig";
    el.bereit.hidden = !recherche;
    el.start.hidden = phase === "bereit" || phase === "fertig";
    el.start.classList.toggle("is-running", timer.laeuft);
    el.startText.textContent = timer.laeuft ? "Pause" : zustandName === "pause" ? "Weiter" : "Start";
    el.zuruecksetzenText.textContent = phase === "fertig" ? "Nochmal sprechen" : "Zurücksetzen";
    el.neuTimer.hidden = !recherche;
  }

  /* ---------- Ziehen mit Slot-Animation (unverändert aus "1 Minute reden") ---------- */

  var dreht = false;
  var reduzierteBewegung = false;
  try {
    reduzierteBewegung = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    reduzierteBewegung = false;
  }

  function slotTakte(gesamtMs) {
    // Erst schnell, dann langsamer werdend, zusammen ungefähr gesamtMs.
    var takte = [];
    var d = 45;
    var summe = 0;
    while (summe + d < gesamtMs) {
      takte.push(d);
      summe += d;
      d = d * 1.11;
    }
    takte.push(Math.max(60, gesamtMs - summe));
    return takte;
  }

  function titelSetzen(text, klasse) {
    el.titel.className = "reel-title";
    el.titel.style.fontSize = "";
    void el.titel.offsetWidth; // Animation neu starten
    el.titel.textContent = text;
    if (klasse) el.titel.classList.add(klasse);
  }

  // Ziehen geht vom Start, vom Begriff-Screen und während der Recherche, nicht beim Sprechen.
  function darfZiehen() {
    return !dreht && geladen && !(timer.offen && (timer.phase === "sprechen" || timer.phase === "fertig"));
  }

  function ziehen() {
    if (!darfZiehen()) return;
    var vorherigeId = zustand.aktuell ? zustand.aktuell.id : null;
    var kandidaten = topf().filter(function (t) {
      return t.id !== vorherigeId;
    });
    if (!kandidaten.length) {
      if (vorherigeId) zeigeToast("Kein anderer Begriff offen");
      return;
    }
    var ziel = kandidaten[Math.floor(zufallszahl() * kandidaten.length)];
    var anzeige = kandidaten.length > 2 ? kandidaten : begriffe;
    ton.entsperren();
    timerSchliessen();
    filterOeffnen(false);
    dreht = true;
    render();
    window.scrollTo(0, 0);

    var takte = slotTakte(reduzierteBewegung ? 500 : SLOT_MS);
    var vorher = "";
    var i = 0;

    function naechsterTakt() {
      if (i < takte.length - 1) {
        var kandidat = anzeige[Math.floor(zufallszahl() * anzeige.length)];
        if (anzeige.length > 1 && kandidat.titel === vorher) {
          kandidat = anzeige[(anzeige.indexOf(kandidat) + 1) % anzeige.length];
        }
        vorher = kandidat.titel;
        titelSetzen(kandidat.titel, "is-spinning");
        window.setTimeout(naechsterTakt, takte[i]);
        i++;
        return;
      }
      window.setTimeout(landen, takte[takte.length - 1]);
    }

    function landen() {
      dreht = false;
      zustand.aktuell = {
        id: ziel.id,
        titel: ziel.titel,
        kategorie: ziel.kategorie,
        leitfrage: ziel.leitfrage,
      };
      sichern();
      ton.start();
      render(true);
      el.ansage.textContent = "Begriff: " + ziel.titel + ". Kategorie: " + ziel.kategorie + ". " + ziel.leitfrage;
    }

    naechsterTakt();
  }

  function begriffErledigt() {
    if (!zustand.aktuell || timer.phase !== "fertig") return;
    var nummer = zustand.folge;
    if (zustand.erledigt.indexOf(zustand.aktuell.id) === -1) zustand.erledigt.push(zustand.aktuell.id);
    zustand.folge += 1;
    zustand.aktuell = null;
    sichern();
    timerSchliessen();
    render();
    window.scrollTo(0, 0);
    zeigeToast("Folge #" + nummer + " erledigt");
  }

  function allesZuruecksetzen() {
    zustand.folge = 1;
    zustand.erledigt = [];
    zustand.aktuell = null;
    sichern();
    timerSchliessen();
    render();
    zeigeToast("Alles zurückgesetzt");
  }

  /* ---------- Anzeige ---------- */

  var toastTimeout = null;

  function zeigeToast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("is-visible");
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(function () {
      el.toast.classList.remove("is-visible");
    }, 2400);
  }

  function bildschirm() {
    if (dreht) return "ziehen";
    if (!zustand.aktuell) return "start";
    if (!timer.offen) return "begriff";
    if (timer.phase === "sprechen") return "sprechen";
    if (timer.phase === "fertig") return "fertig";
    return "recherche";
  }

  // Lange Wörter wie "Haftpflichtversicherung" so weit verkleinern, dass nichts getrennt oder abgeschnitten wird.
  function titelEinpassen() {
    if (dreht || !zustand.aktuell) return;
    el.titel.style.fontSize = "";
    var groesse = parseFloat(window.getComputedStyle(el.titel).fontSize);
    while (el.titel.scrollWidth > el.titel.clientWidth && groesse > 20) {
      groesse -= 2;
      el.titel.style.fontSize = groesse + "px";
    }
  }

  function leerText() {
    if (!geladen) return ["Begriffe werden geladen", ""];
    if (ladeFehler || !begriffe.length) return ["Keine Begriffe", "terms.json konnte nicht gelesen werden. Prüf die Datei auf fehlende Kommas."];
    if (topf().length) return null;
    var offenGesamt = begriffe.filter(function (t) {
      return !istErledigt(t);
    }).length;
    if (!offenGesamt) return ["Alle Begriffe erledigt", "Ergänze neue in terms.json oder setz alles zurück."];
    return ["Nichts offen im Filter", "Wähl oben weitere Kategorien aus. Offen sind insgesamt noch " + offenGesamt + "."];
  }

  function render(gelandet) {
    var screen = bildschirm();
    var a = zustand.aktuell;
    document.body.setAttribute("data-screen", screen);

    el.folge.textContent = "#" + zustand.folge;

    el.status.textContent = screen === "ziehen" ? "Wird gezogen" : a ? "Dein Begriff" : "";
    el.meta.hidden = screen !== "begriff";
    el.leitfrage.hidden = !(a && (screen === "begriff" || screen === "recherche"));
    el.hinweis.hidden = true;

    if (screen !== "ziehen") {
      if (a) {
        if (el.titel.textContent !== a.titel || el.titel.classList.contains("is-spinning")) titelSetzen(a.titel);
        if (gelandet) el.titel.classList.add("is-landed");
        el.kategorie.textContent = a.kategorie;
        el.leitfrage.textContent = a.leitfrage;
        if (!a.leitfrage) el.leitfrage.hidden = true;
        titelEinpassen();
      } else {
        var leer = leerText();
        titelSetzen(leer ? leer[0] : "", "is-placeholder");
        if (leer && leer[1]) {
          el.hinweis.textContent = leer[1];
          el.hinweis.hidden = false;
        }
      }
    }

    el.aktionenStart.hidden = !(screen === "start" || screen === "ziehen");
    el.aktionenBegriff.hidden = screen !== "begriff";
    el.timer.hidden = !timer.offen;
    el.filter.hidden = !(screen === "start" || screen === "begriff");
    el.uebersicht.hidden = !(screen === "start" || screen === "begriff");
    el.ziehen.disabled = screen === "ziehen" || !geladen || !topf().length;

    renderFortschritt();
    renderFilter();
    renderTimer();
  }

  function renderFortschritt() {
    var fertig = begriffe.filter(istErledigt).length;
    el.fortschritt.textContent = geladen ? "Erledigt: " + fertig + "/" + begriffe.length : "";
    el.topfZahl.textContent = geladen ? String(topf().length) : "";
  }

  var filterSchluessel = null;
  var filterZeilen = {};

  function renderFilter() {
    var kategorien = alleKategorien();
    var aktiv = kategorien.filter(function (k) {
      return zustand.aus.indexOf(k) === -1;
    });
    if (!kategorien.length || aktiv.length === kategorien.length) el.filterText.textContent = "Alle Kategorien";
    else if (!aktiv.length) el.filterText.textContent = "Keine Kategorie";
    else if (aktiv.length === 1) el.filterText.textContent = aktiv[0];
    else el.filterText.textContent = aktiv.length + " von " + kategorien.length + " Kategorien";

    var offenProKategorie = {};
    begriffe.forEach(function (t) {
      if (!istErledigt(t)) offenProKategorie[t.kategorie] = (offenProKategorie[t.kategorie] || 0) + 1;
    });

    // Checkboxen nur neu bauen, wenn sich die Kategorien geändert haben.
    var schluessel = kategorien.join("\n");
    if (schluessel !== filterSchluessel) {
      filterSchluessel = schluessel;
      filterZeilen = {};
      el.kategorien.innerHTML = "";
      kategorien.forEach(function (k) {
        var label = document.createElement("label");
        label.className = "check";
        var input = document.createElement("input");
        input.type = "checkbox";
        input.addEventListener("change", function () {
          if (input.checked) {
            zustand.aus = zustand.aus.filter(function (x) {
              return x !== k;
            });
          } else if (zustand.aus.indexOf(k) === -1) {
            zustand.aus.push(k);
          }
          sichern();
          render();
        });
        var name = document.createElement("span");
        name.className = "check-name";
        name.textContent = k;
        var zahl = document.createElement("span");
        zahl.className = "check-count";
        label.appendChild(input);
        label.appendChild(name);
        label.appendChild(zahl);
        el.kategorien.appendChild(label);
        filterZeilen[k] = { input: input, zahl: zahl };
      });
    }

    kategorien.forEach(function (k) {
      var zeile = filterZeilen[k];
      zeile.input.checked = zustand.aus.indexOf(k) === -1;
      zeile.zahl.textContent = "noch " + (offenProKategorie[k] || 0);
    });
  }

  /* ---------- Filter-Menü und Zurücksetzen ---------- */

  function filterOeffnen(offen) {
    el.filterMenue.hidden = !offen;
    el.filter.classList.toggle("is-open", offen);
    el.filterKnopf.setAttribute("aria-expanded", offen ? "true" : "false");
  }

  el.filterKnopf.addEventListener("click", function () {
    filterOeffnen(el.filterMenue.hidden);
  });

  document.addEventListener("click", function (e) {
    if (!el.filterMenue.hidden && !el.filter.contains(e.target)) filterOeffnen(false);
  });

  function panelOeffnen() {
    filterOeffnen(false);
    try {
      el.panel.showModal();
    } catch (e) {
      el.panel.setAttribute("open", "");
    }
    el.resetNein.focus();
  }

  function panelSchliessen() {
    try {
      el.panel.close();
    } catch (e) {
      el.panel.removeAttribute("open");
    }
  }

  el.reset.addEventListener("click", panelOeffnen);
  el.resetNein.addEventListener("click", panelSchliessen);
  el.panel.addEventListener("click", function (e) {
    if (e.target === el.panel) panelSchliessen();
  });
  el.resetJa.addEventListener("click", function () {
    panelSchliessen();
    allesZuruecksetzen();
  });

  /* ---------- Buttons und Tastatur ---------- */

  el.ziehen.addEventListener("click", ziehen);
  el.neu.addEventListener("click", ziehen);
  el.neuTimer.addEventListener("click", ziehen);
  el.recherche.addEventListener("click", rechercheStarten);
  el.start.addEventListener("click", timerUmschalten);
  el.bereit.addEventListener("click", zumSprechen);
  el.zuruecksetzen.addEventListener("click", timerZuruecksetzen);
  el.erledigt.addEventListener("click", begriffErledigt);

  function istEingabe(ziel) {
    if (!ziel || !ziel.closest) return false;
    return !!ziel.closest("input, textarea, select, [contenteditable='true']");
  }

  function istLeertaste(e) {
    return e.code === "Space" || e.key === " " || e.key === "Spacebar";
  }

  var leertasteAbgefangen = false;

  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (el.panel.open) return;

    if (e.key === "Escape" && !el.filterMenue.hidden) {
      filterOeffnen(false);
      el.filterKnopf.focus();
      return;
    }

    if (istEingabe(e.target)) return;

    if (istLeertaste(e)) {
      // Leertaste gehört immer der Seite, nicht dem gerade fokussierten Button.
      e.preventDefault();
      leertasteAbgefangen = true;
      if (e.repeat) return;
      var screen = bildschirm();
      if (screen === "start") ziehen();
      else if (screen === "begriff") rechercheStarten();
      else if (timer.phase === "bereit") zumSprechen();
      else timerUmschalten();
      return;
    }

    if ((e.key === "n" || e.key === "N") && !e.repeat) {
      ziehen();
    }
  });

  document.addEventListener("keyup", function (e) {
    if (leertasteAbgefangen && istLeertaste(e)) {
      e.preventDefault();
      leertasteAbgefangen = false;
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) tick();
  });

  window.addEventListener("resize", titelEinpassen);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(titelEinpassen);

  /* ---------- Start ---------- */

  el.debugBadge.hidden = !DEBUG;
  laden();
  render();

  function begriffeLaden() {
    var fertig = function (daten) {
      begriffe = Array.isArray(daten) ? begriffeLesen(daten) : [];
      geladen = true;
      // Leitfrage und Kategorie des offenen Begriffs aus der Datei auffrischen.
      var a = zustand.aktuell;
      if (a) {
        begriffe.forEach(function (t) {
          if (t.id === a.id) zustand.aktuell = { id: t.id, titel: t.titel, kategorie: t.kategorie, leitfrage: t.leitfrage };
        });
      }
      render();
    };
    var fehler = function () {
      ladeFehler = true;
      geladen = true;
      render();
    };
    try {
      window
        .fetch("terms.json", { cache: "no-cache" })
        .then(function (antwort) {
          if (!antwort.ok) throw new Error("HTTP " + antwort.status);
          return antwort.json();
        })
        .then(fertig, fehler);
    } catch (e) {
      fehler();
    }
  }

  begriffeLaden();
})();
