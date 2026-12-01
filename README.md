# Kanzen Signature Beauty – Website

Statische One-Page-Website für Kanzen (Laser-Haarentfernung & Hautbehandlungen, Frankfurt).
Live: https://kanzen-aesthetics.de (Vercel-Projekt `coming-soon`)

## Struktur

| Pfad | Inhalt |
|---|---|
| `src/index.html` | **Hier wird gearbeitet.** Die eigentliche Website (HTML/CSS/JS in einer Datei). |
| `scripts/build.mjs` | Kopiert `src/` nach `public/` (läuft automatisch bei Vercel). |
| `src/impressum.html`, `src/agb.html`, `src/datenschutz.html`, `src/legal.css` | Rechtstexte – werden beim Build unverschlüsselt nach `public/` kopiert. |
| `public/index.html` | Build-Ergebnis – wird deployed. Nicht von Hand bearbeiten. |

## Workflow

```bash
npm run dev      # src/ lokal ansehen (ohne Passwort)
npm run build    # src/ nach public/ kopieren
```

Nach Änderungen in `src/` `npm run build` ausführen und `public/` mit committen.

## Offene Punkte vor Launch

- [ ] Telefonnummer, E-Mail, Adresse im Skript unter `CONTACT` eintragen (Buttons erscheinen automatisch)
- [x] Fotos für alle drei Behandlungen (Carbon Peel & Microneedling: Unsplash-Lizenz)
- [ ] Eigene Studio-/Behandlungsfotos, sobald vorhanden
- [ ] Logo-Datei
- [ ] Impressum & Datenschutz: Entwürfe in `src/impressum.html` / `src/datenschutz.html` – [Platzhalter] füllen und prüfen lassen
- [x] „Mehr erfahren“ öffnet die passende FAQ-Antwort (Unterseiten optional später)
- [ ] Google-Rezensionen: `GOOGLE_PLACES_API_KEY` in Vercel setzen (siehe unten) – dann erscheinen sie automatisch

## Google-Rezensionen

`api/reviews.js` (Vercel-Funktion, erreichbar unter `/api/reviews`) holt Bewertung und Rezensionen
über die offizielle Google Places API (New) und speichert sie 7 Tage im Vercel-CDN (≈ 1 Abfrage pro Woche, nur 4-/5-Sterne-Rezensionen mit Text). Die Seite lädt sie von dort;
Besucher verbinden sich nicht mit Google. Ohne Schlüssel bleibt der Rezensionsbereich einfach ausgeblendet.

Einrichtung (einmalig):
1. console.cloud.google.com → Projekt anlegen → Abrechnung aktivieren (Places API hat ein monatliches Freikontingent; bei 1 Abruf/Tag praktisch kostenlos).
2. „APIs & Dienste“ → Bibliothek → **Places API (New)** aktivieren.
3. „Anmeldedaten“ → API-Schlüssel erstellen → Einschränken auf *Places API (New)*.
4. Vercel → Projekt → Settings → Environment Variables: `GOOGLE_PLACES_API_KEY` = Schlüssel. Optional `GOOGLE_PLACE_ID`
   (steht nach dem ersten Abruf im Vercel-Log der Funktion; spart eine Abfrage).
5. Neu deployen.

Hinweis: Google liefert über die API höchstens 5 Rezensionen (die „relevantesten“).
- [x] Schriften lokal gehostet (`public/assets/fonts`), keine Verbindung zu Google Fonts
- [x] Passwortschutz entfernt
