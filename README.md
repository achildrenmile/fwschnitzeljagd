# Feuerwehr Schnitzel Jagd

Webanwendung für Feuerwehr-Funk-Schnitzeljagden. Fahrzeuge fahren GPS-Stationen an, lösen dort Aufgaben und funken die Lösung an die Übungsleitung.

## Features

- **GPS-basierte Schnitzeljagd** mit Live-Tracking auf Leaflet/OpenStreetMap-Karten
- **Funk-basierte Lösungsübermittlung** - keine digitale Eingabe, alles per Funk
- **Übungsleitungs-Dashboard** mit Live-Karte aller Fahrzeuge und Fortschrittsanzeige
- **Tablet-Ansicht** für Fahrzeuge mit Karte, Entfernungsanzeige und Aufgabenanzeige
- **Fragen-Verwaltung** mit Kategorien, Freigabe-System und Fragen-Pool
- **Echtzeit-Updates** via Socket.IO (GPS-Positionen, Aufgabenstatus, Fortschritt)
- **Rollen-System**: Administrator, Feuerwehr (Normal-User), Übungsleitung, Tablet-Ansicht
- **Sichere Authentifizierung** ohne E-Mail (Benutzername + generierter 8-stelliger Code)

## Tech-Stack

| Komponente | Technologie |
|---|---|
| Backend | Node.js + Express |
| Datenbank | SQLite (better-sqlite3) |
| Frontend | React (Vite) + Tailwind CSS |
| Karten | Leaflet + OpenStreetMap |
| GPS | Browser Geolocation API |
| Echtzeit | Socket.IO |
| Auth | bcrypt + JWT |

## Schnellstart

### Voraussetzungen

- Node.js 18+
- npm

### Installation

```bash
# Dependencies installieren
npm run install:all

# Entwicklungsserver starten
npm run dev
```

Die App läuft auf:
- Frontend: http://localhost:5173
- Backend: http://localhost:3000

Beim ersten Start wird automatisch ein Admin-Account erstellt. Die Zugangsdaten werden in der Konsole ausgegeben.

### Produktion

```bash
# Frontend bauen
npm run build

# Server starten
npm start
```

### Docker (optional)

```bash
docker compose up -d
```

Die App läuft dann auf http://localhost:3000.

**Wichtig:** `JWT_SECRET` in `docker-compose.yml` ändern!

## Ablauf einer Schnitzeljagd

1. **Vorbereitung**: Fragen anlegen, Fahrzeuge registrieren
2. **Schnitzeljagd erstellen**: Name, Fahrzeuge auswählen, Stationen auf Karte setzen
3. **Starten**: Schnitzeljagd aktivieren
4. **Teilnehmen**: Tablets in Fahrzeugen loggen sich ein, wählen Fahrzeug, GPS aktivieren
5. **Fahren**: Tablet zeigt Karte mit nächster Station, bei Ankunft (10m Radius) erscheint die Aufgabe
6. **Funken**: Lösung wird per Funk an die Übungsleitung übermittelt
7. **Bestätigen**: Übungsleitung markiert Antwort als korrekt oder falsch
8. **Weiter**: Bei korrekter Antwort erscheint die nächste Station

## Lizenz

MIT
