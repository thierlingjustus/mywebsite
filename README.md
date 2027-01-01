# mywebsite

Persönliche Website von Justus Thierling. Reines HTML, CSS und JavaScript: kein Framework, kein Build, keine Abhängigkeiten.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Startseite |
| `assets/site.css` | Gemeinsames Design (Farben, Schriften, Buttons) |
| `assets/fonts/` | Schriften Fraunces und Outfit, selbst gehostet (SIL Open Font License) |
| `assets/favicon.svg` | Icon im Browser-Tab |
| `vercel.json` | Sicherheits-Header und Adressen mit Schrägstrich am Ende |
| `zufallsthema/` | "Red mal über …": Begriff ziehen, 5 Minuten überlegen, 1 Minute reden |
| `alltagswissen/` | Serie "Alltagswissen in 1 Minute", erreichbar unter `/alltagswissen/` | (nicht mehr auf der Startseite verlinkt)

Neue Unterseite: Ordner anlegen, darin eine `index.html`. Der Ordner `beispiel/` ist dann unter `/beispiel/` erreichbar.
Pfade in Unterseiten relativ schreiben, also `../assets/site.css`.

## Alltagswissen: Begriffe ergänzen

Alle Begriffe stehen in `alltagswissen/terms.json`. Neuer Begriff: eine Zeile in dieser Form einfügen, mit Komma zwischen den Einträgen:

```json
{"begriff": "Kartellamt", "kategorie": "Geld & Wirtschaft", "leitfrage": "Wann darf der Staat eine Übernahme verbieten?"}
```

- Eine neue Kategorie taucht automatisch im Filter auf.
- Anführungszeichen im Text als `\"` schreiben.
- Ein Begriff wird über seinen Namen wiedererkannt. Namen erledigter Begriffe nicht ändern, sonst gelten sie als neu.
- Speichern, committen, pushen. Nach dem nächsten Deploy ist der Begriff drin.

Auf der Seite: Leertaste startet bzw. pausiert, N zieht neu (nicht während des Sprechens).
"Begriff erledigt" zählt die Folge hoch. Stand und Folgen-Nummer liegen nur im Browser, also immer auf demselben Gerät drehen.

Testen mit kurzen Timern: `/alltagswissen/?debug=1` (speichert getrennt vom echten Stand).

## Red mal über …: Begriffe ergänzen

In `zufallsthema/begriffe.js` eine Zeile unter `leicht` oder `schwer` dazuschreiben. Die Seite läuft auch per Doppelklick auf `zufallsthema/index.html`. Mit `?test` am Ende der Adresse laufen die Timer nur ein paar Sekunden.

Die frühere Seite "1 Minute reden" liegt noch im Branch `zufallsthema`.

## Lokal ansehen

Im Terminal im Repo-Ordner:

```bash
python3 -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen. Ein Doppelklick auf die HTML-Datei reicht nicht, weil Seiten Dateien nachladen.

## Veröffentlichen

Die Seite braucht keinen Build. Bei Vercel das Repo importieren, als Framework "Other" wählen, Build Command leer lassen, Output Directory ist der Repo-Ordner selbst. Jeder Push auf `main` geht dann automatisch live.

Keine Tracker, keine Cookies, keine externen Skripte.
