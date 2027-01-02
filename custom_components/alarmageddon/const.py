"""Konstanten von Alarmageddon."""

from __future__ import annotations

from typing import Any, Final

DOMAIN: Final = "alarmageddon"

# Modi der Anlage. Seit 0.6.0 alle drei pro Anlage wählbar (Wunsch des Nutzers), mindestens einer; "night" standardmässig aus.
MODE_HOME: Final = "home"
MODE_AWAY: Final = "away"
MODE_NIGHT: Final = "night"
MODES: Final = (MODE_HOME, MODE_AWAY, MODE_NIGHT)

# Daten des Config Entry (beim Anlegen festgelegt)
CONF_NAME: Final = "name"

# Optionen (im Panel änderbar, ein Teil auch im Optionsdialog)
CONF_NIGHT_ENABLED: Final = "night_enabled"
CONF_HOME_ENABLED: Final = "home_enabled"
# "Immer aktiv" als Ganzes ein- oder ausschalten (1.6.0); Standard an. Aus: kein Sensor ist immer aktiv, Werte und Aktionen bleiben erhalten
CONF_ALWAYS_ENABLED: Final = "always_enabled"
# "Überwachung" (1.48.0) als Ganzes ein- oder ausschalten; Standard aus (Entscheid des Nutzers, 2026-11-16). Aus: keine Regel läuft, die Regeln bleiben gespeichert
CONF_MONITOR_ENABLED: Final = "monitor_enabled"
# Nachalarm (1.87.0, Entscheid des Nutzers 2026-11-24): bleibt die Anlage nach einem Alarm im Zustand "Alarm" und sind die Alarmaktionen
# durchgelaufen, startet ein weiterer Sensor sie erneut, höchstens REALARM-Mal je Alarm. Je Anlage, Standard aus und 3.
CONF_REALARM_ENABLED: Final = "realarm_enabled"
CONF_REALARM_COUNT: Final = "realarm_count"
REALARM_COUNT_DEFAULT: Final = 3
REALARM_COUNT_RANGE: Final = (1, 10)
# Nachalarm pro Modus (1.89.0, Wunsch des Nutzers 2026-11-25): Schalter "Einstellungen pro Modus" wie bei den Zeiten, Standard aus. An: je Auslöser des
# Alarms (Anwesend, Abwesend, Nacht, "Immer aktiv", Entscheid des Nutzers: eigener Reiter wie bei den Aktionen) ein eigener Nachalarm
# {"enabled": bool, "count": int}; fehlt einer, gilt der gemeinsame
CONF_REALARM_PER_MODE: Final = "realarm_per_mode"
CONF_REALARM_SCOPES: Final = "realarm_scopes"


def _realarm_number(value: Any) -> int:
    if not isinstance(value, int) or isinstance(value, bool):
        return REALARM_COUNT_DEFAULT
    return max(REALARM_COUNT_RANGE[0], min(REALARM_COUNT_RANGE[1], value))


def realarm_count(options: Any) -> int:
    """Höchstzahl der Nachalarme je Alarm aus den Optionen einer Anlage, immer im erlaubten Bereich (auch bei einem beschädigten Wert)."""
    return _realarm_number(options.get(CONF_REALARM_COUNT, REALARM_COUNT_DEFAULT) if hasattr(options, "get") else REALARM_COUNT_DEFAULT)


def realarm_scope(options: Any, scope: str) -> tuple[bool, int]:
    """Eigener Nachalarm eines Auslösers (an, Höchstzahl); fehlt er oder ist er beschädigt, der gemeinsame."""
    scopes = options.get(CONF_REALARM_SCOPES) if hasattr(options, "get") else None
    own = scopes.get(scope) if isinstance(scopes, dict) else None
    if isinstance(own, dict):
        return own.get("enabled") is True, _realarm_number(own.get("count", REALARM_COUNT_DEFAULT))
    return bool(options.get(CONF_REALARM_ENABLED, False)) if hasattr(options, "get") else False, realarm_count(options)


def realarm_for(options: Any, trigger: str | None) -> tuple[bool, int]:
    """Wirksamer Nachalarm für den Auslöser eines Alarms: mit "Einstellungen pro Modus" der eigene, sonst der gemeinsame."""
    if hasattr(options, "get") and options.get(CONF_REALARM_PER_MODE) is True and trigger:
        return realarm_scope(options, trigger)
    return bool(options.get(CONF_REALARM_ENABLED, False)) if hasattr(options, "get") else False, realarm_count(options)
CONF_ACCENT: Final = "accent"  # Akzentfarbe der Anlage im Panel (1.75.0, Wunsch des Nutzers 2026-11-21)
# Auswahl wie im Device Panel; "ha" folgt der Farbe des Home-Assistant-Themes. Die Werte (Farben) stehen im Panel (panel/common.js ACCENTS)
ACCENTS: Final = ("ha", "sky", "ocean", "teal", "indigo", "pink", "green")
# Seit 1.136.0 (Entscheid des Nutzers 2026-12-04): Orange und Rot gehören allein Wartung, Störung und Alarm, Graphit wäre wie "ruhig" oder "nicht
# erreichbar"; die Bewegung auf dem Plan nimmt die Akzentfarbe. Eine Anlage oder ein Backup mit einer dieser Farben bekommt die Farbe des Themes ("ha").
RETIRED_ACCENTS: Final = ("orange", "red", "graphite")
# Messwert-Sensoren der Anlage (Liste in der Konfiguration, ohne Zone, Modus oder Eingangsverzögerung); der Alarm sieht sie nie
CONF_MONITOR_SENSORS: Final = "monitor_sensors"
# Schlösser (seit 1.149.0, Entscheid des Nutzers 2026-12-05): reine Anzeige. Eigene Liste, nie in Zonen oder all_sensors(), nie ein Auslöser,
# und Alarmageddon ruft nie einen Dienst eines Schlosses auf (nur lesen)
CONF_LOCKS: Final = "locks"
# Dashboard-Karte "Plan" (1.151.0, Wunsch und Entscheid des Nutzers 2026-12-05): zeigt den Plan dieser Anlage auf dem Dashboard auch Benutzern ohne
# Administratorrechte (Wand-Tablet). Standard aus; nur `True` schaltet ein. Ohne den Schalter sehen den Plan und seine Bilder nur Administratoren.
CONF_PLAN_CARD: Final = "plan_card"
# Kameras (2.48.0, Issue 6, Entscheide des Nutzers 2027-01-01, Mockup kameras-v1): welche Kamera zu welchen Sensoren gehört (`all` = zu jedem) und die
# Einstellungen der Anlage. Die Werte sind feste Stufen (das Panel bietet genau diese an), nie eine freie Zahl. Siehe cameras.py.
CONF_CAMERAS: Final = "cameras"
CONF_CAMERA_SETTINGS: Final = "camera_settings"
CAMERA_RE: Final = r"^camera\.[a-z0-9_]{1,200}\Z"
MAX_CAMERAS: Final = 20
CAMERA_CHOICES: Final = {
    "every": (0.25, 0.5, 1, 2, 5, 10), "past_seconds": (0, 10, 30, 60, 120, 180, 300), "seconds": (30, 60, 120, 300, 600), "keep_days": (7, 14, 30, 90, 365),
    "max_mb": (250, 500, 1024, 2048, 5120, 10240),
    "check_minutes": (15, 30, 60, 180, 360, 720, 1440), "fails": (1, 2, 3, 5, 10),
}
# "past": PastVision speichert jeden Alarm (bis 2.49.0 mit eigenem Schalter "save"). "keep_entry" (2.57.0, Wunsch und Entscheid des Nutzers 2027-01-02): der Film
# bleibt auch, wenn während der Eingangsverzögerung rechtzeitig deaktiviert wird; Standard aus, weil so jedes Heimkommen gespeichert wird
# "video" (2.59.0, Entscheid des Nutzers 2027-01-02): der Film ist ein echtes Video, unverändert mitgeschnitten; aus: Einzelbilder wie bis 2.58.0
CAMERA_SWITCHES: Final = ("from_entry", "keep_entry", "check", "past", "past_always", "video")
DEFAULT_CAMERA_SETTINGS: Final = {
    "every": 1, "seconds": 120, "keep_days": 30, "max_mb": 500, "from_entry": True, "keep_entry": False,
    "check": True, "check_minutes": 60, "fails": 3, "past": True, "past_always": True, "past_seconds": 30, "video": True,
}
# Aktion "Kamerabilder ans Handy" (2.51.0, Vorgabe des Nutzers 2027-01-01; bis 2.50.0 eine Einstellung der Kameras): Schritt `camera` in jeder Liste der
# Aktionen. Auch hier feste Stufen; 10 Bilder alle 30 Sekunden sind das Ende, danach ist der Schritt fertig
CAMERA_STEP_IMAGES: Final = (1, 3, 5, 10)
CAMERA_STEP_GAPS: Final = (3, 5, 10, 30)  # Sekunden zwischen zwei Bildern
DATA_CAMERA_HOLDS: Final = f"{DOMAIN}_camera_holds"  # festgehaltene Ausschnitte des Live-Bilds (camera_hold.py)
DATA_CAMERA_FFMPEG: Final = f"{DOMAIN}_camera_ffmpeg"  # je ffmpeg: kann es jedem Bild seine Zeit mitgeben (camera_fetch.py)
DATA_CAMERA_JOBS: Final = f"{DOMAIN}_camera_jobs"  # Bilder, die gerade aus einem Film gerechnet werden (camera_tape.FilmJobs)
DATA_CAMERA_IMAGES: Final = f"{DOMAIN}_camera_images"  # die Bilder aller Anlagen (camera_store.py)
DATA_CAMERA_STATUS: Final = f"{DOMAIN}_camera_status"  # Stand der Prüfung je Anlage, übersteht das Neuladen
CAMERAS_STORE_KEY: Final = f"{DOMAIN}.cameras"  # + ".<entry_id>": derselbe Stand, übersteht den Neustart
CAMERA_IMAGES_DIR: Final = "alarmageddon_cameras"  # Ordner in der Konfiguration, nie unter /local
CAMERA_IMAGE_URL: Final = "/api/alarmageddon/camera_image"
CAMERA_LAST_URL: Final = "/api/alarmageddon/camera_last"
CAMERA_PUSH_URL: Final = "/api/alarmageddon/camera_push"
CAMERA_LIVE_URL: Final = "/api/alarmageddon/camera_live"
CAMERA_HELD_URL: Final = "/api/alarmageddon/camera_held"
CAMERA_FILM_URL: Final = "/api/alarmageddon/camera_film"  # der Film eines Alarms als Videodatei (camera_store.CameraFilmView)
CAMERA_HELD_KEEP: Final = 600  # Sekunden ohne Zugriff, nach denen festgehaltene Bilder wegfallen (camera_hold.py)
CAMERA_HELD_MAX: Final = 3  # so viele festgehaltene Ausschnitte zugleich
CAMERA_CLIP_TIMEOUT: Final = 180  # Sekunden, die das Umwandeln in einen Film höchstens braucht
CAMERA_TIMEOUT: Final = 10  # Sekunden, die ein Bild höchstens braucht
CAMERA_IMAGE_MAX: Final = 8 * 1024 * 1024  # grösser nimmt die Integration kein Bild an (die Companion App nimmt höchstens 10 MB)
CAMERA_FREE_MIN: Final = 500 * 1024 * 1024  # so viel Platz bleibt auf dem Datenträger immer frei
CAMERA_MEMORY_MAX: Final = 128 * 1024 * 1024  # Bilder der Eingangsverzögerung (nur im Speicher, bis der Alarm auslöst), dazu die von PastVision (ring_total)
CAMERA_LAST_MAX: Final = 2 * 1024 * 1024  # letztes Bild je Kamera für die Anzeige "kein Bild", nur im Speicher
CAMERA_PUSH_VALID: Final = 3600  # Sekunden, die das Bild einer Meldung abrufbar bleibt
CAMERA_PUSH_MAX: Final = 60  # so viele Bilder von Meldungen höchstens zugleich
CAMERA_URL_VALID: Final = 3600  # Sekunden, die die Adressen der Bilder im Protokoll gelten
# PastVision (past_vision.py): die letzten Sekunden jeder Kamera, nur im Arbeitsspeicher
DATA_PAST_VISION: Final = f"{DOMAIN}_past_vision"
CAMERA_RING_MAX: Final = 192 * 1024 * 1024  # Bilder je Kamera (gemessen an 1080p: 80 KB am Tag, nachts mit Rauschen bis 340 KB; 5 Minuten zu 0.5 s sind 600 Bilder, zu 0.25 s (seit 2.58.0) 1200: dann sinkt die Bildqualität früher)
CAMERA_RING_TOTAL: Final = 256 * 1024 * 1024  # dasselbe für alle Kameras zusammen, nie mehr als ein Achtel des Arbeitsspeichers (camera_store.ring_total)
CAMERA_LINGER: Final = 5  # Sekunden, die ein Rad ohne Anmeldung noch dreht (Neuladen einer Anlage)
CAMERA_RETRY_MAX: Final = 60  # Sekunden: höchstens so lange Pause, solange eine Kamera kein Bild liefert
CAMERA_OFF_RETRY: Final = 5  # Sekunden: so oft sieht das Rad nach, ob eine ausgeschaltete Kamera wieder an ist (fragt nur Home Assistant)
CAMERA_FILM_START: Final = 15  # Sekunden bis zum ersten Bild eines Videostroms
CAMERA_FILM_STALL: Final = 6  # Sekunden ohne Bild, nach denen ein laufender Videostrom als abgerissen gilt (bei langsamem Takt drei Takte)
CAMERA_FILM_HEALTHY: Final = 30  # Sekunden: eine Verbindung, die so lange hielt, verbindet nach einem Abriss sofort neu
CAMERA_SWAP_RETRY: Final = 300  # Sekunden, bis ein gescheiterter nahtloser Wechsel der Verbindung wieder versucht wird
CAMERA_FILM_WIDTH: Final = 1920  # breiter legt der Film kein Bild ab
CAMERA_FILM_QUALITY: Final = (5, 14)  # Kompression der Bilder (ffmpeg `-q:v`): so gut wie möglich, so stark wie nötig, damit der eingestellte Takt in den Speicher passt
CAMERA_FILM_BETTER: Final = 600  # Sekunden, die mindestens vergehen, bevor ein Film für bessere Bilder neu beginnt (das kostet einen Moment)
CAMERA_FILM_RETRY: Final = 600  # Sekunden ohne Film, wenn er mehrmals kein Bild brachte
# Mitschnitt (2.59.0, camera_tape.py): das Video der Kamera unverändert, ohne Dekodieren
CAMERA_TAPE_RETRY: Final = 6 * 3600  # Sekunden ohne Mitschnitt, wenn er für diese Kamera nicht geht (kein Vollbild, ein Format, das kein Browser abspielt)
CAMERA_TAPE_GOP: Final = 8.0  # Sekunden: kommen die Vollbilder seltener, bleibt es beim bisherigen Weg (Kacheln, Prüfung und Meldung leben von ihnen)
CAMERA_TAPE_GOP_BYTES: Final = 48 * 1024 * 1024  # grösser ist keine Bildgruppe einer Kamera
CAMERA_TAPE_KEY_EVERY: Final = 0.9  # Sekunden: öfter wird aus einem Vollbild kein JPEG
# ... und solange nur PastVision bereitsteht, genügt eines alle so viele Sekunden: niemand sieht die Bilder, und jedes kostet Rechenzeit (gemessen bei 2K in
# H.265: rund 150 ms). Im Alarm, fürs Live-Bild und wenn jemand auf ein Bild wartet (bis CAMERA_TAPE_KEY_HURRY Sekunden danach), aus jedem Vollbild
CAMERA_TAPE_KEY_IDLE: Final = 10.0
CAMERA_TAPE_KEY_HURRY: Final = 15.0
CAMERA_TAPE_KEY_FAILS: Final = 5  # so viele Vollbilder hintereinander ohne JPEG: der Mitschnitt taugt für diese Kamera nicht
CAMERA_TAPE_SEGMENT: Final = 20  # Sekunden Video, ab denen während der Aufnahme schon ein Stück des Films fertig gemacht wird
CAMERA_VIEW_EVERY: Final = 1.0  # Takt des offenen Live-Bilds
CAMERA_LIVE_AGE: Final = 3  # Sekunden: älter zeigt das Panel kein Bild als neu an
CAMERA_VIEW_KEEP: Final = 12  # Sekunden nach der letzten Anfrage, die das Rad für das Live-Bild noch dreht
CAMERA_CHECK_TICK: Final = 60  # Sekunden: so oft sieht die Überwachung nach, welche Kamera fällig ist
CAMERA_CHECK_START: Final = 300  # Sekunden nach dem Start von Home Assistant: die Kameras verbinden sich erst
LOCK_RE: Final = r"^lock\.[a-z0-9_]{1,200}\Z"
MAX_LOCKS: Final = 50
# Zustände eines Schlosses, die als "nicht verriegelt" gelten (für Verlauf und "seit" wie ein offener Sensor); "locked" ist der ruhige Zustand
LOCK_OPEN_STATES: Final = ("unlocked", "open", "opening", "unlocking", "locking", "jammed")
CONF_AWAY_ENABLED: Final = "away_enabled"
CONF_ZONE_PREFIX: Final = "zone_"  # zone_home, zone_away, zone_night: Liste von Entitäten
CONF_SENSORS: Final = "sensors"  # vom Nutzer für diese Anlage ausgewählte Sensoren (Liste im Panel); Zonen und eigene Werte zählen immer dazu
CONF_ENTRY_SENSORS: Final = "entry_sensors"  # Sensoren mit Eingangsverzögerung, alle anderen lösen sofort aus
CONF_EXIT_DELAY_PREFIX: Final = "exit_delay_"  # exit_delay_home usw., Sekunden
CONF_ENTRY_DELAY: Final = "entry_delay"
CONF_TRIGGER_TIME: Final = "trigger_time"  # frühere Alarmdauer, seit 0.25.0 ohne Wirkung
CONF_OPEN_SENSORS: Final = "open_sensors"  # Verhalten bei offenem Sensor beim Scharfschalten
CONF_CODE_ARM_REQUIRED: Final = "code_arm_required"
# Quittieren verlangt den Code (1.34.0): nur wirksam mit einem Code; Standard aus (Quittieren schaltet nichts ab)
CONF_CODE_ACK_REQUIRED: Final = "code_ack_required"
# Moduswechsel im scharfen Zustand und in der Ausgangsverzögerung verlangt den Code (1.87.0 immer, einstellbar seit 1.88.0, Wunsch des
# Nutzers 2026-11-24). Standard an, auch ohne gespeicherten Wert; nur wirksam mit einem Code. Aus: wie bis 1.86.x ("Code zum Scharfschalten")
CONF_CODE_MODE_REQUIRED: Final = "code_mode_required"
# Hauptcode bis 1.89.x (ein Code der Anlage ohne Person, aus der Einrichtung und dem Optionsdialog). Seit 1.90.0 (Entscheid des Nutzers
# 2026-11-25: "Abschaffen") nur noch gelesen, um ihn beim Laden einmal in einen Code pro Person zu übertragen (__init__._migrate_main_code)
CONF_CODE_HASH: Final = "code_hash"
CONF_CODE_SALT: Final = "code_salt"
# Name des übertragenen Hauptcodes (Sprache von Home Assistant beim Übertragen; danach ein Name wie jeder andere)
MAIN_CODE_NAME: Final = {"de": "Hauptcode", "en": "Main code"}
# Codes, je einer Person zugeordnet (0.5.0): [{"id", "name", "user_id", "hash", "salt"}]. Seit 1.90.0 die einzigen Codes einer Anlage
CONF_CODES: Final = "codes"
MAX_CODES: Final = 20

OPEN_BLOCK: Final = "block"
OPEN_BYPASS: Final = "bypass"
OPEN_SENSOR_MODES: Final = (OPEN_BLOCK, OPEN_BYPASS)

DEFAULT_EXIT_DELAY: Final = {MODE_HOME: 0, MODE_AWAY: 60, MODE_NIGHT: 0}
DEFAULT_ENTRY_DELAY: Final = 30
MAX_DELAY: Final = 3600

# Code: 4 bis 8 Ziffern wie bei üblichen Bedienteilen
CODE_PATTERN: Final = r"^\d{4,8}$"
CODE_HASH_ITERATIONS: Final = 120_000
# Schutz gegen Durchprobieren: nach so vielen falschen Codes ist die Eingabe gesperrt
CODE_MAX_ATTEMPTS: Final = 5
CODE_LOCKOUT_SECONDS: Final = 60
# Sperre nach falschen Codes steigt mit jeder weiteren Sperre (1.87.0, Entscheid des Nutzers 2026-11-24): 60 s, 2, 4, 8, 15 Minuten. Ein richtiger
# Code setzt zurück. Zähler und Sperre stehen im gespeicherten Zustand (überstehen Neuladen und Neustart).
CODE_LOCKOUT_STEPS: Final = (CODE_LOCKOUT_SECONDS, 120, 240, 480, 900)

MANUFACTURER: Final = "Alarmageddon"

# Panel (seit 2.0.0 ein eigenes Panel, vor Home Assistant 2026.9 das eingebaute iframe-Panel, siehe panel.py)
PANEL_VERSION: Final = 639  # Cache-Buster: bei jeder Änderung unter panel/ erhöhen
PANEL_URL_PATH: Final = "alarmageddon"
PANEL_STATIC_URL_PATH: Final = "/alarmageddon_panel"
PANEL_DIR: Final = "panel"
PANEL_HTML_FILE: Final = "panel.html"
# Eigenes Panel (seit 2.0.0): Modul, das Home Assistant im iframe des Panels lädt, und der Name des Elements
PANEL_ENTRY_FILE: Final = "entry.js"
PANEL_ELEMENT: Final = "alarmageddon-panel"
PANEL_TITLE: Final = "Alarmageddon"
PANEL_ICON: Final = "mdi:shield-home"
DATA_CARDS: Final = f"{DOMAIN}_cards"
DATA_PANEL: Final = f"{DOMAIN}_panel_registered"
DATA_PANEL_LOCK: Final = "alarmageddon_panel_lock"
DATA_STATIC: Final = f"{DOMAIN}_static_registered"

# Ereignisprotokoll pro Anlage (Übersicht "Letzte Ereignisse")
EVENTS_STORE_KEY: Final = f"{DOMAIN}.events"
# Zustand der Anlage in eigener Ablage (1.58.0): sofort geschrieben, übersteht auch Absturz und Stromausfall (controller._save_state)
STATE_STORE_KEY: Final = f"{DOMAIN}.state"
# Aufbewahrung (1.13.0, Wunsch des Nutzers): Ereignisse und Alarme ein Jahr; ältere werden verworfen. Die Anzahl ist nur noch eine
# Obergrenze, damit die Ablage nicht unbegrenzt wächst (vorher 1000 Ereignisse und 30 Alarme je Anlage, ohne Blick auf das Alter).
KEEP_DAYS: Final = 365
EVENTS_KEEP: Final = 5000  # Obergrenze der Ereignisse je Anlage (Protokoll mit Zeitraum und Export)
RECORDINGS_STORE_KEY: Final = f"{DOMAIN}.recordings"
# Der laufende Alarm in eigener Ablage (1.141.0): im Alarm wird alle 2 Sekunden nur er geschrieben, nie alle Alarme der Anlage (bis 200, je mit
# Abbild des Plans). Abgeschlossene Alarme stehen in RECORDINGS_STORE_KEY, wie bisher.
RECORDING_OPEN_STORE_KEY: Final = f"{DOMAIN}.recording_open"
RECORDING_SAVE_DELAY: Final = 2  # Sekunden: so spät steht ein neuer Eintrag eines Alarms höchstens auf der Platte
RECORDINGS_KEEP: Final = 200  # Obergrenze der Alarme je Anlage
RECORDINGS_ENTRIES_KEEP: Final = 300  # Einträge je Alarm
# Wiedergabe auf dem Plan (1.121.0): je Alarm ein Abbild des Plans und die Zustände der Sensoren kurz vor dem Auslöser (aus dem Verlauf von Home Assistant)
RECORDING_PLAN_MAX: Final = 200_000  # Zeichen des Abbilds als JSON; ein grösserer Plan wird nicht abgelegt (die Wiedergabe nimmt dann den heutigen)
RECORDING_PRE_SECONDS: Final = 60  # Vorlauf vor dem Beginn des Alarms
RECORDING_PRE_MAX: Final = 200  # Einträge des Vorlaufs je Alarm
RECORDING_PRE_DELAY: Final = 10  # Sekunden bis zum Lesen: der Recorder schreibt in Abständen, die letzten Wechsel stehen sonst noch nicht im Verlauf
RECORDING_PRE_TIMEOUT: Final = 30  # so lange darf das Lesen des Verlaufs höchstens dauern
# Protokoll und Alarme im Backup (1.121.0): Texte und Verschachtelung eines Eintrags sind begrenzt
LOG_BACKUP_TEXT_MAX: Final = 300

# Messwert-Sensoren, die das Panel für die Überwachung anbietet (Geräteklassen von sensor, 1.48.0)
MEASURE_CLASSES: Final = (
    "temperature", "humidity", "carbon_dioxide", "pressure", "illuminance", "pm25", "pm10", "aqi", "volatile_organic_compounds",
)

# Sensoren, die das Panel als Kandidaten für Zonen anbietet (Geräteklassen von binary_sensor)
SENSOR_CLASSES: Final = (
    "door", "window", "opening", "garage_door", "motion", "occupancy", "presence",
    "smoke", "gas", "moisture", "vibration", "tamper", "safety", "sound", "carbon_monoxide",
    "glass_break", "heat", "lock", "moving",  # glass_break neu seit HA 2026.10
)

# Optionen pro Sensor (0.3.0). Gespeichert nur als eigene Werte in den Optionen der Anlage (CONF_SENSOR_OPTIONS),
# sonst gilt die Voreinstellung der Sensorart (globale Einstellungen).
CONF_SENSOR_OPTIONS: Final = "sensor_options"
OPT_ALWAYS: Final = "always"  # löst auch unscharf aus (Rauch, Wasser, Gas)
OPT_OPEN_OK: Final = "open_ok"  # darf beim Scharfschalten offen sein
# Umgehen (0.32.0 bis 1.91.x): ist der Sensor beim Scharfschalten offen und darf nicht offen sein, wurde er bis zum Deaktivieren übergangen.
# Seit 1.92.0 gestrichen (Entscheid des Nutzers 2026-11-26): gespeicherte Werte werden beim Laden zu "darf offen sein" (settings.fold_bypass);
# der Schlüssel bleibt nur dafür und für Backups älterer Versionen. Übergangen wird ein offener Sensor nur noch mit "Trotzdem scharf schalten".
OPT_BYPASS: Final = "bypass"
# Einstellungen pro Sensor je Modus (0.32.0): Schalter CONF_PER_MODE_SENSORS; dann gelten CONF_SENSOR_MODES[modus][sensor][option] vor den
# Werten für alle Modi (CONF_SENSOR_OPTIONS) und der Voreinstellung der Sensorart.
# Zeiten und Verhalten der Anlage je Modus (0.34.0): Schalter nur für die Anzeige im Panel (aus: ein Satz Werte für alle Modi, ein: je Modus);
# die Engine liest die Werte je Modus wie bisher
CONF_PER_MODE_SETTINGS: Final = "per_mode_settings"
CONF_PER_MODE_SENSORS: Final = "per_mode_sensors"
CONF_SENSOR_MODES: Final = "sensor_modes"
OPT_ARM_ON_CLOSE: Final = "arm_on_close"  # Schliessen während der Ausgangsverzögerung schaltet sofort scharf
OPT_OFFLINE_ALARM: Final = "offline_alarm"  # nicht erreichbar im scharfen Zustand löst aus
# Muss beim Scharfschalten erreichbar sein (1.87.0, Entscheid des Nutzers 2026-11-24, Code-Review M4): ein nicht erreichbarer Sensor verhindert dann
# das Scharfschalten wie ein offener (ohne die Option nicht: er wird überwacht, sobald er sich meldet). Voreingestellt für Tür, Fenster, Bewegung.
OPT_REACHABLE: Final = "reachable"
# Löst im scharfen Zustand erst aus, wenn ein zweiter Sensor innerhalb des Zeitfensters anspricht (gegen Fehlalarm
# durch Haustiere, Sonnenlicht). Nie voreingestellt: im Zweifel alarmieren (0.5.0)
OPT_CONFIRM: Final = "confirm"
# Stiller Alarm (0.9.0, früher "Nur melden"): Spricht der Sensor an, gibt es eine Meldung (Art "Stiller Alarm", standardmässig kritisch), aber nie einen Alarm.
# Für Sensoren, die oft ohne Einbruch ansprechen (Haustier, Sonnenlicht, Batterie zur Neige). Nie voreingestellt.
OPT_REPORT_ONLY: Final = "report_only"
REPORT_THROTTLE: Final = 60  # höchstens eine Meldung pro Sensor und Minute
# Weiterer Sensor im Zustand "Alarm" (1.87.0, Code-Review H2): Protokoll und Meldung höchstens einmal je Sensor in dieser Zeit (Sekunden)
ALARM_AGAIN_THROTTLE: Final = 300
# "Scharfschalten nicht möglich" (2.40.0): Meldung und Protokoll für denselben Modus und dieselben Sensoren höchstens einmal in dieser Zeit (Sekunden)
ARM_FAILED_THROTTLE: Final = 60
# Darüber hinaus sofort beantwortet (ein Tipp auf den Knopf der Meldung, der erste Fehlschlag nach einem Scharfschalten): höchstens so viele in so vielen
# Sekunden, sonst hebelte eine Schleife über den Knopf die Drossel aus
ARM_FAILED_EXTRA: Final = 5
ARM_FAILED_EXTRA_WINDOW: Final = 600
# Meldung "Sensor im scharfen Zustand nicht erreichbar" (1.87.0, Code-Review M6): je Sensor höchstens einmal in dieser Zeit (Sekunden); das
# Protokoll bleibt vollständig. Ein flatternder Sensor löste bis 1.86.x bei jedem Abriss eine kritische Meldung aus.
OFFLINE_NOTIFY_GAP: Final = 600
# Ein Sensor, der im überwachten Zustand zu war, ausfiel und offen zurückkommt, zählt als Öffnen (1.87.0, Entscheid des Nutzers 2026-11-24), wenn er
# nach dieser Zeit (Sekunden) noch offen ist: manche Geräte melden beim Wiederverbinden kurz einen falschen Zustand
RETURN_CONFIRM: Final = 2
# Zustand der Sensoren beim Neuladen einer Anlage (1.87.0, Code-Review M1): was sich zwischen Entladen und Laden geändert hat, wertet die neue
# Instanz aus. Älter als diese Zeit (Sekunden): verworfen.
DATA_SENSOR_HANDOVER: Final = f"{DOMAIN}_sensor_handover"
# Ablage des Zustands je Anlage, über das Neuladen hinweg dieselbe (1.87.0, controller.state_store)
DATA_STATE_STORES: Final = f"{DOMAIN}_state_stores"
SENSOR_HANDOVER_MAX_AGE: Final = 120
# Eigene Eingangsverzögerung eines Sensors in Sekunden (1.1.0): ein Wert, kein Schalter, darum nicht in SENSOR_OPTIONS.
# Fehlt er, gilt die Eingangsverzögerung der Anlage für den Modus.
OPT_ENTRY_DELAY: Final = "entry_delay"
# Schalter "Eingangsverzögerung" je Modus (2.47.1, Issue 5): nur in CONF_SENSOR_MODES, geht dort CONF_ENTRY_SENSORS (dem Wert für alle Modi) vor. Kein
# Teil von SENSOR_OPTIONS: er hat keine Voreinstellung der Sensorart.
OPT_ENTRY: Final = "entry"
# "Scharf in <Modus>: nur <Modus> zählt" (1.4.0 als "Immer aktiv ignorieren", Standard aus; seit 1.7.0 Standard an): ein Schalter,
# aber keine Voreinstellung der Sensorart, darum nicht in SENSOR_OPTIONS. Wirkt nur in Modi, in deren Zone ein immer aktiver Sensor
# steht. An: dort gelten allein Regel und Aktionen des Modus. Aus: "Immer aktiv" gilt zusätzlich (sofort Alarm, beide Abläufe).
OPT_ALWAYS_OFF: Final = "always_off"
SENSOR_OPTIONS: Final = (OPT_ALWAYS, OPT_OPEN_OK, OPT_REACHABLE, OPT_ARM_ON_CLOSE, OPT_OFFLINE_ALARM, OPT_CONFIRM, OPT_REPORT_ONLY)
CONF_CONFIRM_WINDOW: Final = "confirm_window"
# Einstellungen je Modus (0.10.0): Schlüssel "<name>_<modus>" (entry_delay_away …), "always" für Alarme durch immer aktive Sensoren
# bei deaktivierter Anlage (nur Alarmdauer). Fehlt der Wert, gilt der alte gemeinsame Schlüssel ohne Modus, dann die Grundeinstellung.
SCOPE_ALWAYS: Final = "always"
DEFAULT_CONFIRM_WINDOW: Final = 60
MAX_CONFIRM_WINDOW: Final = 600
# Zeit nach dem Schliessen, bevor "scharf, sobald geschlossen" greift: eine zufallende Tür prellt (wie Alarmo: Kontakt-Prellen)
ARM_ON_CLOSE_SETTLE: Final = 3

# Sensorarten (aus der Geräteklasse) und ihre Voreinstellungen
TYPE_DOOR: Final = "door"
TYPE_WINDOW: Final = "window"
TYPE_MOTION: Final = "motion"
TYPE_ENVIRONMENT: Final = "environment"
TYPE_TAMPER: Final = "tamper"
TYPE_OTHER: Final = "other"
SENSOR_TYPES: Final = (TYPE_DOOR, TYPE_WINDOW, TYPE_MOTION, TYPE_ENVIRONMENT, TYPE_TAMPER, TYPE_OTHER)
DEVICE_CLASS_TYPE: Final = {
    "door": TYPE_DOOR, "garage_door": TYPE_DOOR, "opening": TYPE_DOOR, "lock": TYPE_DOOR,
    "window": TYPE_WINDOW,
    "motion": TYPE_MOTION, "occupancy": TYPE_MOTION, "presence": TYPE_MOTION, "moving": TYPE_MOTION,
    "smoke": TYPE_ENVIRONMENT, "gas": TYPE_ENVIRONMENT, "moisture": TYPE_ENVIRONMENT, "carbon_monoxide": TYPE_ENVIRONMENT,
    "heat": TYPE_ENVIRONMENT,
    "glass_break": TYPE_TAMPER, "vibration": TYPE_TAMPER, "tamper": TYPE_TAMPER, "sound": TYPE_TAMPER, "safety": TYPE_TAMPER,
}
# Vorschlag aus dem Mockup 0.3.0 (angelehnt an Alarmo; Eingangsverzögerung bewusst nie voreingestellt)
DEFAULT_PRESETS: Final = {
    TYPE_DOOR: [OPT_REACHABLE, OPT_ARM_ON_CLOSE],
    TYPE_WINDOW: [OPT_REACHABLE],
    TYPE_MOTION: [OPT_OPEN_OK, OPT_REACHABLE],
    TYPE_ENVIRONMENT: [OPT_ALWAYS],
    TYPE_TAMPER: [OPT_OFFLINE_ALARM],
    TYPE_OTHER: [],
}

# Globale Einstellungen (für alle Anlagen gleich)
SETTINGS_STORE_KEY: Final = f"{DOMAIN}.settings"
# Einrichtungsassistent (1.69.0, Wunsch und Entscheide des Nutzers 2026-11-19, 20:43 und 21:05; Mockups einrichtungsassistent-v1): je Anlage ein Zustand
# in den globalen Einstellungen (nicht in den Optionen: sonst lüde die Anlage bei jedem Schritt neu; nicht im Backup: Zustand der Oberfläche).
# "open": erscheint beim Öffnen des Panels; "later": ab dem Datum "until" (Ortszeit von Home Assistant) wieder; "hidden": nur noch von Hand;
# "done": abgeschlossen. "step": wo es weitergeht (Wunsch 21:05: "genau an der Stelle"). Eine Anlage ohne Eintrag ist neu, also "open";
# beim Update auf 1.69.0 bekommen die bestehenden Anlagen "done" (settings.async_load), neue Anlagen aus einem Backup ebenfalls.
WIZARD_STEPS: Final = ("welcome", "modes", "sensors", "presets", "zones", "code", "notify", "actions", "monitor", "done")
WIZARD_STATES: Final = ("open", "later", "hidden", "done")
WIZARD_ACTIONS: Final = ("start", "step", "later", "hide", "done")
DATA_SETTINGS: Final = f"{DOMAIN}_settings"
# Sprache von Panel, Karten und Meldungen (2.42.0, Wunsch des Nutzers 2026-12-24): "auto" folgt Home Assistant (Standard), sonst fest für alle
LANGUAGE_AUTO: Final = "auto"
LANGUAGES: Final = (LANGUAGE_AUTO, "de", "en", "es", "fr", "it", "ru")
SIGNAL_LANGUAGE: Final = f"{DOMAIN}_language"
DATA_SETTINGS_LOCK: Final = f"{DOMAIN}_settings_lock"

# Benachrichtigungen (global). Empfänger als Dienste "notify.<name>", getrennt für Alarm und Wartung. Seit 0.9.0 je Meldungsart:
# an/aus, kritisch ja/nein, Lautstärke (iOS). Die Art gehört zu einer Gruppe, deren Empfänger sie bekommt.
NOTIFY_TYPES: Final = {
    "triggered": "alarm", "pending": "alarm", "armed": "alarm", "disarmed": "alarm", "arm_failed": "alarm",
    "sensor_offline": "alarm", "sensor_report": "alarm",
    # 1.87.0 (Code-Review H2 und M2): weiterer Sensor im Zustand "Alarm", Sperre nach falschen Codes
    "alarm_again": "alarm", "code_locked": "alarm",
    "battery_low": "maintenance", "sensor_unavailable": "maintenance",
    # Selbsttest (1.65.0): eine Meldung je neuem Befund, wie Batterie und Ausfall (selftest.py)
    "selftest": "maintenance",
    # HealthCheck-Dienst antwortet nicht (seit 1.69.0 eine Wartungsmeldung wie der Selbsttest, Wunsch des Nutzers 2026-11-19, 22:16/22:17;
    # in 1.68.0 zwei feste Meldungen mit eigenem Text unter "healthcheck"): healthcheck.py
    "healthcheck": "maintenance",
    # Empfangsprüfung (1.102.0, Wunsch des Nutzers 2026-11-29): eigene Wartungsmeldung für Geräte, die nicht bestätigt haben (selftest.py `_report`)
    "delivery": "maintenance",
    # Kameras (2.48.0): eine Kamera liefert nach der eingestellten Zahl Prüfungen kein Bild (cameras.py findet es, selftest.py `_report` meldet es)
    "camera": "maintenance",
}
# Standard je Art: (an, kritisch). Im Zweifel melden: Alarm und Ausfall eines Sensors im scharfen Zustand sind kritisch.
NOTIFY_TYPE_DEFAULTS: Final = {
    "triggered": (True, True), "pending": (False, False), "armed": (False, False), "disarmed": (False, False),
    "arm_failed": (True, False), "sensor_offline": (True, True), "sensor_report": (True, True), "alarm_again": (True, True), "code_locked": (True, False),
    "battery_low": (True, False), "sensor_unavailable": (True, False), "selftest": (True, False), "healthcheck": (True, False), "delivery": (True, False),
    "camera": (True, False),
}
# Meldungsarten, die nur im scharfen Zustand vorkommen und je Modus eigene Werte haben können (0.29.0): Stiller Alarm, Eingangsverzögerung,
# Scharf geschaltet, Sensorausfall im scharfen Zustand. notify["modes"][modus][art] = {enabled, critical, volume}, nur abweichende Werte.
NOTIFY_MODE_KINDS: Final = ("sensor_report", "pending", "armed", "sensor_offline")
# Ausnahmen der Wartungsmeldungen (1.146.0, Ansatz und Entscheide des Nutzers 2026-12-05, Mockup wartung-ausschluss-v1, Variante B): je Meldung
# eine Liste von Sensoren, für die sie nicht hinausgeht. Nur diese zwei Meldungen (sie nennen einzelne Sensoren), für alle Anlagen und Modi.
NOTIFY_EXCLUDE_KINDS: Final = ("battery_low", "sensor_unavailable")
MAX_NOTIFY_EXCLUDE: Final = 500
DEFAULT_NOTIFY: Final = {
    # Schalter "Einstellungen pro Modus" (0.34.0): nur wenn er an ist, gelten die eigenen Werte je Modus
    "per_mode": False,
    "modes": {},
    "alarm_targets": [],
    "maintenance_targets": [],
    # "targets" je Art (1.5.0): eigene Empfänger statt der Gruppe oben (Alarm oder Wartung); leer = die Gruppe gilt
    "types": {key: {"enabled": on, "critical": critical, "volume": 0.8, "persistent": False, "targets": []} for key, (on, critical) in NOTIFY_TYPE_DEFAULTS.items()},
    # Aktion "Deaktivieren" in der Push-Meldung: standardmässig aus (Sicherheitsregel, wer das Handy hat, kann entschärfen)
    "disarm_action": False,
    # Weitere Knöpfe der Alarmmeldung (0.16.0): "Öffnen" (Panel) standardmässig an, "Alarmton stumm" aus
    "open_action": True,
    "silence_action": False,
    # "Alarm quittieren" (1.2.0): beendet den Alarm, die Anlage bleibt scharf. Standardmässig an: es schaltet nichts ab
    # (anders als "Deaktivieren"), ein neuer Auslöser alarmiert wieder
    "acknowledge_action": True,
    # Knöpfe der Meldung "Scharfschalten nicht möglich" (1.18.0), beide standardmässig an (Entscheid des Nutzers): "Erneut
    # versuchen" und "Trotzdem scharf schalten" (übergeht die offenen Sensoren bis zum Deaktivieren)
    "arm_retry_action": True,
    "arm_force_action": True,
    # Ausnahmen der Wartungsmeldungen (1.146.0): je Meldung die Sensoren, für die sie nicht hinausgeht (und die dafür nicht als Problem zählen)
    "exclude": {kind: [] for kind in NOTIFY_EXCLUDE_KINDS},
    # Wartung (0.5.0): Batterie schwach unter dieser Schwelle (%), nicht erreichbar ab so vielen Minuten
    "battery_threshold": 20,
    "offline_minutes": 60,
    # Batterie schwach erst, wenn sie bei so vielen Prüfungen der Wartung hintereinander unter der Schwelle liegt (1.68.0, Wunsch des Nutzers
    # 2026-11-19, 19:38: eine Meldung "Batterie 1 %" bei 61 %, ein einzelner falscher Wert des Geräts). Ein Wert über der Schwelle beginnt neu.
    "battery_checks": 3,
    # Selbsttest (1.65.0): alle so viele Minuten prüfen (Wunsch des Nutzers: mindestens viermal am Tag, einstellbar); solange eine Anlage scharf
    # ist, im eigenen, meist kürzeren Abstand (Wunsch des Nutzers 2026-11-19: zwei Zeiten, gleiche Spanne). Seit 1.67.0 in Minuten (Wunsch des
    # Nutzers 2026-11-19: etwa alle 5 Minuten bei scharfer Anlage); bis 1.66.x in Stunden ("selftest_hours", "selftest_hours_armed"), beim Laden
    # und beim Zurückholen eines Backups übernommen (settings.valid_notify)
    "selftest_minutes": 360,
    "selftest_minutes_armed": 60,
    # HealthCheck-Dienste (1.68.0, Wunsch des Nutzers 2026-11-19, 18:42/18:43; seit 1.69.0 die Wartungsmeldung "healthcheck", 22:16/22:17):
    # "Dienst antwortet nicht" nach so vielen gescheiterten Aufrufen hintereinander (jeder automatische Aufruf, nie der Testknopf); "Dienst
    # antwortet wieder" beim ersten, der danach klappt, wenn "healthcheck_up" an ist (dieselben Empfänger, nie kritisch).
    "healthcheck_fails": 2,
    "healthcheck_up": True,
}
HEALTHCHECK_NOTIFY_FAILS_RANGE: Final = (1, 10)
BATTERY_THRESHOLD_RANGE: Final = (5, 50)
BATTERY_CHECKS_RANGE: Final = (1, 10)
OFFLINE_MINUTES_RANGE: Final = (5, 1440)
SELFTEST_MINUTES_RANGE: Final = (5, 1440)
# Frühere Schlüssel in Stunden (bis 1.66.x) und ihre Nachfolger in Minuten
SELFTEST_HOURS_KEYS: Final = (("selftest_hours", "selftest_minutes"), ("selftest_hours_armed", "selftest_minutes_armed"))
# Wartung: Prüfung alle 15 Minuten, die erste 5 Minuten nach dem Start (Geräte verbinden sich erst)
MAINTENANCE_STORE_KEY: Final = f"{DOMAIN}.maintenance"
DATA_MAINTENANCE: Final = f"{DOMAIN}_maintenance"
MAINTENANCE_INTERVAL: Final = 15 * 60
MAINTENANCE_START_DELAY: Final = 5 * 60
# Erst wieder melden, wenn die Batterie so viele Prozentpunkte über der Schwelle war (gewechselt)
BATTERY_HYSTERESIS: Final = 5
# Selbsttest (1.65.0, Wunsch des Nutzers 2026-11-18, selftest.py): prüft, ob alles, was die Anlagen brauchen, noch da ist und funktioniert.
# Eine Instanz für alle Anlagen. Prüfung nach dem Start (die Geräte verbinden sich erst), nach jedem Speichern (kurz danach, gesammelt), alle
# "selftest_minutes" Minuten, solange eine Anlage scharf ist alle "selftest_minutes_armed" Minuten (ein Takt schaut alle SELFTEST_TICK Sekunden, ob es
# Zeit ist; nach dem Scharfschalten prüft er also spätestens nach SELFTEST_TICK, wenn die letzte Prüfung länger zurückliegt) und auf Knopfdruck. Ein Gerät gilt erst als nicht
# erreichbar, wenn es das seit SELFTEST_GRACE Sekunden ist (kein Befund bei einem kurzen Funkabriss).
SELFTEST_STORE_KEY: Final = f"{DOMAIN}.selftest"
DATA_SELFTEST: Final = f"{DOMAIN}_selftest"
DATA_SELFTEST_LOCK: Final = f"{DOMAIN}_selftest_lock"
SIGNAL_SELFTEST: Final = f"{DOMAIN}_selftest_updated"
# Ein Lebenszeichen ist gesendet oder ein Dienst kam dazu oder fiel weg (1.72.0): die Statusentität fasst die Dienste für die Dashboard-Karte zusammen
# Halteliste der Alarme für "HealthCheck melden" (1.80.0): Anlage -> Einträge {hid, suffix, repeat, pause}; steht in hass.data, weil die Aktionen beim Neustart vor dem HealthCheck starten
DATA_HEALTHCHECK_HOLDS: Final = "alarmageddon_healthcheck_holds"
SIGNAL_HEALTHCHECK: Final = f"{DOMAIN}_healthcheck_updated"
# Die Benachrichtigungen wurden gespeichert (1.146.0): die Statusentität rechnet neu (Ausnahmen der Wartungsmeldungen, Schwelle der Batterie)
SIGNAL_NOTIFY_SETTINGS: Final = f"{DOMAIN}_notify_settings_updated"
# Seit 1.67.0 jede Minute (vorher 5): der kürzeste Abstand ist 5 Minuten und soll nicht zu 10 werden; der Takt schaut nur, ob es Zeit ist
SELFTEST_TICK: Final = 60
SELFTEST_START_DELAY: Final = 5 * 60
SELFTEST_SOON: Final = 15
SELFTEST_GRACE: Final = 5 * 60
SELFTEST_REPORT_DELAY: Final = 60  # neue Laufzeitbefunde sammeln, bevor die Meldung hinausgeht
SELFTEST_MAX_INCIDENTS: Final = 50  # Laufzeitbefunde insgesamt; der älteste fällt weg
SELFTEST_MAX_PLACES: Final = 10  # Fundstellen je Befund
# Aktion "HealthCheck melden" (1.77.0, Wunsch des Nutzers 2026-11-22): Schritt `healthcheck` {check_id, suffix} in jeder Liste der Aktionen (nicht in der
# Überwachung): ruft die URL eines eingerichteten Dienstes mit dem Zusatz auf (der Alarm-Zusatz im Dienst entfiel). Er läuft ohne Abwarten (wie die Meldung).
# HealthCheck (1.65.0, Wunsch des Nutzers 2026-11-18, healthcheck.py): bis zu MAX_HEALTHCHECKS Lebenszeichen an externe Dienste, für alle Anlagen.
# Generisch (Entscheid des Nutzers 21:54): je Eintrag die URL, ein Fehler-Zusatz und der Abstand (1 Minute bis 24 Stunden), keine Auswahl des Anbieters
# (das Panel schlägt den Zusatz für bekannte Dienste nur vor). Jeder Eintrag sendet in seinem Abstand "in Ordnung" oder, solange der Selbsttest Probleme
# hat, "Fehler"; der Dienst alarmiert, wenn das Lebenszeichen ausbleibt oder ein Fehler kommt. Wechselt das Ergebnis des Selbsttests, geht sofort ein
# Lebenszeichen hinaus (höchstens alle HEALTHCHECK_MIN_GAP Sekunden je Eintrag). Die URL zeigt das Panel ganz und sie gehört ins Backup (Entscheid des
# Nutzers 2026-11-18); in Logzeilen, Meldungen und Befunden steht nur der Rechnername.
MAX_HEALTHCHECKS: Final = 5
HEALTHCHECK_SUFFIX_MAX: Final = 200
HEALTHCHECK_INTERVAL_RANGE: Final = (60, 86400)
HEALTHCHECK_DEFAULT_INTERVAL: Final = 300
HEALTHCHECK_URL_MAX: Final = 500
HEALTHCHECK_NAME_MAX: Final = 60  # Name des Dienstes (Pflichtfeld, Wunsch des Nutzers 2026-11-19)
HEALTHCHECK_TIMEOUT: Final = 10
HEALTHCHECK_MIN_GAP: Final = 60
# Takt der Lebenszeichen (1.66.0, ersetzt den Zeitgeber je Eintrag und HEALTHCHECK_DEDUP): alle so viele Sekunden schauen, welcher Eintrag
# fällig ist. Fällig heisst: seit dem letzten Lebenszeichen ohne Testknopf ist sein Abstand vergangen. So gehen zwei Lebenszeichen nie fast
# gleichzeitig hinaus (nach dem Speichern und nach einem Wechsel des Selbsttests), und ein geänderter Abstand gilt ohne neuen Zeitgeber.
HEALTHCHECK_TICK: Final = 10
HEALTHCHECK_START_DELAY: Final = 30  # erstes Lebenszeichen nach dem Start
HEALTHCHECK_STORE_KEY: Final = f"{DOMAIN}.healthcheck"
# Protokoll je Dienst (1.68.0, Wunsch und Entscheide des Nutzers 2026-11-19, healthcheck_log.py): einzelne Aufrufe HEALTHLOG_CALL_HOURS Stunden,
# Stundenwerte für die Grafik HEALTHLOG_HOUR_DAYS Tage, Tageswerte HEALTHLOG_DAY_DAYS Tage (6 Monate und 1 Jahr, Entscheide 18:35 und 2026-11-20 19:01), Ereignisse
# HEALTHLOG_EVENT_DAYS Tage und höchstens HEALTHLOG_EVENT_MAX je Dienst. Bei 5 Minuten Abstand üblich rund 60 KB je Dienst, höchstens rund 160 KB.
# Geschrieben gesammelt (HEALTHLOG_SAVE_DELAY), nie bei jedem Aufruf. Ein Tag gilt in der Grafik als Lücke ab HEALTHLOG_GAP_DAY_MINUTES ohne Daten.
HEALTHLOG_STORE_KEY: Final = f"{DOMAIN}.healthcheck_log"
HEALTHLOG_CALL_HOURS: Final = 24
HEALTHLOG_HOUR_DAYS: Final = 30
HEALTHLOG_DAY_DAYS: Final = 366
HEALTHLOG_EVENT_DAYS: Final = 366
HEALTHLOG_EVENT_MAX: Final = 1000
HEALTHLOG_SAVE_DELAY: Final = 600
HEALTHLOG_GAP_DAY_MINUTES: Final = 30
HEALTHLOG_RANGES: Final = (3, 12, 24, 168, 720, 4320, 8760)
DATA_HEALTHCHECK: Final = f"{DOMAIN}_healthcheck"
# Empfängergruppen (1.100.0): eigene Dienste notify.<name>, die an mehrere Benachrichtigungsdienste weitergeben
DATA_RECIPIENT_GROUPS: Final = f"{DOMAIN}_recipient_groups"
DATA_STARTUP: Final = f"{DOMAIN}_startup"  # Fenster des Starts von Home Assistant (startup.py)
MAX_RECIPIENT_GROUPS: Final = 20
MAX_GROUP_MEMBERS: Final = 20
# Eigener Name (Review 2026-12-14, CORE-6): bis 2.17.2 hiess auch die Grenze der Aktions-Gruppe so, die zweite Zuweisung überschrieb die erste
RECIPIENT_GROUP_NAME_MAX: Final = 40
GROUP_SEND_TIMEOUT: Final = 10  # Sekunden je Mitglied: ein hängender Dienst hält die übrigen nie auf
NOTIFY_CALL_TIMEOUT: Final = 15  # Sekunden je Aufruf eines Benachrichtigungsdienstes (notify._async_call)
PUSH_TAG_MAX: Final = 64  # Byte: eine längere Kennung weist Apple samt der Meldung ab (notify.push_tag)
PUSH_ACTION_DISARM: Final = "ALARMAGEDDON_DISARM_"  # + entry_id
PUSH_ACTION_OPEN: Final = "ALARMAGEDDON_OPEN"
PUSH_ACTION_SILENCE: Final = "ALARMAGEDDON_SILENCE_"  # + entry_id
PUSH_ACTION_ACK: Final = "ALARMAGEDDON_ACK_"  # + entry_id (Alarm quittieren, 1.1.0)
# Knöpfe der Meldung "Scharfschalten nicht möglich" (1.18.0): denselben Modus noch einmal versuchen oder trotz offener Sensoren
# scharf schalten (sie werden bis zum Deaktivieren übergangen). Der Modus kommt nie aus dem Ereignis des Handys, sondern aus dem
# gemerkten gescheiterten Versuch (DATA_ARM_FAILED[entry_id] = {"mode", "at"}); er gilt ARM_BUTTONS_VALID Sekunden.
PUSH_ACTION_RETRY: Final = "ALARMAGEDDON_RETRY_"  # + entry_id
PUSH_ACTION_FORCE: Final = "ALARMAGEDDON_FORCE_"  # + entry_id
ARM_BUTTONS_VALID: Final = 3600  # Entscheid des Nutzers (2026-11-12): eine Stunde
DATA_ARM_FAILED: Final = f"{DOMAIN}_arm_failed"

# Aktionen als Ablauf (0.4.0): pro Anlage und Auslöser eine Liste von Schritten (CONF_WORKFLOWS[auslöser])
CONF_WORKFLOWS: Final = "workflows"
# Element "Alarm endet" (0.27.0): optionale eigene Meldung beim Deaktivieren/Quittieren, je Auslöser: CONF_WORKFLOW_END[auslöser] = {"notify": {...}}
# Ob Geräte zurückgesetzt werden, entscheidet allein die Einstellung "Rückgängig" im jeweiligen Schritt. Seit 1.63.0 lässt sich die Abschlussmeldung
# ausschalten wie die anderen festen Meldungen: {"send": False}; fehlt "send", geht sie wie bisher hinaus ("notify.enabled" heisst weiterhin nur "eigene
# Werte statt Standard", ältere Werte werden nie umgedeutet).
CONF_WORKFLOW_END: Final = "workflow_end"
# Aktionen nach dem Quittieren (1.10.0): Schritte, die laufen, sobald der Alarm endet (quittiert oder deaktiviert), je Auslöser wie
# CONF_WORKFLOWS. Nur Schritte, die danach noch Sinn haben: Gerät, Ton, Warten (keine Alarmmeldung, kein Quittieren).
CONF_WORKFLOWS_AFTER: Final = "workflows_after"
AFTER_STEP_TYPES: Final = ("action", "sound", "chime", "camera", "healthcheck", "wait")
# Aktionen beim Scharfschalten (1.14.0): Schritte, die laufen, sobald die Anlage scharf ist, je Modus. Der Aktivierungston ("chime")
# ist eine eigene Schrittart neben dem Alarmton ("sound"): ein kurzer Ton mit Dauer, der nie "bis zum Deaktivieren" läuft und nichts
# zurückstellt. So ist er von der Sirene zu unterscheiden (im Ablauf, im Protokoll und beim Stoppen).
CONF_WORKFLOWS_ARMED: Final = "workflows_armed"
ARMED_STEP_TYPES: Final = ("action", "chime", "camera", "healthcheck", "wait")
CHIME_MAX_SECONDS: Final = 300
# Aktionen während der Verzögerungen (1.18.0), je Modus wie CONF_WORKFLOWS_ARMED:
# - CONF_WORKFLOWS_ARMING: Schritte, die laufen, solange die Ausgangsverzögerung läuft (ab dem Befehl zum Scharfschalten bis die
#   Anlage scharf ist). CONF_WORKFLOWS_ARMED läuft wie bisher danach.
# - CONF_WORKFLOWS_ENTRY: Schritte, die laufen, solange die Eingangsverzögerung läuft (Zeit zum Deaktivieren, vor dem Alarm).
# Ein Ton mit "delay": true dauert so lange wie die Verzögerung, die gerade läuft (Wert des Modus oder des Sensors); die Dauer
# steht damit nie fest im Schritt, sie folgt der Einstellung der Anlage. Der Alarm hat immer Vorrang und wartet nie auf sie.
CONF_WORKFLOWS_ARMING: Final = "workflows_arming"
ARMING_STEP_TYPES: Final = ("action", "chime", "camera", "healthcheck", "wait")
CONF_WORKFLOWS_ENTRY: Final = "workflows_entry"
ENTRY_STEP_TYPES: Final = ("action", "chime", "prealarm", "camera", "healthcheck", "wait")
# Aktionen beim Deaktivieren (1.27.0): Schritte, die immer laufen, wenn die Anlage deaktiviert wird (auch mitten in der
# Verzögerung oder im Alarm), je Modus, der gerade scharf war. Der Deaktivierungston ("dechime") ist das Gegenstück zum
# Aktivierungston: kurz, mit Dauer, nie endlos, mit eigenen Klängen (DECHIMES).
CONF_WORKFLOWS_DISARMED: Final = "workflows_disarmed"
DISARMED_STEP_TYPES: Final = ("action", "dechime", "camera", "healthcheck", "wait")
# Aktions-Gruppe (1.59.0, Wunsch des Nutzers 2026-11-17): eine Gruppe von Schritten, die sich in ihrer Reihenfolge wiederholt: eine Anzahl
# Durchläufe ("count"), für eine Dauer ("duration") oder bis zum Deaktivieren ("until_disarmed", nur im Ablauf des Alarms: nur dort
# deaktiviert oder quittiert jemand). In allen Listen der Aktionen, mit den Schritten, die dort erlaubt sind; keine Gruppe in einer
# Gruppe und kein "Quittieren" (es beendet den Alarm) darin. "Rückgängig nach einer Zeit" gibt es seit 1.60.0 auch in einer Gruppe: je Gerät gilt
# dann nur ein vorgemerkter Gegendienst, jede Runde ersetzt den der vorigen (workflow._plan_undo).
# Jede Runde dauert mindestens GROUP_MIN_ROUND Sekunden: eine Gruppe ohne "Warten" liefe sonst als Schleife ohne Pause (Flut von
# Schaltbefehlen und Meldungen). Die Schritte der Gruppe zählen zur Grenze MAX_STEPS je Liste.
GROUP_MODES: Final = ("count", "duration", "until_disarmed")
GROUP_MAX_ROUNDS: Final = 100
GROUP_MAX_STEPS: Final = 10
GROUP_MIN_ROUND: Final = 1
GROUP_NAME_MAX: Final = 40  # Name einer Aktions-Gruppe (die Empfängergruppen haben RECIPIENT_GROUP_NAME_MAX)
GROUP_EXCLUDED: Final = ("group", "acknowledge")  # Schritte, die es in einer Gruppe nie gibt
WORKFLOW_ALWAYS: Final = "always"  # Alarm durch einen "immer aktiven" Sensor bei deaktivierter Anlage
WORKFLOW_TRIGGERS: Final = ("home", "away", "night", WORKFLOW_ALWAYS)
# Feste Meldungen im Reiter Aktionen (1.62.0, Entscheid des Nutzers 2026-11-17): "Scharf geschaltet", "Deaktiviert", "Eingangsverzögerung" und
# "Stiller Alarm" gehören zum Ablauf der Anlage, nicht mehr zu den gemeinsamen Einstellungen im Reiter Benachrichtigungen. Je Anlage und
# Auslöser wie die Aktionen: CONF_EVENT_NOTIFY[auslöser][art] = {enabled, title, message, critical, volume, persistent, click, click_path,
# targets}. Die ersten drei gibt es nur für die Modi (im Reiter "Immer aktiv" wird nie scharf geschaltet), "Stiller Alarm" auch für
# "Immer aktiv" (ein immer aktiver Sensor auf "Stiller Alarm"). Solange eine Anlage für einen Auslöser nichts Eigenes gespeichert hat, gilt
# die bisherige gemeinsame Einstellung der Art (notify["types"], notify["modes"]): beim Update ändert sich nichts, und eine Sicherung
# aus einer älteren Version verhält sich wie zuvor (notify.event_notice).
CONF_EVENT_NOTIFY: Final = "event_notify"
EVENT_NOTIFY_KINDS: Final = ("armed", "disarmed", "pending", "sensor_report")
EVENT_NOTIFY_ALWAYS: Final = ("sensor_report",)  # was es im Reiter "Immer aktiv" gibt
# Aktionen bei einem stillen Alarm (1.62.0): Schritte, die laufen, wenn ein Sensor auf "Stiller Alarm" anspricht, je Auslöser (Modus, in
# dem die Anlage scharf ist, oder "Immer aktiv"). Dieselben Schritte wie beim Scharfschalten (Gerät, Aktivierungston, Warten, Szene, eigene
# Aktion, Gruppe). Nie ein Alarm: der Lauf steht neben dem Alarm wie die Aktionen beim Scharfschalten, ein Alarm und eine laufende
# Verzögerung haben Vorrang, Deaktivieren beendet ihn. Je Sensor höchstens einmal in REPORT_THROTTLE Sekunden (wie die Meldung).
CONF_WORKFLOWS_REPORT: Final = "workflows_report"
WORKFLOW_STORE_KEY: Final = f"{DOMAIN}.workflow"
BACKUPS_STORE_KEY: Final = f"{DOMAIN}.backups"
MAX_BACKUPS: Final = 10  # Sicherungen in der Integration; die älteste fällt weg
# Automatische Sicherungen (1.47.0): zusätzlich zu den eigenen; es bleiben die letzten AUTO_BACKUP_KEEP
AUTO_BACKUP_KEEP: Final = 5
AUTO_BACKUP_DAYS: Final = {"daily": 1, "weekly": 7, "monthly": 30}
AUTO_BACKUP_DEFAULT: Final = {"enabled": True, "every": "weekly", "keep": AUTO_BACKUP_KEEP}
AUTO_BACKUP_KEEP_MAX: Final = 50  # so viele automatische Sicherungen darf der Nutzer höchstens behalten (Standard AUTO_BACKUP_KEEP)
AUTO_BACKUP_START_DELAY: Final = 300  # Sekunden nach dem Start: verpasste Sicherungen nachholen
DATA_AUTO_BACKUP: Final = f"{DOMAIN}_auto_backup"
# Verlauf im Backup (Entscheid des Nutzers 2026-12-05, "Variante A"): Statistik der Sensoren, Empfangsverlauf und Protokoll der HealthCheck-Dienste,
# was die Ablagen aufbewahren. Keine Einstellung im Panel: die Grösse ist fest begrenzt, darüber fallen die ältesten Einträge zuerst weg (nie ein
# Fehler). Die Zahlen begrenzen, was aus einer Datei von irgendwoher angenommen wird; Zeitpunkte weiter als BACKUP_HISTORY_FUTURE Sekunden in der
# Zukunft fallen weg (das gewohnte Aufräumen kürzt nur Altes, ein Eintrag aus der Zukunft bliebe sonst liegen).
BACKUP_HISTORY_MAX_BYTES: Final = 20 * 1024 * 1024
BACKUP_HISTORY_MAX_SENSORS: Final = 2000
BACKUP_HISTORY_MAX_DEVICES: Final = 2000
BACKUP_HISTORY_MAX_CALLS: Final = 5000  # einzelne Aufrufe je Dienst (ein Tag bei 60 Sekunden Abstand sind 1440)
BACKUP_HISTORY_MAX_VALUE: Final = 10**10  # Obergrenze jeder Zahl im Protokoll der Dienste
BACKUP_HISTORY_FUTURE: Final = 86400
# Rückgängig nach einer Zeit (1.37.0): der Gegendienst zu einem Dienst eines Schritts "Gerät schalten". Nur wo es einen eindeutigen gibt
# (ein, aus, auf, zu, ver- und entriegeln); "toggle" schaltet wieder um.
UNDO_SERVICES: Final = {
    "turn_on": "turn_off", "turn_off": "turn_on", "toggle": "toggle",
    "open_cover": "close_cover", "close_cover": "open_cover", "open_valve": "close_valve", "close_valve": "open_valve",
    "lock": "unlock", "unlock": "lock",
}
# Blinken (2.43.0, Wunsch des Nutzers 2026-12-29): "Gerät schalten" schaltet Lampen, Steckdosen und Schalter im Takt ein und aus, so viele Sekunden an wie
# aus. Nur Geräte, deren Stand sich danach wieder herstellen lässt. Der Takt ist 0.5 oder ein Vielfaches davon (2.45.0, Wunsch des
# Nutzers 2026-12-29); schneller nie: an und aus zusammen füllen gerade eine Runde (GROUP_MIN_ROUND), und Lampen kämen nicht nach
BLINK_DOMAINS: Final = ("light", "switch", "input_boolean")
BLINK_MIN_EVERY: Final = 0.5
BLINK_MAX_EVERY: Final = 60
TEST_SECONDS: Final = 60  # ein Test endet spätestens nach so vielen Sekunden von selbst
MAX_STEPS: Final = 40
# Mitgelieferte Töne: Name und Länge in Sekunden (scripts/make_sounds.py)
# Drei Arten von Tönen, jede mit eigenen Klängen (1.15.0, Begriffe des Nutzers): Alarmton, Voralarm, Aktivierungston.
# Nur der Alarmton ist der Ton des Alarms, den der Knopf "Alarmton stumm" der Push-Meldung meint. Wert = Länge einer Wiederholung.
SOUNDS: Final = {"siren": 4.0, "beep": 3.0, "klaxon": 3.0, "hilo": 3.0, "yelp": 3.0}
# Voralarm: leise Warntöne für den Schritt "Voralarm", der vor dem Alarmton läuft. Gong und Warnung waren bis 1.14.0 Alarmtöne.
PREALARMS: Final = {"chime": 2.0, "warning": 2.0, "pre_beep": 1.0, "pre_pulse": 1.0, "pre_rising": 1.0}
# Aktivierungston: kurz, dezent oder freundlich
CHIMES: Final = {"tone_pip": 1.0, "tone_double": 1.0, "tone_soft": 1.5, "tone_bell": 2.0, "tone_rise": 2.0, "tone_confirm": 1.5, "tone_tick": 1.0}
# Deaktivierungston (1.27.0): das Gegenstück zum Aktivierungston für "Beim Deaktivieren", fallend statt steigend
DECHIMES: Final = {"off_fall": 2.0, "off_confirm": 1.5, "off_bell": 2.0, "off_soft": 1.5, "off_double": 1.0}
ALL_SOUNDS: Final = {**SOUNDS, **PREALARMS, **CHIMES, **DECHIMES}
# Eigene Töne (1.39.0): vom Nutzer hochgeladen, überall dort wählbar, wo es einen Ton gibt. Eine Kennung "custom_" und 12 Hexzeichen.
CUSTOM_SOUND_ID_RE: Final = r"^custom_[0-9a-f]{12}\Z"
CUSTOM_URL_PATH: Final = "/alarmageddon_custom"
CUSTOM_SOUNDS_STORE_KEY: Final = f"{DOMAIN}.custom_sounds"
DATA_CUSTOM_SOUNDS: Final = f"{DOMAIN}_custom_sounds"
DATA_RECEPTION: Final = f"{DOMAIN}_reception"  # Aufzeichnung des Empfangs (reception.py)
DATA_BLE_STAMPS: Final = f"{DOMAIN}_ble_stamps"  # Meldezeiten je Bluetooth-Empfänger, kurz gemerkt
DATA_BLE_BEST: Final = f"{DOMAIN}_ble_best"  # zuletzt gezählter Empfänger je Bluetooth-Adresse (kein Hin und Her)
MAX_CUSTOM_SOUNDS: Final = 20
MAX_UPLOAD_BYTES: Final = 8 * 1024 * 1024  # Datei beim Hochladen (vor dem Umwandeln)
MAX_CUSTOM_SECONDS: Final = 30  # Länge eines eigenen Tons; er wird für die gewählte Dauer wiederholt
MAX_CUSTOM_RATE: Final = 48000
MAX_CUSTOM_TOTAL_BYTES: Final = 12 * 1024 * 1024  # alle eigenen Töne zusammen
MAX_CUSTOM_NAME: Final = 40
# Plan der Übersicht (1.112.0): Stockwerke mit Bild, Sensoren und Räumen, seit 1.137.0 ein Plan je Anlage. Bilder liegen im Verzeichnis
# `alarmageddon_plans` der Konfiguration und sind nur mit Anmeldung und als Administrator abrufbar (ein Grundriss verrät, wo Sensoren fehlen).
PLANS_STORE_KEY: Final = f"{DOMAIN}.plans"
DATA_PLANS: Final = f"{DOMAIN}_plans"
# Backup-Datei in Teilen hochladen (seit 1.113.0): eine WebSocket-Nachricht darf höchstens 4 MiB gross sein, eine Datei mit Tönen
# und Planbildern ist oft grösser. Nur im Speicher, nie persistent.
DATA_BACKUP_UPLOADS: Final = f"{DOMAIN}_backup_uploads"
BACKUP_UPLOAD_MAX_BYTES: Final = 64 * 1024 * 1024  # gesamte Datei
BACKUP_UPLOAD_CHUNK_MAX: Final = 500_000  # Zeichen je Teil (bis 2 MB als UTF-8, weit unter der Grenze von 4 MiB)
BACKUP_UPLOAD_MAX_ACTIVE: Final = 2  # gleichzeitig angefangene oder fertige, noch nicht angewendete Uploads
BACKUP_UPLOAD_TTL: Final = 15 * 60  # Sekunden ohne Zugriff, dann verfällt der Upload
PLAN_IMAGE_ID_RE: Final = r"^plan_[0-9a-f]{12}$"
PLAN_FLOOR_ID_RE: Final = r"^fl_[0-9a-f]{12}$"
PLAN_ROOM_ID_RE: Final = r"^rm_[0-9a-f]{12}$"
# Seit 1.128.0 auch Messwerte (sensor.*, Wunsch des Nutzers 2026-12-03): sie stehen als Wert im Rahmen auf dem Plan
PLAN_SENSOR_RE: Final = r"^(?:binary_sensor|sensor|lock)\.[a-z0-9_]{1,200}$"
PLAN_BINARY_RE: Final = r"^binary_sensor\.[a-z0-9_]{1,200}$"
PLAN_AREA_RE: Final = r"^[a-z0-9_]{1,100}$"  # Kennung eines Bereichs von Home Assistant (seit 1.119.0)
PLAN_IMAGES_URL: Final = "/api/alarmageddon/plan_images"
PLAN_WIDTH: Final = 1000  # Breite jedes Plans in Einheiten; die Höhe folgt dem Seitenverhältnis des Bildes
PLAN_DEFAULT_HEIGHT: Final = 750  # ohne Bild (Raster 4:3)
MAX_PLAN_FLOORS: Final = 12
MAX_PLAN_ROOMS: Final = 60  # je Stockwerk
MAX_PLAN_POINTS: Final = 64  # Ecken je Raum (mindestens 3)
MAX_PLAN_MARKS: Final = 400  # Sensoren auf dem Plan, alle Stockwerke zusammen
MAX_PLAN_ROOM_SENSORS: Final = 100
MAX_PLAN_IMAGE_BYTES: Final = 3 * 1024 * 1024  # ein Bild
MAX_PLAN_TOTAL_BYTES: Final = 12 * 1024 * 1024  # alle Bilder zusammen, auch noch nicht gespeicherte
MAX_PLAN_PENDING: Final = 12  # hochgeladene Bilder, die noch kein gespeicherter Plan nennt
MIN_PLAN_SIDE: Final = 64
MAX_PLAN_SIDE: Final = 4096
MAX_PLAN_PIXELS: Final = 12_000_000
MAX_PLAN_NAME: Final = 40
# Anzeigenamen der Sensoren (1.126.0): höchstens so viele Einträge. Länge seit 1.127.0 eigene Grenze (Wunsch des Nutzers 2026-12-03: 40 Zeichen
# waren teilweise knapp); Namen von Stockwerken, Bereichen und Zonen bleiben bei MAX_PLAN_NAME
MAX_DISPLAY_NAME: Final = 80
MAX_DISPLAY_NAMES: Final = 2000
MAX_PLAN_SHORT: Final = 4
MAX_PLAN_MODEL_FIXES: Final = 200  # Korrekturen am 3D-Modell je Stockwerk (ausgeblendete Wandstücke, geänderte Öffnungen), je Liste
PLAN_IMAGE_GRACE: Final = 3600  # Sekunden, die ein hochgeladenes, nie gespeichertes Bild bleibt (offener Entwurf auf einem anderen Gerät)
PREALARM_MAX_SECONDS: Final = 600
SOUNDS_URL_PATH: Final = "/alarmageddon_sounds"
DATA_SOUNDS: Final = f"{DOMAIN}_sounds_registered"
# Symbol der Integration für Meldungen (Android zeigt es als Symbol der Meldung, iOS kennt das nicht); ohne Anmeldung abrufbar
ICON_URL_PATH: Final = "/alarmageddon_icon.png"
DATA_ICON: Final = f"{DOMAIN}_icon_registered"
# Domänen, deren Zustand vor dem Alarm gespeichert und beim Deaktivieren wiederhergestellt werden kann
RESTORABLE_DOMAINS: Final = ("switch", "light", "input_boolean", "fan", "siren", "cover", "media_player")

# Modus an/aus: Schlüssel in den Optionen und Grundeinstellung (fehlt der Schlüssel, gilt sie)
MODE_ENABLED_KEY: Final = {"home": CONF_HOME_ENABLED, "away": CONF_AWAY_ENABLED, "night": CONF_NIGHT_ENABLED}
MODE_ENABLED_DEFAULT: Final = {"home": True, "away": True, "night": False}

# Zeitplan (0.6.0): pro Anlage Regeln {"id", "enabled", "action", "time" "HH:MM", "days" [0 = Montag … 6]}
CONF_SCHEDULES: Final = "schedules"
SCHEDULE_OFF: Final = "off"
SCHEDULE_ACTIONS: Final = (SCHEDULE_OFF, "home", "away", "night")
MAX_SCHEDULES: Final = 20
# Routinen (seit 1.44.0, ersetzen die Zeitpläne): Auslöser Zeitplan oder Gerät, dann Anlage schalten, nur in gewählten Zuständen
CONF_ROUTINES: Final = "routines"
MAX_ROUTINES: Final = 20
MAX_ROUTINE_TIMES: Final = 8  # Uhrzeiten je Routine mit Auslöser Zeitplan
MAX_ROUTINE_LEAVES: Final = 10  # Bedingungen je Routine mit Auslöser Gerät
MAX_ROUTINE_GROUPS: Final = 3
ROUTINE_HOLD_MAX: Final = 3600  # "muss mindestens N Sekunden gelten"
ROUTINE_COOLDOWN: Final = 10  # Sekunden Sperre je Routine gegen Doppelauslösung
ROUTINE_EVENT_MAX_AGE: Final = 10  # Sekunden: ein älteres Ereignis (nach Neuladen wiederhergestellt) löst nie aus
ROUTINE_STATES: Final = ("arming", "armed", "pending", "triggered", "disarmed")
ROUTINE_ACTIONS: Final = ("home", "away", "night", "off")

# Überwachung (seit 1.48.0): Regeln für Messwerte (Temperatur, Luftfeuchtigkeit, CO2 ...) und Ja/Nein-Sensoren, unabhängig vom Alarm. Je Regel eine
# Bedingung, eine Dauer und zwei Abläufe ("ausserhalb", "wieder in Ordnung"); eine Regel löst nie Sirene oder Alarm aus.
CONF_MONITORS: Final = "monitors"
MAX_MONITORS: Final = 20
MAX_MONITOR_STEPS: Final = 10  # Schritte je Ablauf einer Regel
MONITOR_HOLD_MAX: Final = 7 * 24 * 3600  # "muss mindestens so lange gelten", Sekunden
MONITOR_REMIND_MAX: Final = 72  # bis 2.6: Erinnerung alle N Stunden (nur noch zum Einlesen älterer Regeln), 0 = keine
MONITOR_REMIND_MAX_MIN: Final = 7 * 24 * 60  # seit 2.7.0: Erinnerung alle N Minuten (1 Minute bis 7 Tage), fehlt = keine
MONITOR_STORE_KEY: Final = f"{DOMAIN}.monitor"
# Vorfälle der Überwachung (1.130.0): je Anlage eine Ablage, höchstens so viele Vorfälle und so viele Punkte der Grafik je Vorfall
INCIDENTS_STORE_KEY: Final = f"{DOMAIN}.incidents"
# Die laufenden Vorfälle in eigener Ablage (Review PERF-02, wie RECORDING_OPEN_STORE_KEY): ein Messwert schreibt nur sie, nie alle Vorfälle der Anlage
INCIDENTS_OPEN_STORE_KEY: Final = f"{DOMAIN}.incidents_open"
INCIDENTS_KEEP: Final = 200
INCIDENT_SAMPLES_MAX: Final = 240
# Verlauf der Grenze eines Vorfalls (1.156.0): Anfang und Änderungen während des Vorfalls; darüber fallen die ältesten mittleren weg
INCIDENT_LIMITS_MAX: Final = 20
DATA_MONITOR: Final = f"{DOMAIN}_monitor"
# Farben der Regelkarten im Panel (Darstellung, wählbar je Regel); die Karte färbt sich mit einem Verlauf ein
MONITOR_COLORS: Final = ("#ef5350", "#ff8a65", "#ffca28", "#9ccc65", "#26a69a", "#29b6f6", "#7986cb", "#ab47bc", "#ec407a", "#90a4ae")
MONITOR_NUMERIC_DOMAINS: Final = ("sensor", "number", "input_number")

# Empfangsprüfung (seit 1.102.0, Mockup `empfangspruefung-v1`, Entscheide des Nutzers 2026-11-29): je Empfängergruppe prüfen, ob eine Meldung bei jedem Mitglied
# ankommt. Dreistufig (1 stiller Befehl, 2 Bild-Abruf, 3 Push-Aktion), nur nach Zyklus, Standard aus, Standard monatlich am Sonntag.
DELIVERY_RHYTHMS: Final = ("interval", "weekly", "monthly", "quarterly")  # Reihenfolge wie im Panel; "interval" = eigener Abstand (Minuten, Stunden, Tage; Wunsch des Nutzers 2026-11-29)
DELIVERY_STAGES: Final = (1, 2, 3)  # 1 stiller Befehl, 2 Bild-Abruf, 3 Push-Aktion; je Gruppe einzeln wählbar, mindestens eine
DELIVERY_FAIL_UNITS: Final = {"minutes": 60, "hours": 3600, "days": 86400}  # Einheiten der Frist, Sekunden je Einheit
DELIVERY_FAIL_MIN: Final = 60  # kürzeste Frist: 1 Minute
DELIVERY_FAIL_MAX: Final = 365 * 86400  # längste Frist: 365 Tage (bis 1.188.2: 14 Tage; Wunsch des Nutzers 2026-12-09, lange Fristen erlaubt, mit Hinweisen im Panel)
# Frist, bis ein Gerät als ausgefallen gilt (Entscheid des Nutzers 2026-11-29): sie beginnt, wenn alle gewählten Stufen ohne Antwort blieben; erst danach ein Befund
DELIVERY_DEFAULT: Final = {"enabled": False, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": True, "count": 3}, "every": {"value": 1, "unit": "days"}, "expert": False, "wait_after": {}, "again": {"enabled": False, "every": {"value": 1, "unit": "days"}}, "again2": {"enabled": False, "every": {"value": 1, "unit": "days"}}}  # again/again2: Stufe 1/2 erneut senden (2.14.0/2.15.0); every: nur bei Rhythmus "interval"; Wochentag 0 = Montag, 6 = Sonntag; repeat: erneut versuchen, höchstens `count` Mal
DELIVERY_AGAIN_MIN: Final = 3600  # Expertenmodus (2.14.0): Stufe 1 während ihrer Wartezeit erneut senden, höchstens stündlich (iOS drosselt stille Meldungen ohnehin), höchstens alle 365 Tage
DELIVERY_WAIT_MIN: Final = 60  # Expertenmodus (1.108.0): jede Wartezeit mindestens 1 Minute, höchstens so lang wie die längste Frist (`DELIVERY_FAIL_MAX`)
DELIVERY_EVERY_MIN: Final = 60  # eigener Abstand: mindestens 1 Minute ...
DELIVERY_EVERY_MAX: Final = 365 * 86400  # ... höchstens 365 Tage
DELIVERY_MONTH_STEP: Final = {"monthly": 1, "quarterly": 3}  # Monate zwischen zwei Prüfungen, ab Januar; "alle 6 Monate" und "jährlich" gibt es seit 1.104.0 nicht mehr (Wunsch des Nutzers 2026-11-29)
DELIVERY_RETRY_MIN: Final = 30  # Die Wiederholungen verteilen sich gleichmässig über die Frist (Frist geteilt durch Anzahl + 1, Entscheid des Nutzers 2026-11-30), nie öfter als alle 30 Sekunden
DELIVERY_REPEAT_MAX: Final = 500  # Wiederholungen: 1 bis 500 (Wunsch des Nutzers 2026-11-29: Schalter und Anzahl statt freiem Abstand; der Abstand ist immer automatisch und verteilt sie über die Frist, nie unter 30 Sekunden; 2026-11-30: 20 waren bei Fristen von Tagen zu wenig, 500 deckt stündlich über 14 Tage)
DELIVERY_REPEAT_LEGACY: Final = 20  # Anzahl ausserhalb des Expertenmodus (delivery_schedule.repeat_count) und beim Übernehmen eines älteren freien "Wiederholen alle"
DELIVERY_MAX_LATE: Final = 12 * 3600  # war Home Assistant zur Zeit aus, läuft die Prüfung noch bis so viele Sekunden danach; später wird sie übersprungen
DELIVERY_STAGE_SHARE: Final = (0.25, 0.25, 0.5)  # Anteil einer Runde (Abstand der Wiederholungen, ohne Wiederholung die Frist), den Stufe 1, 2 und 3 auf eine Antwort warten (Entscheid des Nutzers 2026-11-30)
DELIVERY_MAX_GROUPS: Final = 40  # Gruppen mit eigenen Einstellungen der Prüfung
DELIVERY_STORE_KEY: Final = f"{DOMAIN}.delivery"
DELIVERY_LOG_STORE_KEY: Final = f"{DOMAIN}.delivery_log"
DATA_DELIVERY: Final = f"{DOMAIN}_delivery"
