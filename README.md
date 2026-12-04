<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/brand/readme-logo.svg" alt="Alarmageddon" width="260"></p>

<p align="center">
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases/latest"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-alarmageddon?style=flat-square&label=version" alt="Version"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/tests.yml?branch=main&style=flat-square&label=tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/validate.yml?branch=main&style=flat-square&label=HACS%20%2B%20hassfest" alt="HACS and hassfest"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases"><img src="https://img.shields.io/github/downloads/Diegofuego871/ha-alarmageddon/total?style=flat-square&label=downloads" alt="Downloads"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-alarmageddon?style=flat-square&label=license" alt="License"></a>
<a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Integration-41BDF5?style=flat-square" alt="HACS"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

<p align="center"><b>English</b> · <a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.de.md">Deutsch</a></p>

<h1 align="center">Your alarm system. Zero automations.</h1>

<p align="center"><b>Tired of gluing an alarm system together from twenty automations, five helpers, three blueprints and a quiet prayer that nothing restarts at the wrong moment?</b><br>Alarmageddon is the whole thing in one integration: sensors, delays, siren, push notifications, a floor plan that lights up, and a recording of every alarm. Set up in a few minutes with a setup assistant, controlled from one panel on the computer and on the phone, built so that it alarms when in doubt.</p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/hero-en.gif" alt="An alarm on the floor plan: the bathroom window opens, the area lights up, the entry delay runs out and the area turns red; afterwards the recorded alarm is played back step by step on the plan" width="100%"></p>
<p align="center"><sub>Live on the floor plan: a window opens, the area lights up, nobody disarms, the alarm starts. Later in the log the same alarm plays back on the plan, step by step. All data invented.</sub></p>

<p align="center">
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md"><img src="https://img.shields.io/badge/📖%20The%20manual-every%20view%20and%20setting%20in%20detail-0A84FF?style=for-the-badge" alt="The manual: every view and setting in detail" height="38"></a>
</p>
<p align="center">
<a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open in HACS"></a>
</p>

## Everything you need, nothing to build

<table>
<tr>
<td width="33%" valign="top"><h3>🧙 Set up in minutes</h3>A setup assistant asks which sensors keep watch, what happens on an alarm and who is told. Suggestions by sensor type, every step saved, "Later" continues tomorrow exactly where you stopped.</td>
<td width="33%" valign="top"><h3>🗺️ A plan that lights up</h3>Upload a floor plan per floor, place the sensors, draw areas and zones. Open doors and motion glow in your accent colour, an alarm turns red, a low battery gets an orange mark.</td>
<td width="33%" valign="top"><h3>🎬 Every alarm on replay</h3>Each alarm is recorded from the first sensor to the acknowledgement, including the minutes before. Play it back on the plan of that day: who moved where, in which order.</td>
</tr>
<tr>
<td valign="top"><h3>🚨 Alarm actions as a flow</h3>Push notification, siren, alarm sound, lights, scenes, groups that repeat, "undo after a time". Per mode if you like, every step testable with one button.</td>
<td valign="top"><h3>📱 Push notifications included</h3>Alarm, armed, disarmed, entry delay, sensor unreachable, battery low. Critical if you like, with buttons to acknowledge, silence or disarm, and recipient groups for the whole family.</td>
<td valign="top"><h3>🛡️ Watches itself</h3>A self-test checks regularly (as often as every 5 minutes if you like) whether sirens, speakers and recipients still exist and answer. HealthCheck services outside tell you when Home Assistant itself falls silent.</td>
</tr>
<tr>
<td valign="top"><h3>📬 Delivery check</h3>Does the alarm notification really reach every phone? On a schedule, Alarmageddon checks each phone of a recipient group in up to three stages and reports the ones that stay silent.</td>
<td valign="top"><h3>🌡️ Monitoring</h3>Rules for the fridge, the cellar or the air: report when a value leaves its limits, record each incident with its curve, never with the siren.</td>
<td valign="top"><h3>⏰ Routines</h3>Arm at night, disarm when the first person comes home, by time or by what devices do. Only on real changes, never after a restart or a radio dropout.</td>
</tr>
<tr>
<td valign="top"><h3>🔑 Codes per person</h3>One code per person, only stored as a salted hash, with an increasing lockout. The log shows who armed and who disarmed.</td>
<td valign="top"><h3>🔋 Sensors under observation</h3>Battery with a forecast, signal, last change and the history of every sensor. Display names that make sense, used in the panel, on the plan and in notifications.</td>
<td valign="top"><h3>🏠 Stays at home</h3>No cloud, no account. Each alarm system is an ordinary <code>alarm_control_panel</code> entity, works with any radio and with the HomeKit Bridge of Home Assistant.</td>
</tr>
</table>

## Security comes first

An alarm system has one job: to alarm when it matters, even when something else goes wrong. That is the design principle behind every line:

- **When in doubt, alarm.** State, delays and the progress of the alarm actions are written at once and continue after a restart or a crash. An entry delay that runs out during a restart becomes an alarm, complete with notification, log entry and recording.
- **Nothing holds up the siren.** Every device call has a time limit, a failing step never stops the rest, and a watchdog supervises the whole flow. Disarming always stops every step and puts devices back, also after a restart in the middle of an alarm.
- **Radio dropouts never fool it.** A door that is closed, drops off the radio and comes back open counts as opened. Doors, windows and motion sensors that do not answer prevent arming. A sensor that is opened during the exit delay and left open is reported.
- **Codes stay secret.** Only a salted hash, never shown, never in a backup, never in the log. Five wrong codes lock the codes for one minute, each further lockout longer; the lockout survives a restart.
- **Only those who should.** Only administrators reach the panel and its commands. Buttons in push notifications only work from the phone of a recipient; a device name that two different users share counts for nobody.
- **Tested like a product.** More than 2,500 automated tests against a real Home Assistant in two versions, 120 interface test suites on computer and phone, and a mutation check that removes each of more than 750 safeguards and requires a test to fail.

## Why not just automations?

| | A pile of automations | Alarmageddon |
|---|---|---|
| Second sensor while the first alarm runs | depends on the automation mode | one state machine, every change in order |
| Restart in the middle of an alarm | the running automation is gone | the alarm and its actions continue |
| A siren that does not answer | the automation waits | skipped after 10 seconds, the rest goes on |
| A renamed or missing device | silent until the alarm | the self-test reports it at once |
| Who did what, when | traces, if still there | a recording of every alarm, replayable on the plan |
| Setup | YAML, helpers, blueprints | a setup assistant and one panel |

Automations remain possible: each alarm system is an ordinary entity with "Ready" and zone entities, and "Own action" in a flow calls anything Home Assistant can do. The [manual](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md#why-without-automations) also says what automations still do better.

## Up and running in three steps

1. **Install** with the button above, or in HACS → three dots → "Custom repositories" → `https://github.com/Diegofuego871/ha-alarmageddon`, type "Integration". Restart Home Assistant.
2. **Add an alarm system:** Settings → Devices & services → "Add integration" → "Alarmageddon". More alarm systems can be added later in the panel.
3. **Follow the assistant:** open "Alarmageddon" in the sidebar. The setup assistant starts by itself: modes, sensors, presets, entry and delays, a code, notifications, alarm actions and, if you have suitable sensors, monitoring.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/wizard-en.gif" alt="The setup assistant step by step: welcome, modes, sensors, presets, assignment, code, notifications, alarm actions, monitoring and the celebration at the end" width="100%"></p>

## A closer look

### The alarm, live

A red band names the sensor that triggered, with "Acknowledge" (the alarm ends, the system stays armed) and "Disarm". The same buttons come with the push notification. On the phone and on the computer:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-handy-en.gif" alt="An alarm live on the phone: entry delay, alarm, acknowledge" width="240"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-desktop-en.gif" alt="The same alarm on the computer: the timeline fills in the log" width="520"></p>

### Floor plan and replay

Every alarm system has its own plan with as many floors as you like. Upload an image (your browser prepares it), tap to place the sensors, draw areas from Home Assistant or free zones and fine-tune every point with the arrow pad. Measurements show their value right on the plan, and a tap on a sensor shows its state, battery, signal and the limits of its monitoring rules. The plan only displays: it never triggers or changes anything.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-en.png" alt="The overview as a floor plan with lit areas, the floor strip and the card Active now" width="100%"></p>

The replay uses the plan as it was on the day of the alarm, with numbers for the order, a dotted path and the minutes before the trigger:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/replay-en.png" alt="Replay of an alarm on the plan: numbered sensors, dotted path, timeline and the list of events" width="100%"></p>

### What happens on an alarm

A flow of steps per mode: push notification, switch a device, play a sound, wait, scene, HealthCheck report or your own action. Groups repeat steps (a flashing light), "undo after a time" switches back by itself, and devices return to their previous state when you disarm. How long the siren sounds is decided by you alone. Separate flows run when arming, during the delays, on a silent alarm, after acknowledging and when disarming.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/actions-en.png" alt="Alarm actions as a flow: push notification, pre-alarm, siren on, wait, siren off" width="100%"></p>

### Sensors at a glance

A tap on a sensor shows what it did: a chart over 3 hours to 30 days (the battery up to a year), the events with the state of the alarm system at that moment, battery and signal with their history, and the monitoring rules that use it.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/sensor-en.png" alt="Sensor view of a door: history with key figures and the list of events" width="100%"></p>

### Monitoring

Next to the alarm, off by default: rules for things that have nothing to do with burglars. A fridge that gets too warm, a damp cellar, bad air. They report "outside the limits" and "back to normal", record each incident with its curve and never trigger the siren.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/monitor-en.png" alt="Monitoring rules: fridge too warm with the flows outside the limits and back to normal" width="100%"></p>

### Self-test and HealthCheck

The self-test checks regularly (more often while armed) and after every save whether everything the alarm uses is there and reachable. Each problem comes with its cause and how to fix it, and Home Assistant lists it under Repairs. If Home Assistant itself fails, nothing inside it can tell you: HealthCheck services outside (Healthchecks.io, Cronitor, Better Stack, Uptime Kuma and others) get a regular life sign and alert you when it stops.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/selftest-en.png" alt="Self-test window with a missing siren, the explanation, causes and how to fix it" width="49%"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/healthcheck-list-en.png" alt="HealthCheck services with last life sign, interval and status" width="49%"></p>

### Dashboard cards

Keypad and status as cards for any dashboard ("Add card" › "Alarmageddon"), for everyone who may see the dashboard. Where a code is set, it is asked for.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/cards-en.png" alt="The cards Alarmageddon and Alarmageddon Status on a dashboard" width="100%"></p>

### And a lot more

- **Several alarm systems** in one Home Assistant, each with its own modes, sensors, plan, actions and accent colour.
- **Modes to choose:** "Home", "Away" and "Night", each one switchable, with its own delays and zones.
- **Your own sounds** next to the built-in ones, uploaded in the panel and checked before use.
- **Backups** of everything you set up, weekly by default, including the log and the recorded alarms, never with codes.
- **English and German**, switching with the language of Home Assistant.

## Honest limits

Alarmageddon is not a certified alarm system:

- If Home Assistant, the power, the network or the radio coordinator fails, there is no alarm. A siren with its own battery helps for critical use; a HealthCheck service at least tells you that Home Assistant is silent.
- How long a siren may sound is regulated differently from place to place. Check what applies to you and set the duration in the alarm actions.
- A sound "until disarmed" and a siren without an "off" step run until someone disarms.

## Apple HomeKit

1. Add the alarm entity to the HomeKit Bridge of Home Assistant (include the domain `alarm_control_panel` or the entity).
2. A HomeKit app (for example Apple Home) shows "Off" and the modes that are switched on.
3. With a code: HomeKit does not ask for it. Set it in the HomeKit Bridge configuration (`entity_config` → `code`) or as default code in the entity settings. Switching between modes while armed needs the code as well (can be switched off per alarm system under Configuration › Alarm system).

## Learn more

- **[📖 Manual](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md):** every view and every setting in detail, all safety mechanisms, entities, numbers and limits, routines, plan, self-test, HealthCheck, delivery check, backup, notes for developers.
- **[Changelog](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.md):** what changed in which version.
- **Issues and ideas:** [GitHub Issues](https://github.com/Diegofuego871/ha-alarmageddon/issues).
- **Deutsch:** [README auf Deutsch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.de.md).
- **License:** see [LICENSE](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE).
