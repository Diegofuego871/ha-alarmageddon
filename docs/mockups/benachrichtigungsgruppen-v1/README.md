# Mockup "Benachrichtigungsgruppen" (v1, 2026-11-29)

Wunsch des Nutzers: unter Konfiguration › Meldungen ganz oben ein Kapitel für Benachrichtigungsgruppen (kurzer Text, Anzahl, "hinzufügen" und
"anzeigen", mittig geteilt, wie bei den Routinen); die Gruppen stehen in einem Fenster wie die Codes (Titel mit Symbol, Suche, Filterpillen, Tabelle);
im Einrichtungsassistenten (Schritt 6) öffnet ein Knopf oben dasselbe Fenster. Gruppen, die Home Assistant mitbringt, stehen mit in der Liste, nur lesbar.

Gebaut aus dem echten Panel im Nachbau (`src/mockup.mjs`), Desktop (1400 px) und Handy (390 px), erfundene Daten.

| Bild | Inhalt |
| --- | --- |
| `1-meldungen-*` | Konfiguration › Meldungen: neues Kapitel ganz oben, darunter die Standard-Empfänger |
| `2A-liste-*` | Fenster, **Variante A (gewählt)**: Tabelle wie bei den Codes, Gruppen von Home Assistant in derselben Liste mit Marke "Home Assistant" und ohne Knöpfe, Filterpillen "Alle / Von Alarmageddon / Von Home Assistant" |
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

## Entscheide des Nutzers (2026-11-29)

1. Name: **"Empfängergruppen"** (kürzer als "Benachrichtigungsgruppen", bricht auf dem Handy nicht um).
2. Dienst: `notify.<name>`, frei gewählt, ein Name, den es als Dienst schon gibt, wird abgelehnt (Vermeidung von Kollisionen).
3. Liste: **Variante A** (Tabelle).
4. Gruppen des Oberflächen-Helfers (Entitäten): **weglassen**.
5. Beschriftung der Gruppen, die Home Assistant mitbringt: **"Home Assistant"** statt "YAML" (generischer; woher eine solche Gruppe stammt, ist nicht sicher bekannt).
6. Knöpfe "Gruppe hinzufügen" und "Gruppen anzeigen": auf dem Handy **nebeneinander**, genau wie bei Routinen, Tönen und Codes (`.ag-rtsum .ag-btnrow`); die Texte sind nicht länger als "Routine hinzufügen" und "Routinen anzeigen". Im Nachbau mit schmalerer Schrift gezeichnet (die Schrift des iPhones ist schmaler als die des Nachbaus, dort stapeln auch die Routinen).
