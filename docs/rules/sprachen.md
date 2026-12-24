# Regeln: Weitere Sprachen

Neu mit 2.41.0 (Entscheid des Nutzers 2026-12-24, "Vier Sprachen einbauen"). Vor Arbeit an Texten ganz lesen; die Vorgaben im Kern (`CLAUDE.md`,
"Sprache") gelten daneben: Englisch ist Grundsprache und Rückfall, Deutsch vollständig, Mockups deutsch.

- **Sprachen:** Französisch, Italienisch, Spanisch und Russisch, dazu die Kennung `es-419` (Spanisch in Lateinamerika; Home Assistant kennt dort keinen
  Rückfall auf `es`, darum eine zweite Datei mit demselben Inhalt). README, Handbuch und CHANGELOG bleiben Englisch und Deutsch.
- **Wo die Texte stehen:** Panel und Karten `panel/strings-<Sprache>.js`, Meldungen `notify_langs.py`, Texte von Home Assistant
  `translations/<Sprache>.json`. Eine neue Sprache braucht alle drei und einen Eintrag in `MORE_LANGS` (`strings.js`) und `MORE` (`tests/test_translations.py`):
  nie ein übersetztes Panel mit englischen Meldungen im Alarm.
- **Sprache wählen (seit 2.42.0, Wunsch des Nutzers 2026-12-24, "default automatisch"):** eine gemeinsame Einstellung `language` (`settings.py`, `const.LANGUAGES`,
  Befehl `save_display`) für alle Anlagen und Benutzer, Zeile "Sprache" unter Konfiguration › Anlage › Allgemein, Teil des Backups, mit den gemeinsamen Daten
  zurückgesetzt. Gelesen wird sie nur über `notify.language(hass)` (Server), `pickLang` und `pickLocale` (Panel und Karten; `host._lang` für Texte, `host._locale`
  für Datum, Uhrzeit und Zahlen, nie wieder `hass.locale.language` direkt). Die Karten kennen sie über das Attribut `language` der Alarmanlage (nur solange eine
  gewählt ist): nie ein weiterer Befehl ohne `require_admin` dafür. Suite `langpick-e2e.mjs`, Tests `tests/test_language.py`.
- **Eine Datei je Sprache, nur auf Abruf:** eine Sprache wiegt rund 200 KB; sie lädt nur, wer sie braucht (`ensureLang`), nie steht sie in `MODULES` oder in
  `strings.js`. Scheitert das Laden, läuft das Panel auf Englisch weiter; eine Übersetzung hält nie das Panel, eine Karte oder eine Meldung auf.
- **Neue und geänderte Texte:** Claude übersetzt sie in derselben Lieferung in alle vier Sprachen (Sinn aus Englisch und Deutsch, Fachwörter unten). Fehlt
  einer, erscheint er auf Englisch, und der Test warnt; ein Release scheitert daran nicht. Wer einen englischen Text im Sinn ändert, ändert jede Übersetzung
  mit: eine veraltete Übersetzung bemerkt kein Test.
- **Zahlformen** nur in `strings-<Sprache>.js`: `{count} {count|routine|routines}`, auf Russisch drei Formen (1, 21 | 2 bis 4 | 5 und mehr). In den Meldungen
  und den Texten von Home Assistant gibt es sie nicht: dort neutral formulieren.
- **Französisch:** vor `:` `;` `?` `!` `»` und nach `«` steht ein geschütztes Leerzeichen (U+00A0), sonst reisst das Zeichen am Zeilenende ab
  (Test `-k french_punctuation`).
- **Fertige Satzteile:** `{ago}` heisst schon "il y a 20 min" oder "20 min fa"; der Text darum nie noch einmal "vor" oder "il y a".
- **Platz:** ein Text ragt nie aus seinem Knopf oder dem Bildschirm. Suite `langs-e2e.mjs` vergleicht jede Ansicht mit der deutschen, Computer und Handy;
  Spaltentitel, Reiter und Knöpfe darum kurz halten.
  Die Schrift hängt vom Gerät ab: vor einem Push auch mit `FONT="DejaVu Sans"` prüfen (breiter, wie auf GitHub).
- **Sicherheit:** eine Sprachdatei enthält nur Schlüssel und Text, nie Code; HTML und Platzhalter sind genau die des englischen Textes. Tests in
  `tests/test_translations.py`, auch für Beiträge von aussen (Pull Requests): zuerst den Test laufen lassen, dann erst das Panel damit öffnen.
- **"Danger Zone"** heisst in jeder Sprache so. "Hash" kommt in keiner Sprache vor (es heisst "verschlüsselt gespeichert").
- **Ehrlich bleiben:** kein Muttersprachler hat die vier Sprachen durchgesehen (Französisch stützt sich auf den Beitrag von pascalwillocq, Pull Request 2).
  Die README sagt darum, dass sie optische oder sprachliche Mängel haben können und Korrekturen willkommen sind.

## Fachwörter

| Englisch / Deutsch | fr | it | es | ru |
|---|---|---|---|---|
| alarm system / Alarmanlage | système d’alarme | sistema d'allarme | sistema de alarma | сигнализация |
| arm, armed / scharf | armer, armé | inserire, inserito | armar, armado | поставить на охрану, под охраной |
| disarm, disarmed / deaktivieren | désarmer, désarmé | disinserire, disinserito | desarmar, desarmado | снять с охраны, снято с охраны |
| Home / Anwesend | Maison | In casa | En casa | Дома |
| Away / Abwesend | Absence | Fuori casa | Ausente | Не дома |
| Night / Nacht | Nuit | Notte | Noche | Ночь |
| acknowledge / quittieren | acquitter | riconoscere (Riconosci) | reconocer | подтвердить (тревогу) |
| trigger / auslösen | déclencher | far scattare, scatta | disparar, se dispara | вызвать тревогу, срабатывает |
| entry delay / Eingangsverzögerung | délai d’entrée | ritardo d'ingresso | retardo de entrada | задержка на вход |
| exit delay / Ausgangsverzögerung | délai de sortie | ritardo d'uscita | retardo de salida | задержка на выход |
| silent alarm / stiller Alarm | alarme silencieuse | allarme silenzioso | alarma silenciosa | тихая тревога |
| reception check / Empfangsprüfung | vérification de réception | verifica di ricezione | control de recepción | проверка доставки |
| self-test / Selbsttest | autotest | autotest | autotest | самодиагностика |
| backup / Backup | sauvegarde | backup | copia de seguridad | резервная копия |
| monitoring / Überwachung | surveillance | monitoraggio | supervisión | мониторинг |
| recipient group / Empfängergruppe | groupe de destinataires | gruppo di destinatari | grupo de destinatarios | группа получателей |
| media player / Medienplayer | lecteur multimédia | lettore multimediale | reproductor multimedia | медиаплеер |

Anrede: Französisch "vous", Italienisch "tu", Spanisch "tú", Russisch "вы". Anführungszeichen: Französisch « … », Russisch «…», Italienisch und Spanisch "…".
