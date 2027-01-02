<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/brand/readme-logo.svg" alt="Alarmageddon" width="220"></p>

<h1 align="center">Your alarm system. Zero automations.</h1>

<p align="center">Tired of gluing an alarm system together from twenty automations, five helpers and a quiet prayer that nothing restarts at the wrong moment? <b>Alarmageddon is the whole thing in one integration</b>, set up in minutes with an assistant and built to alarm when in doubt.</p>

<p align="center"><a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open your Home Assistant instance and open a repository inside the Marketplace."></a></p>

<p align="center"><a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md"><img src="https://img.shields.io/badge/%F0%9F%93%96%20Manual-2E8B57?style=for-the-badge" alt="Manual" height="36"></a></p>

<p align="center">
<a href="https://hacs.xyz/"><img src="https://img.shields.io/badge/Marketplace-Default-41BDF5.svg" alt="Marketplace Default"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-alarmageddon?label=release" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Home%20Assistant-2026.2%2B-41BDF5.svg" alt="Home Assistant 2026.2+">
<a href="https://analytics.home-assistant.io/custom_integrations.json"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FDiegofuego871%2Fha-alarmageddon%2Fmain%2Fbadges%2Finstalls.json" alt="Active installs (Home Assistant analytics)"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-alarmageddon?label=licence" alt="Licence: MIT"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/tests.yml?branch=main&label=tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/validate.yml?branch=main&label=Marketplace%20%2F%20hassfest" alt="Marketplace / hassfest"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

<p align="center"><b>English</b> · <a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.de.md">Deutsch</a></p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/hero-en.gif" alt="An alarm on the floor plan: the bathroom window opens, the area lights up, the entry delay runs out and the area turns red; afterwards the recorded alarm is played back step by step on the plan" width="100%"></p>
<p align="center"><sub>A window opens, the area lights up, nobody disarms, the alarm starts. Later the same alarm plays back on the plan, step by step. All data invented.</sub></p>

## What you get

- **🧙 Set up in minutes.** An assistant asks which sensors keep watch, what happens on an alarm and who is told. "Later" picks up tomorrow exactly where you stopped.
- **🗺️ A plan that lights up.** Upload a floor plan, let the rooms be detected or draw them, tap to place the sensors. Open doors and motion glow, an alarm turns red. On request the plan becomes a 3D model in which doors swing open and windows tilt.
- **🎬 Every alarm on replay.** Each alarm is recorded, including the minutes before, and plays back on the plan: who moved where, in which order.
- **📷 Cameras with PastVision.** An alarm sends images to your phone, and the log plays the alarm as a film, as a real video for cameras with a video stream. PastVision keeps the last seconds in memory, so you also see what happened before the alarm.
- **🚨 Alarm actions as a flow.** Push notification, siren, sound, lights in your colour or blinking, scenes, repeating groups. Test every step on its own or the whole flow, with a result for each step.
- **📱 Push notifications included.** Alarm, armed, disarmed, battery low, sensor unreachable. Critical if you like, with buttons to acknowledge or disarm.
- **🛡️ Watches itself.** A self-test checks that sirens, speakers and phones still answer. External HealthCheck services tell you when Home Assistant itself falls silent.
- **📬 Delivery check.** On a schedule, Alarmageddon checks whether notifications really reach every phone, and reports the ones that stay silent.
- **🌡️ Monitoring.** Fridge too warm, cellar too damp: rules report values outside their limits and record each incident with its curve, never with the siren.
- **⏰ Routines.** Arm at night, disarm when the first person comes home. Only on real changes, never after a restart or a radio dropout.
- **🔑 Codes per person.** The log shows who armed and who disarmed. Codes are stored as a salted hash, never shown.
- **🏠 Stays at home.** No cloud, no account. Each alarm system is an ordinary `alarm_control_panel` entity, works with any radio and with the HomeKit Bridge.

## Up and running in three steps

1. **Install from the Marketplace.** Alarmageddon is in the default Marketplace (HACS): search for "Alarmageddon" or use the button below, download it and restart Home Assistant. Fallback, if the search does not find it (for example with an old version): HACS → three dots → "Custom repositories" → `https://github.com/Diegofuego871/ha-alarmageddon`, type "Integration".
2. **Add an alarm system** with the second button, or under Settings → Devices & services → "Add integration" → "Alarmageddon".
3. **Follow the assistant.** Open "Alarmageddon" in the sidebar; the setup assistant starts by itself and walks you through modes, sensors, code, notifications and alarm actions.

<p align="center"><a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open in HACS"></a> <a href="https://my.home-assistant.io/redirect/config_flow_start/?domain=alarmageddon"><img src="https://my.home-assistant.io/badges/config_flow_start.svg" alt="Add the integration"></a></p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/wizard-en.gif" alt="The setup assistant step by step: welcome, modes, sensors, presets, assignment, code, notifications, alarm actions, monitoring and the celebration at the end" width="100%" loading="lazy"></p>

## Security comes first

An alarm system has one job: to alarm when it matters, even when something else goes wrong.

- **When in doubt, alarm.** State, delays and running actions are saved at once and continue after a restart or a crash. An entry delay that runs out during a restart becomes an alarm.
- **Nothing holds up the siren.** Every device call has a time limit, a failing step never stops the rest, and disarming always stops everything and puts devices back.
- **Radio dropouts never fool it.** A closed door that drops off and comes back open counts as opened. Doors, windows and motion sensors that do not answer prevent arming.
- **Codes stay secret.** Only a salted hash, never shown, never in a backup or the log. Wrong codes lock for longer each time, also across restarts.
- **Only those who should.** Only administrators reach the panel. Buttons in notifications only work from the phone of a recipient.
- **Tested like a product.** More than 3,000 automated tests against two versions of Home Assistant, more than 150 interface test suites on computer and phone, and a mutation check that removes each of more than 1,000 safeguards and requires a test to fail.

## Why not just automations?

| | A pile of automations | Alarmageddon |
|---|---|---|
| Restart in the middle of an alarm | the running automation is gone | the alarm and its actions continue |
| A siren that does not answer | the automation waits | skipped after 10 seconds, the rest goes on |
| A renamed or missing device | silent until the alarm | the self-test reports it at once |
| Who did what, when | traces, if still there | a recording of every alarm, replayable |
| Setup | YAML, helpers, blueprints | an assistant and one panel |

Automations remain possible: every alarm system is an ordinary entity, and "Own action" in a flow calls anything Home Assistant can do. The [manual](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md#why-without-automations) also says what automations still do better.

## A closer look

### The alarm, live

A red band names the sensor that triggered, with "Acknowledge" and "Disarm". The same buttons come with the push notification.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-handy-en.gif" alt="An alarm live on the phone: entry delay, alarm, acknowledge" width="240" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-desktop-en.gif" alt="The same alarm on the computer: the timeline fills in the log" width="520" loading="lazy"></p>

### Floor plan and replay

Every alarm system has its own plan with as many floors as you like. Measurements show their value right on the plan, and a tap on a sensor shows state, battery and signal. The plan only displays: it never triggers anything.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-en.png" alt="The overview as a floor plan with lit areas, the floor strip and the card Active now" width="100%" loading="lazy"></p>
<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-mobile-en.png" alt="The floor plan on the phone with the legend and the button to edit the plan" width="300" loading="lazy"></p>

**The plan as a 3D model (beta).** The 3D model is built **automatically from your 2D plan**: the walls are raised, doors and windows become openings, and your sensors stay where you placed them. Afterwards you can adjust it: change wall heights, add or remove walls, set doors, windows, stairs and furniture, and crop it to the part you want. To switch it on, open the plan editor, tab "Plan image", chapter "3D model" and choose **"Create 3D model"**; then "Edit 3D model" opens the window for the adjustments, and with the lock open the overview switches between **2D | 3D**. The function is still in development: the model and its tools may still change.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-3d-model.png" alt="The floor plan as a 3D model: walls, openings, furniture and the sensors with their values on their places" width="100%" loading="lazy"></p>

The replay uses the plan as it was on the day of the alarm, with numbers for the order and the minutes before the trigger:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/replay-en.png" alt="Replay of an alarm on the plan: numbered sensors, dotted path, timeline and the list of events" width="100%" loading="lazy"></p>

### Cameras and PastVision

Every camera from Home Assistant can belong to all sensors or to single ones. In the log an alarm plays as a film, and an action sends images to the phone, in every phase. **PastVision** keeps the last seconds in memory all the time, like a body camera: the film starts before the alarm does. An alarm never waits for a camera. In the live image one tap takes you back by the last minutes at any time, on all cameras at once, as a film to watch and download. Plus full screen with zoom and picture in picture.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/camera-film-en.png" alt="Camera images of an alarm in the log: large image, play, slider in the colours of the phases and thumbnails" width="100%" loading="lazy"></p>

### What happens on an alarm

A flow of steps per mode: push notification, switch a device, play a sound, wait, scene, camera images to the phone, HealthCheck report or your own action. How long the siren sounds is decided by you alone, and devices return to their previous state when you disarm.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/actions-en.png" alt="Alarm actions as a flow: push notification, pre-alarm, siren on, wait, siren off" width="100%" loading="lazy"></p>

### Sensors at a glance

A tap on a sensor shows what it did: a chart over 3 hours to 30 days, the events with the state of the alarm system at that moment, battery and signal with their history.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/sensor-en.png" alt="Sensor view of a door: history with key figures and the list of events" width="100%" loading="lazy"></p>

### Monitoring

Next to the alarm, off by default: rules for a fridge that gets too warm, a damp cellar or bad air. They report "outside the limits" and "back to normal" and never trigger the siren.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/monitor-en.png" alt="Monitoring rules: fridge too warm with the flows outside the limits and back to normal" width="100%" loading="lazy"></p>

### Self-test and HealthCheck

The self-test checks regularly and after every save whether everything the alarm uses is there and reachable, with cause and fix for each problem. If Home Assistant itself fails, HealthCheck services outside (Healthchecks.io, Cronitor, Uptime Kuma and others) notice the missing life sign.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/selftest-en.png" alt="Self-test window with a missing siren, the explanation, causes and how to fix it" width="49%" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/healthcheck-list-en.png" alt="HealthCheck services with last life sign, interval and status" width="49%" loading="lazy"></p>

### Dashboard cards

Keypad, status and floor plan as cards for any dashboard ("Add card" › "Alarmageddon").

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/cards-en.png" alt="The cards Alarmageddon and Alarmageddon Status on a dashboard" width="100%" loading="lazy"></p>

### And a lot more

- **Several alarm systems** in one Home Assistant, each with its own modes, sensors, plan and accent colour.
- **Modes to choose:** "Home", "Away" and "Night", each one switchable, with its own delays and zones.
- **Your own sounds** next to the built-in ones.
- **Backups** of everything you set up, weekly by default, never with codes.
- **Six languages**, following Home Assistant or chosen by you: English, German and, since 2.41.0, French, Italian, Spanish and Russian. The four new ones are not proofread by native speakers and may have small flaws, in the wording or where a text is too long for its place. [Corrections are welcome](https://github.com/Diegofuego871/ha-alarmageddon/issues). The manual is in English and German.

## Honest limits

Alarmageddon is not a certified alarm system:

- If Home Assistant, the power, the network or the radio coordinator fails, there is no alarm. A siren with its own battery helps; a HealthCheck service at least tells you that Home Assistant is silent.
- How long a siren may sound is regulated differently from place to place. Check what applies to you and set the duration in the alarm actions.

## Apple HomeKit

1. Add the alarm entity to the HomeKit Bridge of Home Assistant (include the domain `alarm_control_panel` or the entity).
2. A HomeKit app (for example Apple Home) shows "Off" and the modes that are switched on.
3. With a code: HomeKit does not ask for it. Set it in the HomeKit Bridge configuration (`entity_config` → `code`) or as default code in the entity settings. Switching between modes while armed needs the code as well (can be switched off per alarm system under Configuration › Alarm system).

## Learn more

- **[📖 Manual](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.md):** every view and setting in detail, all safety mechanisms, entities, numbers and limits.
- **[Changelog](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.md):** what changed in which version.
- **Issues and ideas:** [GitHub Issues](https://github.com/Diegofuego871/ha-alarmageddon/issues).
- **Deutsch:** [README auf Deutsch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.de.md).
- **License:** see [LICENSE](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE).
