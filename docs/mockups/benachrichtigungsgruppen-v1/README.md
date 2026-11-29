# Mockup "Benachrichtigungsgruppen" (v1, 2026-11-29)

Wunsch des Nutzers: unter Konfiguration › Meldungen ganz oben ein Kapitel für Benachrichtigungsgruppen (kurzer Text, Anzahl, "hinzufügen" und
"anzeigen", mittig geteilt, wie bei den Routinen); die Gruppen stehen in einem Fenster wie die Codes (Titel mit Symbol, Suche, Filterpillen, Tabelle);
im Einrichtungsassistenten (Schritt 6) öffnet ein Knopf oben dasselbe Fenster. Gruppen aus der YAML-Konfiguration von Home Assistant stehen mit in der
Liste, nur lesbar.

Gebaut aus dem echten Panel im Nachbau (`src/mockup.mjs`), Desktop (1400 px) und Handy (390 px), erfundene Daten.

| Bild | Inhalt |
| --- | --- |
| `1-meldungen-*` | Konfiguration › Meldungen: neues Kapitel ganz oben, darunter die Standard-Empfänger |
| `2A-liste-*` | Fenster, **Variante A (Empfehlung)**: Tabelle wie bei den Codes, YAML-Gruppen in derselben Liste mit Marke "YAML" und ohne Knöpfe, Filterpillen "Alle / Von Alarmageddon / Aus YAML" |
| `2B-liste-*` | Fenster, Variante B: Karten, YAML-Gruppen in einem eigenen Abschnitt darunter |
| `3-formular-*` | Gruppe hinzufügen und bearbeiten: Name (mit Vorschau des Dienstnamens), Mitglieder |
| `4-assistent-*` | Schritt 6 des Assistenten: eine Zeile oben mit einem Knopf, der dasselbe Fenster öffnet |

## Technische Befunde (aus dem Quellcode von Home Assistant geprüft)

1. **Eine Gruppe aus der Oberfläche von Home Assistant ("Helfer › Gruppe › Benachrichtigungsgruppe") kann keine Handys enthalten.** Sie besteht aus
   Benachrichtigungs-*Entitäten* (`notify.<entität>`); die Companion App (`mobile_app`) bietet nur den älteren Dienst `notify.mobile_app_*`, keine Entität.
   Darum legt Alarmageddon eigene Gruppen als eigenen Dienst `notify.<name>` an (Mitglieder: jeder Benachrichtigungsdienst, den es heute auch als Empfänger
   gibt). Gespeichert in den gemeinsamen Einstellungen, beim Start wieder angemeldet, im Backup.
2. **YAML-Gruppen** (`notify: - platform: group`) lassen sich lesen (Name und Mitglieder aus `hass.data` der Integration `notify`), aber nicht ändern.
   Das ist eine interne Schnittstelle: mit `try` gelesen, fehlt sie, bleibt die Liste ohne diese Zeilen (nie ein Fehler).
3. Gruppen in Gruppen sind nicht erlaubt (Schleifen); ein Name, den es als Dienst schon gibt, wird abgelehnt.

## Offene Entscheide

- Name: "Benachrichtigungsgruppen" (lang, bricht auf dem Handy im Titel um) oder kürzer, zum Beispiel "Empfängergruppen".
- Dienstname: `notify.<name>` frei gewählt oder mit Vorsatz (`notify.alarmageddon_<name>`).
- Variante A (Tabelle) oder B (Karten).
- Auch Gruppen des Oberflächen-Helfers (Entitäten) nur lesbar mit auflisten.
