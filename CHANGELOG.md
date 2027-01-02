# Changelog

[Deutsch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.de.md)

All notable changes to this integration are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.60.0] - 2027-01-02

PastVision takes the place of the live image, and the notification with the camera image really shows an image.

### Changed

- **PastVision in the live window is a view of its own:** while you turn back, the live image is gone. At the top are the small images of all cameras to switch between, below them the film of the chosen one with all buttons. "Back to live image" takes you back. During that time Home Assistant fetches no live images either, which relieves small computers.
- **"One image every" only where it applies:** if every camera records video, this choice is gone. If a camera has no video, it is shown below "Record as video" and names that camera. With "Record as video" off it applies to all of them as before.
- **Texts:** the settings of PastVision and the log speak of recording and film instead of images. The head of an alarm with video says "Film" instead of a number of images, and the choice of the camera names the length of its video.
- **Memory:** if it is not enough for the chosen time before the alarm, the note now says how long it lasts.

### Fixed

- **Camera image in the notification:** on the iPhone, a long press on the notification opened the stream of the camera with the controls of a video instead of the image that was sent. It now shows the image, for the test image and for the action "Camera images to the phone".
- **Far too high estimate of the storage space ("About 21 GB of video per camera and alarm"):** a single fragment after a short break of the connection distorted it. What a camera sends is now measured over 20 seconds of real time.
- **Thumbnails of a video:** a slow interval for single images thinned them out.

## [2.59.0] - 2027-01-02

The film is now a real video: Alarmageddon records the video stream of the camera unchanged instead of picking single images from it.

### Added

- **Film as video:** if a camera has a video stream, PastVision records it unchanged, without decoding it. The film of an alarm and the one of PastVision in the live window are then the video of the camera, with every frame. In the panel it plays as a video, with slider, phases, thumbnails, speed and full screen as before.
- **Hardly any load:** only one keyframe of the camera every few seconds is still decoded. Measured with a rebuilt camera at 2304 × 1296 pixels, H.265 and 20 frames per second, that is about 3 percent of a processor core instead of about 20. With an eighth of a core, where so far only half of the images arrived and up to 25 seconds late, the video has no gaps.
- **Devices that cannot play the video format** get images instead: the panel asks the browser, and if a video fails anyway, the film falls back to the images by itself. The server then computes denser images from the video on request (at most half a second apart) and shows how far it is. This happens once per film and takes a while on a small computer.
- **Download film:** in the log, "Download film" downloads the video of an alarm, in the live window the one of PastVision: the file of the camera at its full frame rate, also on devices that cannot play it.
- **Switch "Record as video"** in the camera settings, under PastVision (on by default). Switched off, PastVision records single images at the set interval as up to 2.58.0.
- **The reason is shown:** if the video of a camera cannot be recorded, the live window says why (for example "its video stream does not answer" or "its video format is neither H.264 nor H.265"), and the Home Assistant log names it once. The camera then records single images as before.
- **Already during the alarm** the first part of the film is there as a video, with the time before it; at the end it becomes one single file.

### Changed

- **Images next to the video:** with video, Alarmageddon stores one image per keyframe of the camera (mostly one every 2 to 4 seconds) instead of one at the set interval; while only PastVision is standing by, one every 10 seconds. They serve as thumbnails, for tiles, monitoring and notifications. "One image every" still applies to cameras without a video stream and to the images a device gets instead of the video.
- **Live image:** while someone is watching, Alarmageddon decodes the same recording for one image per second, without a second connection to the camera. If the computer is too slow for that, the live image shows a new image per keyframe of the camera and says so; the film is not affected.
- **Storage space:** a video takes as much space as the camera sends. The settings estimate it from the films that already exist; before that they assume 300 KB per second, which with 2 minutes and 30 seconds before is about 44 MB per camera and alarm. Check whether the storage space you set is enough for your cameras.
- **Network:** for the video, a video connection stays open all the time to every camera PastVision runs for, also to cameras that so far delivered single still images. If you do not want that, switch "Record as video" off.
- **No sound:** the recording only takes the picture, never the sound.
- **When it stays with single images:** for cameras without a video stream, for a format other than H.264 or H.265, and when the camera sends a keyframe less often than every 8 seconds.

## [2.58.0] - 2027-01-02

Not released; included in 2.59.0.

Four images per second, and a clear word when the computer cannot keep up.

### Added

- **Four images per second:** "One image every" now also offers 0.25 s. This needs twice the storage space of 0.5 s; the settings show how much.
- **Hint when the computer cannot keep up:** to pick single images from a video stream, Home Assistant has to decode every frame of the camera. A small computer cannot do that for several high-resolution cameras: images then arrive seconds late and with gaps. The live window now says so, with what helps: a lower resolution or fewer frames per second in the camera, or PastVision only when armed.

## [2.57.0] - 2027-01-02

The film of an entry delay can stay, even when you disarm in time.

### Added

- **Keep the film when disarmed in time:** new switch under Configuration › Alarm system › Cameras › Settings, right below "From the entry delay on", off by default. Turned on, the event "No alarm, disarmed in time" in the log keeps its film: the time before it (PastVision, as set) and the entry delay. Keep in mind that every coming home with an entry delay is saved this way.

### Changed

- **Full storage space:** films of entry delays that never became an alarm are removed first, the oldest first. Only when none of them is left do the films of the oldest alarms go. Frequent coming home therefore never pushes out the film of a real alarm.

## [2.56.1] - 2027-01-02

Not released; included in 2.57.0.

### Fixed

- **Camera images came late after a faster rhythm was asked for:** if the live image was opened or an alarm began exactly while a camera was delivering an image, the camera kept its slower rhythm for one more pause (with PastVision set to 10 s, up to 10 seconds without a new image). The faster rhythm now applies at once. Only cameras that deliver single still images were affected, since 2.56.0.

## [2.56.0] - 2027-01-02

Camera images in a clean rhythm, and a bigger live window on the computer.

### Changed

- **Live window on the computer:** it now uses the screen. So far it was at most 1180 × 900 pixels, whatever the size of the monitor.
- **"Picture in picture" only on the phone:** the button is no longer shown on the computer.
- **A lost video stream is noticed sooner:** after 6 instead of 10 seconds without an image, and a connection that had been running well reconnects at once.

### Fixed

- **Images in a clean rhythm:** PastVision and the images of an alarm now follow the clock of the camera, on a fixed grid. So far the moment an image arrived over the network counted. A camera on Wi-Fi delivers in bursts: instead of one image every 0.5 s the gaps were between 0.3 and 0.9 s, and a quarter of the images were missing. Measured with a test camera, every image is now there, also when the network stalls for seconds.
- **Rhythm slightly too slow:** with a camera that delivers 15 images per second, "every 0.5 s" was in fact every 0.53 s. On average the rhythm is now exact.
- **The time of an image is the time it was taken,** no longer the time it arrived. The images in the film of an alarm and in PastVision are therefore evenly spaced.
- **No gap when the connection to a camera is renewed:** when PastVision needs smaller images at night or a faster rhythm, the new connection now takes over only once it delivers. Before, a few seconds were missing every time.
- **Uneven single images:** a camera that delivers its still images sometimes fast and sometimes slowly is now read through its video stream, if it has one. Single images are due on a fixed grid, so a late one no longer delays all the following ones.

## [2.55.0] - 2027-01-02

Not released; included in 2.56.0.

Hide the camera tab right where you see it.

### Added

- **"Hide tab" in the empty camera view:** if you have no cameras and do not want any, you can now hide the tab "Cameras" right there, next to "Add cameras". It applies at once and to all alarm systems. The message afterwards has "Undo" and names the place where you turn the tab on again: Configuration › Alarm system › Cameras › Settings.

## [2.54.0] - 2027-01-02

Cameras are easier to find, and the camera tab is your choice.

### Added

- **Cameras in the setup wizard:** the list "More features" at the end now has a row "Cameras". The round arrow opens Configuration › Alarm system with the window "Cameras", and closing the window brings you back to the wizard.
- **Show the camera tab:** new setting under Configuration › Alarm system › Cameras › Settings, on by default. Turned off, the tab "Cameras" is gone from the overview, even with cameras; cameras, PastVision and notifications keep running. The setting applies to all alarm systems and is part of the backup.

### Changed

- **Tab "Cameras" always visible:** the overview now shows it without a camera too. It then says that this alarm system has no cameras yet, with the button "Add cameras".
- **Button "Settings" of the cameras** is now there without a camera too. Without a camera it only holds the setting for the tab.
- **"What is in the backup?"** now names the cameras too: assignment to sensors, order, settings and display names. They were already saved before. Images and films of the cameras are not included.

### Fixed

- **Back to the wizard after saving:** if you closed a window from "More features" right after saving, you sometimes did not get back to the wizard, because Home Assistant was still reloading the alarm system. The panel now waits until it is back.
- **"Layout of the overview" on the phone:** with the tab "Cameras" the texts of this choice in the window "View" ran into each other.
- **Filters above the cameras:** on the phone the tab "Cameras" showed the fields for alarm system, area and type of the sensors, although they have no effect there. They are now hidden, as on the computer.

## [2.53.0] - 2027-01-01

PastVision in the live image shows all cameras at once.

### Added

- **PastVision with all cameras:** a tap on "PastVision" in the live image now holds the last seconds of every camera PastVision runs for. The chosen camera plays large, and the small images under "All cameras" run along at the same moment while you play, step or drag the slider. Tap another one and the large image shows it at the same point and keeps playing. "Download image" and "Download film" always apply to the chosen camera.

### Changed

- **Small images with a sign:** while the film is open they carry the sign of PastVision. If a camera has no image at that moment, it says "No image", never one from another moment.

### Removed

- **State of the sensors in the live image:** the labels of the assigned sensors are no longer below the live image. You see and change which sensors belong to a camera under Configuration › Alarm system › Cameras and in the sensor view.

## [2.52.0] - 2027-01-01

Sort your cameras, and tidier PastVision settings.

### Added

- **Sort cameras:** in the "Cameras" window, drag a camera by its handle to its place, or use the arrow keys on a keyboard. The order is saved at once and applies everywhere: in the overview, in the live image, in the selection of the actions and for the film in the log. The alarm system does not reload for this, and PastVision keeps its images.

### Changed

- **Pause instead of stop:** the film of a camera and "Play on the plan" show the pause symbol while playing, because they stay where they are and go on from there.
- **PastVision settings:** you choose "Before the alarm" and "From the alarm on" right below the timeline, side by side. Everything is in one block without dividing lines, and "How long is the film?" comes last.
- **Runs:** "Always" shows a green and a red shield (not armed and armed), "When armed" only the red one, as in the self-test.

## [2.51.0] - 2027-01-01

"Image to the phone" is now an action that works in every phase.

### Added

- **Action "Camera images to the phone":** listed under "Camera actions" as soon as the alarm system has a camera. It works in every phase (when arming, in the delays, on a silent alarm, in the alarm, afterwards and when disarming) and in action groups. You choose the cameras (automatic or a selection), 1, 3, 5 or 10 images per camera, the interval (3, 5, 10 or 30 seconds), own recipients, and whether every image stays or replaces the one before.
- **Test run and self-test know the action:** the test run names a camera that delivered no image; the self-test reports when a chosen camera no longer belongs to the alarm system.

### Changed

- **Settings of the cameras:** "Image to the phone" is gone from there. If it was on, the update gives every mode the action with your number and interval, so an alarm sends the same images as before. If it was off, it stays that way.
- **New cameras send nothing by themselves:** add the action for that. As long as no action sends images, the chapter "Cameras" shows a hint with a link to it.
- **"Always active" without own actions, in an alarm while the system is not armed:** no image goes to the phone here any more until you add the action there. The update does not add it by itself, because an own flow replaces the one of the mode.

## [2.50.0] - 2027-01-01

Not released; included in 2.51.0.

Cameras, part three: PastVision as its own button, the chosen interval is kept, picture in picture and zoom.

### Added

- **Button "PastVision" in the live image:** one tap goes back by the chosen time at any moment. The film is below the live image, to play and to download; the live image keeps running.
- **Picture in picture:** the live image of a camera in a small window, even when you leave the app. Only for cameras with a video stream, without sound; it takes a few seconds to start and sometimes needs a second tap.
- **Zoom in full screen:** two fingers apart, one finger to move, double tap; on a computer mouse wheel, drag and double-click. Up to six times, for the live image and films.
- **"Before the alarm: nothing":** if you like, the film only starts with the alarm.
- **Real interval:** if a camera itself delivers images more slowly than set, the live image says so.

### Changed

- **One switch for everything:** as long as PastVision is on, every alarm saves its film. The separate switch "Save images of the alarm" is gone. The update keeps your choice: if saving was off, PastVision is off now; if only saving was on, PastVision is on with "Before the alarm: nothing".
- **Settings of the cameras:** in chapters with a title and a bar. The graphic "Before the alarm / From the alarm on" is always visible, the "i" only holds the text. PastVision has its own symbol: a camera with an hourglass.
- **Memory for PastVision:** at most 192 MB per camera, 64 MB before; still at most 256 MB for all of them together and never more than an eighth of the memory.

### Removed

- **"Pause" in the live image:** replaced by the button "PastVision".

### Fixed

- **Interval of the films:** with large images, for example at night, PastVision did not keep the chosen interval (for example one image every 3 instead of every 0.5 seconds). The interval now stays, and the images are compressed a little more for it.
- **Blue lines at text fields:** while typing, all fields show the frame of Alarmageddon instead of the cut-off blue frame of the browser.

## [2.49.0] - 2027-01-01

Cameras, part two: pause and rewind the live image, in full screen, with up to 5 minutes of the past, and tidied settings.

### Added

- **Pause in the live image:** "Pause" keeps what the camera has just seen. Jump back, play it, download one image or everything together as a film (MP4).
- **Full screen in landscape:** for the live image, the paused one and the film of an alarm. If you hold the phone upright, the image is turned, even with the rotation locked; on a computer it is the real full screen.
- **PastVision up to 5 minutes:** besides 10 seconds, 30 seconds and 1 minute there are 2, 3 and 5 minutes. This needs more memory (at most 64 MB per camera and 256 MB for all of them together, on a small computer at most an eighth); if it is not enough, there are fewer images from further back.
- **Selectable storage space:** 250 MB, 500 MB, 1, 2, 5 or 10 GB per alarm system. The backups of Home Assistant contain the images and grow with them.
- **Display name per camera:** the pencil at the title of a camera, just like for the sensors. It applies in the panel, in the log and in notifications.
- **Test image with recipients:** you see who gets the image in an alarm, and choose who gets the test image.
- **"How long is the film?":** an explanation you can open shows with your values what the time before the alarm and the time from the alarm on mean, and what happens with several alarms.

### Changed

- **Chapter "Cameras":** it only has the buttons "Add" and "Settings" now. The list of cameras and all settings are in a window of their own with two tabs.
- **Limit per alarm system:** the storage space for camera images now applies per alarm system; so far it was 500 MB for all of them together. At least 500 MB always stay free on the disk.

### Fixed

- **Buttons on the phone:** a single button is only half a row wide and stands on the left, two buttons share the row exactly in the middle, everywhere in the panel.
- **"Live" badge:** when opening, it was briefly on the last saved image. Now it only appears with the first image from right now.

## [2.48.1] - 2027-01-01

Not released; included in 2.49.0.

Messages that never reached an iPhone away from home now arrive, among them the camera image.

### Fixed

- **Messages that did not reach an iPhone:** the camera image (with a longer camera name), "Further sensor during the alarm" and the silent alarm carried an identifier of more than 64 bytes. Apple rejects such a message completely; only the log of Home Assistant had a line about it ("apns-collapse-id"). At home on the Wi-Fi they could still arrive, because the app then talks to Home Assistant directly. The identifier is now always short enough. The alarm message itself was never affected.
- **Camera image:** it now appears on the iPhone as a banner and on the lock screen, still without sound. Until now iOS put it silently into the notification centre.
- **Test image:** it now goes to the same recipients as the image of an alarm, including those chosen in the push actions. Until now it only went to the recipients of the "Alarm" message.

## [2.48.0] - 2027-01-01

See what is going on: during an alarm, cameras show images on the phone, in the log and live in the overview. With PastVision the seconds before it are included.

### Added

- **Cameras:** under Configuration › Alarm system, new chapter "Cameras". Every camera of Home Assistant can be added; it belongs to all sensors or to a selection. In the sensor view, tab "Device", you also see and change which cameras belong to a sensor.
- **Image to the phone:** after the alarm message, the image of the camera comes as its own, silent message, three in a row if you like. The alarm message stays as it is and goes out at once; an alarm never waits for a camera.
- **PastVision:** keeps taking images from every camera and discards them again, like a body camera. An alarm then includes the 10, 30 or 60 seconds before it, and the camera is already connected. Until then the images are only in memory. Runs always or only when armed, and can be switched off per camera.
- **Film in the log:** the images of an alarm play in the new section "Camera images", with up to two images per second, in the colours of the phases, with thumbnails, download and deletion. If the system is disarmed in time during the entry delay, no image remains.
- **Cameras in the overview:** a fourth tab next to list, cards and plan as soon as there is a camera. A tap opens the live image, with the state of the sensors it belongs to.
- **Monitoring of the cameras:** Alarmageddon checks at intervals whether every camera delivers an image and reports "Camera without image" as a maintenance message. The status tile and the self-test name it too. A camera that is switched off is not a failure.
- **Load and space:** PastVision makes the cameras send all the time, which loads the network and the processor. For cameras with a battery, PastVision and monitoring are therefore off when you add them. The images are in the folder `config/alarmageddon_cameras` (at most 500 MB) and therefore in the backups of Home Assistant. The backup in the panel contains the settings of the cameras, never images.

### Fixed

- **Cards of the notifications:** in the orange line ("No recipient · below 20 % …") the words were too far apart.

## [2.47.1] - 2027-01-01

The entry delay of a sensor can now really be set per mode.

### Fixed

- **Entry delay per mode:** with "Settings per mode" switched on for the sensors, the switch "Entry delay" of a sensor still changed all modes at once. It now applies only to the mode of the selected tab: the front door can have an entry delay in "Away" and trigger at once in "Night". Existing settings stay as they are until you change them.
- In the "Always active" tab the switch is locked, because an always active sensor triggers at once anyway.
- In the settings of a sensor, the line "Own value … back to the basic value" was cut off on the phone.

## [2.47.0] - 2026-12-31

When a sensor responded is now in the chart, too.

### Added

- **Time on the bar:** in the alarm view of the log every bar carries the time since the start, for example "+3 s" or "+8 s", as in the list below. From one minute on, the phone shows the short form "+1:50". On a short bar the time is next to it; if several are very close together, the tooltip shows it.

## [2.46.0] - 2026-12-31

At a glance: what happened in which phase, and was it an alarm at all?

### Changed

- **New alarm view in the log:** one column per phase (entry delay, alarm, end), stacked on the phone, each with its name, start and duration. A band with the same phases and colours sits above the chart of the sensors.
- **"No alarm, disarmed in time":** if you disarmed during the entry delay, the title now says so. Until now every recording was called "Alarm". The end names who disarmed or acknowledged.
- A sensor responding and calming down is one entry with its duration, for example "open for 1 min 35 s". Device actions are written in words, for example "Turn on" instead of "light.turn_on".
- "Play on the plan" is now at the bottom with the other buttons.

### Fixed

- The log called every tone "alarm sound", including the pre-alarm during the entry delay. It now shows the right name and sound, for example "Pre-alarm (Warning)", also in the CSV export and when playing on the plan.

## [2.45.0] - 2026-12-29

Blinking twice as fast.

### Added

- **Rhythm of 0.5 seconds:** "Blink" can now switch every half second, as a button or typed in; other half values such as 1.5 work too. How evenly it blinks depends on how fast the lamp and its bridge react.

## [2.44.0] - 2026-12-29

Not released; included in 2.45.0.

Test the whole flow: every phase, every group and every step, with a result for each.

### Added

- **Test actions, in full screen:** the window now shows every phase of the flow, from arming to disarmed, with its message and its steps. Switch off whole phases, whole groups or single steps, also inside a group. Everything is selected at first, deactivated steps never run, and the selection is never saved.
- **Two ways to test:** "Step by step" runs every selected step one at a time for at most 10 seconds and leaves out waits and repetitions, so every step gets its turn. "As in an alarm" keeps the real waits and repetitions, for at most 60 seconds per phase.
- **See what happens:** each step shows whether it is running, was accepted, failed or was skipped. You can skip a step or a phase and stop at any time.
- **Result with cause:** for example "Hall light: not available" or "No answer within 10 s". Run a single step again with one tap.

### Changed

- **"Deactivated" in red:** the pill on a deactivated step or group is now filled red, so you see it at first glance, in the list and in the test window.
- **Button "Test actions":** it now has an icon and text on the phone too, and also tests a flow that only has messages. The setup wizard uses the same window. To make room, "Undo" and "Redo" in the bar at the bottom of the actions show only their icon on windows up to 1500 pixels wide.
- **Messages are part of the test:** the messages of the phases go to their real recipients, health check reports to their service. After the test the devices are put back as they were, except locks, valves, scenes and scripts. Arming, disarming, a silent alarm or an alarm ends a test at once.

### Fixed

- **Lists for choosing devices and sensors:** they no longer slide sideways when a name or an entity ID is long. The text wraps instead, and the list only scrolls down.

## [2.43.0] - 2026-12-29

Lights in colour, blinking in one step, and a test that runs only what you select.

### Added

- **Colour:** "Switch device" sets the colour of a light when switching it on, with six ready-made colours or one of your own. Shown for lights that support colours.
- **Blink:** lights, sockets and switches blink in one step, with a rhythm of 1 to 60 seconds, for a fixed time or until the alarm system is disarmed. After that the device is as it was before. No more groups of on, wait and off.
- **Choose what to test:** "Test" now first opens a window with all steps selected. Untick single steps, for example the siren, and run the rest. The same applies to the test in the setup wizard. The selection is never saved: a real alarm always runs all active steps.
- **Deactivate a step:** every step and every group has the button "Deactivate" at the bottom of its window, for example to prepare something. It is greyed out in the list and does not run, not even in a real alarm, until you press "Activate". A warning says so before.

## [2.42.0] - 2026-12-24

Choose the language of Alarmageddon yourself.

### Added

- **Language:** under Configuration › Alarm system › General you choose the language: "Automatic" (default, follows Home Assistant as before), English, German, French, Italian, Spanish or Russian. It applies to the panel, the dashboard cards and the notifications, for all alarm systems and all users, and takes effect as soon as you save. Date and time follow it too, with the country set in Home Assistant. The names of the entities and the dialogs of Home Assistant keep following Home Assistant.
- **Backup:** the chosen language is part of it. A backup without a language leaves the setting as it is.
- **Attribute `language`** on the alarm system, only while a language is chosen: this way the cards follow it for users without administrator rights too.

## [2.41.0] - 2026-12-24

Alarmageddon speaks four more languages: French, Italian, Spanish and Russian.

### Added

- **French, Italian, Spanish and Russian:** the panel, the dashboard cards, the push notifications and the texts in Home Assistant, chosen automatically by the language of Home Assistant. Until now these languages got English. Any other language still gets English. The new languages are not proofread by native speakers and may have small flaws, in the wording or where a text is too long for its place; [corrections are welcome](https://github.com/Diegofuego871/ha-alarmageddon/issues). README and manual stay in English and German.
- **Thank you:** the French texts are based on the contribution of [pascalwillocq](https://github.com/Diegofuego871/ha-alarmageddon/pull/2).

### Changed

- **If your Home Assistant runs in one of these languages:** push notifications and the displayed names of the entities of Alarmageddon change to it with the update. Entity IDs, settings, automations and texts you wrote yourself stay as they are.
- **Changing the language** of Home Assistant takes effect in the open panel right away.

### Fixed

- **Help texts:** three explanations of the self-test and the hint "Hardly any walls were found" in the 3D model named options that no longer exist. The English texts about critical messages now say clearly that they also sound with "Do Not Disturb" on.

## [2.40.0] - 2026-12-23

The second part of the fixes from the review of the code: the alarm during a restart and with devices that are still busy, the reception check, saving in the panel and less load.

### Changed

- **Different device types in one "Switch device" step:** "Turn on" now also opens covers and valves and locks locks, "Turn off" closes covers and valves and leaves locks as they are. Until now a mixed step skipped them without a message. A mixed step never unlocks a lock. **Please check if you have such steps:** their covers now move.
- **"Arming not possible":** the same message for the same mode and the same sensors comes at most once a minute, also in the log. Another open sensor and a tap on "Try again" are reported at once.
- **Reception check after a restart:** an interrupted check starts over if its check time is at most 12 hours ago, otherwise the self-test reports it as overdue. Until now it counted as done without a result.
- **Statistics of the sensors:** they are written every 10 minutes instead of every 30 seconds, which is easier on the storage. After a power cut at most those minutes are missing from them.
- **Less load:** during an alarm the open log transfers only that alarm, a running monitoring incident writes only itself, and previewing and restoring a large backup no longer blocks Home Assistant.

### Fixed

- **Restart in the middle of an alarm:** if a siren, a speaker or a phone is not ready yet while Home Assistant starts, its step or its alarm message follows as soon as it is there (up to 2 minutes after the start). Until now both were lost. A flow that was already finished no longer repeats its last step after a restart or after saving.
- **Alarm while a device is still being switched back:** if a sound or an "undo after a time" is just ending, its end no longer switches off or turns down the siren or the speaker of the alarm, also with a slow speaker and when saving in the panel. After disarming, every device is as it was before the sound.
- **Alarm without actions of its own:** it no longer leaves a device switched on that a test or another flow had switched on.
- **Sensor drops out during the alarm:** it is reported after acknowledging; with "failure counts as alarm" it then triggers once more. Until now the failure went unnoticed.
- **Coloured lights:** after the alarm they have their previous colour again; until now they stayed in the colour of the alarm.
- **Reception check:** saving in the panel no longer cuts off a running check. After restoring a backup it follows its schedule again (until now it was shown as on but never ran). A phone you take out of the group no longer stays as "did not confirm".
- **Self-test:** it now notices if a single member of a recipient group does not get a message. Saving in the panel no longer triggers a second message for the same problem, and the health check services no longer get a false "ok" meanwhile. With several alarm systems it no longer stops when one is removed while another is loading.
- **Monitoring "outside" with a return margin that is too large:** such a rule never ended after it had triggered once. New ones can no longer be saved, existing ones end once the value is in the middle half of the range.
- **Own entities as a sensor:** "Ready to arm" and other entities of Alarmageddon can no longer be chosen as a sensor of an alarm system; this kept Home Assistant busy in an endless loop. They are removed from existing setups at the next start.
- **Plan editor and 3D model window:** changes you make while it is still saving stay open instead of being lost. If saving in the 3D window fails, nothing of it stays behind in the plan editor, and you can tap "Save" again. The prompts before "Reset corrections" and "Detect again" now also name furniture and stairs.
- **Missing plan image:** very narrow or flat plans keep their rooms and sensors too, an unreadable plan never costs its images any more, and a backup that lacks a plan image can still be restored (without that image).
- **"Actions" tab without the "Away" mode:** it starts at the first available mode; until now you edited an invisible list and the changes were lost on saving. An old flow of a switched-off mode no longer counts as an unsaved change.
- **Switching the alarm system:** the panel now also asks in the overview and the log before it discards unsaved changes of the configuration.

### Security

- **"Silence alarm sound" on a locked phone:** if acknowledging asks for the code, the iPhone now asks for Face ID or the passcode for this button too.
- **Sounds:** they are sent to media players in small pieces; many requests at the same time no longer fill the memory of Home Assistant. The sound itself is unchanged.

## [2.39.1] - 2026-12-23

Not released; included in 2.40.0.

Fixes from a complete review of the code. Operation, texts, entities, services and settings are unchanged.

### Fixed

- **A switched-off mode keeps its sensors:** if you switched off a mode (such as "Night") and then saved the sensors, its sensor list was emptied; switched on again, it could be armed but monitored nothing. Lists that are already empty do not come back: if you have switched a mode off and on again, please check its sensors. In addition, the sensors could no longer be saved if one with an entry delay was only in the switched-off mode.
- **Alarm sound on a speaker that is just ending another tone:** if the alarm triggered exactly while an exit tone or an arming tone ended, the old tone could switch off the shared speaker or turn it down in the middle of the alarm. The alarm sound now keeps its speaker and its volume, also if the flow waits for the old tone ("Until the sound ends") and when another device answers slowly. After disarming, the speaker is back as it was before the tone.
- **Alarm message to a recipient group:** it was lost if the alarm began while the system was reloading or Home Assistant was starting, or if another system was being removed at the same time.
- **Test and real alarm at once:** the end of a test no longer switches off the siren of an alarm that begins at that moment.
- **Changing the mode while a tone ends:** the arming actions no longer overwrite an alarm that has just begun, and the actions of the new mode run to the end. Two arming commands at the same time no longer restart the exit delay.
- **Custom sounds:** a damaged entry no longer takes the panel and the plan down with it, an empty WAV file plays the default sound, and built sound files leave memory again.
- **Plan:** if the file of a plan image is missing, the other floors are no longer lost (exception: very narrow or flat plans). The dashboard card recovers from a failed load, "Undo" gives the next arrow key a step of its own, and saving in between in the 3D window no longer leaves a false conflict behind.
- **Panel:** deleting and moving also work if new data arrives while the question is open, and never hit another action. The logs of HealthCheck and the delivery check no longer show the data of the wrong entry after switching quickly.

### Changed

- **Smaller download in HACS:** documentation images and mockups are no longer part of the archive (about 5 instead of 168 MB).
- **Less work in the browser:** the 3D floor, the still image of the neighbouring floor, the replay and the log only redraw when something changed; the dashboard cards load their modules at the same time.

### Security

- **Diagnostics:** credentials in the data of an action are now also redacted for key names that were not recognised before.
- **Dashboard card:** normal users only receive the parts of the 3D model that the card draws.
- **Sound files without sign-in:** an absurdly long number in the address no longer causes a server error.

## [2.39.0] - 2026-12-21

### Added

- **3D model: TV set on the wall or on furniture** (wish of the user: "a TV, wall-mounted or on furniture"): "TV set" in the category "Living", the screen alone without the lowboard of "TV". Placed on a piece of furniture (its centre on it), it stands on its top on a foot and faces the same way as the furniture, also when that is flipped; elsewhere it hangs on the nearest wall on a bracket, the middle of the picture at 1.25 m, and faces into the room. The picture is 16 : 9 over almost the whole width and never reaches the ceiling. Like a plant it moves along with its furniture and never takes over the furniture's "Flip"; "Turn 90°" turns it, "Flip" is not needed.

## [2.38.0] - 2026-12-21

### Added

- **3D model: duplicate furniture** (wish of the user: "in exactly the same size"): a selected piece of furniture or staircase has "Duplicate" next to "Delete". The copy has the same size, direction, own height and railing, sits right next to the original (along its longer side first) and is selected, ready to be dragged or moved with the arrow keys. Ctrl+D (Cmd+D on a Mac) does the same.
- **3D model: arrow keys** (wish of the user: "in the smallest possible steps"): on a computer the arrow keys move the selection (furniture, staircase, opening, drawn wall) by one plan unit, the smallest step there is, with Shift by ten. A series of key presses is one step for "Undo". A click on the map gives it the keyboard focus, and after a button of the selection (for example "Duplicate") the map takes it over, so the keys (also Delete) now always reach it.
- **3D model: right-click menu** (wish of the user: "in addition to the buttons, desktop only"): right-clicking a piece without dragging selects it and opens a small menu with the same actions as the buttons of the selection, "Duplicate" and "Delete" (on a wall piece "Remove"). Escape or a click elsewhere closes it; dragging with the right button still moves the map. Not on a phone.
- **3D model: a plant can stand on furniture** (wish of the user): if the centre of a plant is on a piece of furniture, it stands on its top surface (for example a sideboard or the top shelf of the shelving), without its own shadow on the floor, and never grows past the ceiling. Moving the furniture (dragging it or with the arrow keys) takes the plants on it along; resizing or turning it does not. On the map the plant is drawn above the furniture, and a click selects the plant. A plant has no "Turn 90°" and "Flip" (they changed nothing), so it never takes over the "Flip" of the furniture below it.
- **3D model: shelving and kitchen island** (wishes of the user: "cellar shelf", "an island without sink and hob"): "Shelving" in the category "Bedroom", an open rack of untreated pine with bays of about 85 cm, ladders with rungs and steel feet, 1.8 m high by default and with its own height like the wardrobe. "Kitchen island" in the category "Kitchen": base, cabinets with fronts and the stone worktop of the kitchen unit, without sink, hob and wall cabinets; the worktop overhangs at the back.

### Changed

- **Tests:** the second test environment (Home Assistant 2026.10) pins `habluetooth` to the version of Home Assistant; a new release broke every test there.
- **Plan: the lock stays visible while scrolling** (wish of the user: "stick and slide down"): on a computer the lock of the plan sticks at the top of the page, level with "Active now", and slides along until the card ends. On a phone and on the dashboard card it stays in the head of the card.

## [2.37.1] - 2026-12-20

### Fixed

- **Plan in 3D: the first swipe after opening showed the neighbouring floor flat** (report of the user): with two floors in 3D, the first swipe after opening the app showed the neighbouring floor briefly as a flat plan before it changed to 3D; only from the second swipe on did it slide in as 3D. A floor slides along as 3D with a still image of its model, and that image only existed after the floor had been shown in 3D once; its model was only computed when the floor was chosen. The overview now starts the models and plan images of the floors to the left and right that are shown in 3D right away, and draws their still images as soon as it is idle (never while you swipe or turn); the visible floor does not change, and nothing on the page moves. A still image is drawn again when a sensor or zone on that floor changes. A neighbouring floor in 3D now slides in as 3D from the first swipe, once its model is ready (in the test setup about 0.7 seconds after the 3D view appears; on a large plan the detection can take longer). If the floor you are looking at is shown in 2D, the neighbour still slides in flat, but its model is ready and it stands in 3D as soon as it arrives.

## [2.37.0] - 2026-12-20

### Added

- **3D model: TV and plant** (wish of the user): two more pieces of furniture in the category "Living". The TV stands on a white lowboard with an oak top, fronts and feet; the screen sits on a stand and faces the front ("Flip" turns it to the other side), up to 1.45 m wide. The plant stands in a terracotta pot with soil and grows taller with its size (0.5 m wide about 1.1 m high, at most 1.9 m); its leaves are layered in two greens. On the map the TV shows its lowboard with the screen as a dark bar, the plant a round pot with leaves.

## [2.36.2] - 2026-12-20

### Fixed

- **Tab bars: a tap right after dragging the capsule was lost** (report from the sister project UniFi Dynamic Clients, which shares this building block): after dragging the capsule with a finger, the bar ignored the next click for half a second, expecting the click the browser sends after a gesture. After a finger movement the browser often sends none, so a real tap on another tab within that half second did nothing. A new touch now always starts a new gesture.
- **Tab bars on dashboard cards: the capsule no longer followed a change of width after the card was removed and added again** (same report): when the dashboard took a card off the page and put it back (for example when switching views), its tab bar stayed registered with the old size observer, and the capsule sat next to its tab after the next change of width (turning the phone). The bar is now registered again, and the capsule is aligned right away.

## [2.36.1] - 2026-12-19

### Fixed

- **Detect rooms: a free-standing staircase no longer splits its room** (wish of the user): a staircase drawn with lines, a table or a railing in the middle of a room made the room a ring around it, and the ring fell apart at its narrow places into two rooms. A small wall piece that touches the outside nowhere is now ignored when rooms are searched. A partition between two passages still divides: a piece that comes close to a wall at both ends is kept.
- **Detect rooms: slightly rotated or scanned plan images** (wish of the user): a thin stroke (kitchen counter, furniture) became a band three cells wide in such an image and counted as a thick wall. A room then ended at the kitchen counter instead of at the wall, and a piece of furniture cut a room in two. The length of a thin stroke now counts without the wall it hangs on, and a single dark spot where two thin strokes meet is no longer a thick wall. Still a limit: the hatching of a staircase in a noisy scan can narrow a hallway so that it is found as two rooms.
- **Detect rooms: plan inside a drawn sheet frame**: the strip between the frame and the house counted as the only room (the whole sheet), and every real room was dropped as "inside a larger room". The rooms are now found as without the frame.
- **Detect rooms: a narrow second room** (bathroom, hallway) next to one large room is no longer dropped as a door pocket.

## [2.36.0] - 2026-12-19

### Added

- **3D model: new detection with continuous walls** (wish of the user: "small parts inside a wall run are suddenly detected as single parts, are higher than others, or cause trouble when inserting windows"): the detection of the 3D model was rebuilt. It first looks for straight wall runs, through their doors and windows, and gives every run one cross-section. A wall is now one piece between its openings; breaks remain only at corners, where a wall ends at another one, and where the thickness really changes. A wall that another wall meets in a T stays one piece. Pillars and a chimney block on a wall are pieces of their own, the wall runs on below them.
- **Windows as deep as their wall** (wish of the user): an opening is a section of its wall run and exactly as deep as the wall. Glass lines and the line of a window sill no longer stand in the window as paper-thin walls of full height, so a window in 3D is a window and no longer walled up.
- **Lintel, parapet, glass and frame follow the height of their wall** (report of the user: "higher than others"): in a wall with its own height nothing stands up to the ceiling any more above a door or window; an opening turned into a wall is as high as its wall, and so is a window set by hand. If the wall is hidden, its window draws nothing either. "Whole run" now means the whole straight wall, also to the left and right of its doors and windows. A tap with "Remove" therefore removes the whole wall section between two openings or corners; for a part of it, draw a rectangle.
- **"Switch" for existing models**: a model from an earlier version keeps the old detection, because its corrections are points on the old pieces. The chapter "3D model" in the plan editor shows "Better detection available" with the button "Switch": it converts the corrections (one step for "Undo", saved only with "Save"). Furniture, openings and walls set by hand, cut-outs, scale and settings stay; kind, flip and link of an opening move to the new opening; a fully hidden piece stays hidden, a hidden part of a now longer wall is cut out there (never below a wall you drew over it); a height or a block goes to the wall whose larger part had it; an area stays an area if it still means the same. A message says how many corrections no longer fitted. A new model and "Detect again" use the new detection right away.

### Changed

- **Slightly rotated or scanned plan images**: the old detection took paper-thin strips along a wall for windows or passages and split walls into many steps; the new one keeps the real openings (a strip without a real gap through the wall is wall) and needs far fewer pieces. A curved line (a hedge) still consists of steps, in about half as many pieces.

## [2.35.0] - 2026-12-19

Not released; included in 2.36.0.

### Added

- **"3D" badge on the tab "Plan image"** (wish of the user): in the plan editor, the tab "Plan image" carries a small violet "3D" badge in its top right corner as soon as the floor has a 3D model, so it is clear where the 3D settings are. It is only a mark on the existing tab, not another button; without a 3D model there is no badge. On the computer the tab keeps a little room for it, so the badge never covers the text.

## [2.34.0] - 2026-12-18

### Added

- **Door leaf on every door** (wish of the user): a door without a sensor is no longer a bare frame that looks like an open passage; in 3D it now carries a closed door leaf. A door with a sensor keeps moving with the sensor as before.
- **Door leaf per door: closed, ajar or open** (wish of the user): a selected door shows "Door leaf" with "Closed", "Ajar" and "Open" (35° and 75°, towards the side the door opens). The choice is stored with the door and goes with it when you move, resize or turn it; "Swap hinge" and "Other side" still work. A door with a sensor shows a note instead: the leaf follows the sensor.

## [2.33.0] - 2026-12-18

### Added

- **Maintenance notices as switches on the sensor** (wish of the user): the sensor view, tab "Device", now has a chapter "Maintenance notices" with two switches, "Low battery" and "Sensor unreachable", on by default. Switching one off puts the sensor on the exceptions of that notice right away (saved, only that list; it is the same list as under Configuration › Notices, where it can also be edited), switching it on takes it off again. For a sensor without a battery the switch "Low battery" is locked with a note.

### Changed

- **Chapter "Sensor configuration" with a nicer button** (wish of the user): the button "Show in the configuration" moved into its own chapter; it is now a wide button with icon tile, a line of text and an arrow. Function as before.

## [2.32.0] - 2026-12-18

### Added

- **Stair railing you can choose** (wish of the user: "none, glass, a normal one and a wall", "on which sides"): selecting a staircase now shows "Railing" with the choices "None", "Glass", "Standard" and "Wall", and below it the sides around a small picture of the stairs, seen walking from the start (bottom) to the end (top): left, right, end and start. Tap a side to switch its railing on or off; with "None" the sides are locked, from "None" the usual sides come back. Standard is a railing with oak handrail, glass has a steel handrail, a wall is white with a stone cap. Stairs going down offer all four sides (as before: standard on left, right and end), stairs going up left and right (no railing as before), where the railing climbs with the steps and stays below the ceiling.
- **L-shaped sofa** (wish of the user): "Living" offers "L-shaped sofa" next to "Sofa": back along the whole length, an arm at the head end and the lounger at the other end reaching to the front, with seat, back and lounger cushions. "Lounger on the other side" mirrors it, "Turn around" turns it completely; map and 3D are the same.
- **Room height is shown** (wish of the user: "so you know what it is at this spot"): the tab "Room height" of a wall piece names the value, for example "Room height 2.50 m".

### Fixed

- **Button text of the selection**: "Start at the other end" ran out of its button on a narrow side bar; long texts in the buttons of the selection now wrap.

## [2.31.0] - 2026-12-18

### Added

- **Own height for wardrobe, chest of drawers, sideboard and fridge** (wish of the user): a selected piece of these kinds shows "Height" with "Standard" (wardrobe 2.10 m, chest of drawers 0.87 m, sideboard 0.77 m, fridge 1.85 m) or "Own" with a slider and a number from 0.30 m up to the wall height. In 3D the piece is built to that height: a taller chest of drawers gets more drawers, a fridge under 1.2 m one door. The height stays when you move, resize or turn the piece; changing the kind starts again at "Standard".

### Changed

- **No counts under "Wall height"** (wish of the user: "these figures are not needed"): the chapter "3D model" in the plan editor no longer lists wall pieces, doors, windows, passages, hidden and drawn walls.
- **"Remove" with a tap removes only the wall piece** (report of the user: "too much is still deleted"): a tap with "Remove" now hides only the tapped piece, like "Select" selects it; tap again to bring it back. A run hidden as a whole (also from earlier versions) comes back as a whole with a tap. To remove only part of a long piece, drag a rectangle over it.
- **Main tabs in the top bar: same font size, clean motion** (report and wish of the user: the text became slightly smaller with this effect; "make the effect perfect"): when "Overview", "Log" and "Configuration" slide into the bar next to the menu button while scrolling, the text stays as large as in the large tabs below (13 px on the phone, 14 px on the computer; 12.5 px so far) and is no longer scaled on the way; only the icon and the bar get smaller. Icon and text now travel inside the field of their own tab: first the icon moves to the left of the text, then both come to one line, in step with the bar. The bar gets narrow first and then rises next to the menu button. On the computer the tabs in the bar carry the same long names as the large ones. Very narrow phones (320 px) get a little more room in the bar.

### Fixed

- **Main tabs sliding into the bar**: on the way the icon briefly lay on its text, the text briefly stuck out of the capsule of the selected tab, and the corner of the bar passed under the strokes of the menu button. Every single scroll pixel is checked now.
- **"Unsaved" dot in the bar**: the dot at "Configuration" was missing as soon as the tabs sat in the bar; it now travels along.
- **Tab text on the computer**: while sliding in, the text switched from "Configuration" to "Config"; it now stays the same.
- **Device rotated while the tabs are halfway in the bar**: the capsule of the selected tab stayed next to its tab until you scrolled; it now moves to its place by itself.
- **"Log" tab in the bar, phone rotated** (wish of the user): with the tabs in the bar on the log page, rotating the phone from landscape to portrait dropped them out and jumped the page to the top. When a page is shorter than the screen, the room at the bottom was calculated too short; it now always reaches the point where the tabs sit in the bar.

## [2.30.0] - 2026-12-17

Includes the changes from 2.29.1.

### Added

- **Furniture categories** (decision of the user: "then we have some order"): under "Insert" › "Furniture" a tab bar "Living" (sofa, table, dining table, chair, sideboard, desk), "Bedroom" (bed, chest of drawers, wardrobe), "Kitchen" (kitchen unit, fridge) and "Bathroom" (toilet, washbasin, shower, bathtub) shows only the furniture of one category; the same on a selected piece to change its kind.

### Changed

- **"See-through" and walls are two settings** (wish of the user): below the 3D view "Walls" now chooses "High" or "Low", and next to it the switch "See-through" makes things in front of the view see-through, with high or low walls alike. Your previous choice is taken over ("See-through front" becomes high and see-through, "Full" high, "Low" low).
- **Furniture becomes see-through where it is in the way** (wish of the user): with "See-through" a piece of furniture in front becomes see-through as a whole when it hides the view at the current angle. From steeply above only tall pieces (wardrobe, kitchen with wall cabinets, shower), from a flat angle also lower ones; low pieces like chairs stay solid at the usual angle.
- **Dining table:** the six chairs always stand on the long edges, also when the dining table is dragged deeper than wide.
- **Less text in "Edit 3D model"** (wish of the user: "minimise the text, put it behind an info i, also on the computer"): the instructions of the tool and the legend no longer stand on and below the map; the button "i" in the zoom bar opens the window "Tips and legend" with the instructions of the chosen tool and the legend in chapters (walls, openings, stairs and furniture, sensors). Only linking, measuring and cropping still show their instructions right away.
- **"Cancel" and "Close" show an X** (wish and decision of the user, mockup variant A): every button "Cancel" or "Close" in a footer or form now carries the same X as the round button at the top right of every window; confirmations stay as they are.
- **A tap selects only the wall piece** (wish of the user: "select only this piece by default, exactly the other way round"): with "Select" a tap on a wall now selects only that piece; a second tap on it or "Whole run" selects the whole run of walls. "Remove" keeps hiding the whole run with a tap.
- **No choice "Thick only | Thin lines too" any more** (wish of the user: "this has to work automatically, remove it"): under "Detection" the choice and the counts of wall pieces, doors and windows are gone; detection works as with "Thick only" (long thin lines at a wall are walls already). A floor saved with "Thin lines too" keeps its model until "Detect again".

## [2.29.1] - 2026-12-17

Not released; included in 2.30.0.

### Fixed

- **The 3D frame on the phone keeps its size** (report of the user: "very irritating when it keeps getting bigger and smaller"): until now its height followed the model in the picture at the current angle and changed with every turn, tilt and zoom. It is now always as tall as the plan, as on the computer.

## [2.29.0] - 2026-12-17

Includes the changes from 2.28.0.

### Changed

- **A much nicer 3D model** (wish of the user: "put much more love into it", "everything is only hinted at"): every piece of furniture is now built from many parts in its own materials (oak, walnut, white lacquer, upholstery, bed linen, stone, chrome, ceramic):
  - Sofa with legs, seat and back cushions and two throw pillows; bed with an upholstered headboard, mattress, duvet and pillows.
  - Table and dining table with legs and apron; every chair with legs, a cushion and a backrest of two posts and a board.
  - Chest of drawers, wardrobe and sideboard with plinth or legs and fronts with joints and handles; desk with a drawer unit and a monitor.
  - Kitchen unit with plinth, fronts, a stone worktop with sink, tap and hob, and wall cabinets; fridge in stainless steel with two doors.
  - Toilet with cistern, flush button and bowl; washbasin with a recessed basin and tap on a vanity; shower with tray, drain, glass between chrome profiles and shower head; bathtub with walls, recessed bottom, drain and tap.
- **Windows, doors and stairs in 3D:** windows have a frame (wide ones with a mullion) and a sill inside and outside, doors, sliding and garage doors a frame. Stairs have wooden treads and light risers; stairs going down have a railing on both sides and at the end, open at the entry.
- **Light and shadow:** a soft second light, walls and furniture slightly darker near the floor, and a soft shadow under every piece of furniture. Furniture stays fully visible when the walls in front turn transparent and is drawn in a single pass, so many pieces stay smooth.
- **"Low" walls:** parts that start above the cut (lintels over doors, wall cabinets) are left out instead of lying as flat plates at the cut height.

## [2.28.0] - 2026-12-17

Not released; included in 2.29.0.

### Added

- **Chair** (wish of the user): a single chair as a new piece of furniture (0.45 × 0.5 m), with a fabric seat and a wooden backrest.

### Fixed

- **Furniture and openings never turn while you resize them** (report of the user: "certain objects still turn"): until now the direction followed the longer side, so a piece standing upright turned as soon as it became square. The direction is now stored with the piece; furniture can again be dragged to any length and depth without turning, and "Turn 90°" also turns square pieces.

## [2.27.0] - 2026-12-17

Includes the changes from 2.26.0.

### Added

- **Fridge** (wish of the user): a new piece of furniture (0.6 × 0.65 m): on the map with door, freezer compartment and handle, in 3D white and 1.85 m high.
- **Place doors and other openings freely** (wish of the user): an opening dragged by its middle now moves in every direction; near a wall it snaps into the middle of that wall. "Turn 90°" now also turns doors, windows, passages, sliding and garage doors, so they fit a wall running the other way.
- **Turn stairs by 90°** (report of the user): stairs now have "Turn 90°" as well; their direction of travel changes with it.

### Changed

- **Furniture no longer turns while you resize it** (report of the user: "the washbasin keeps turning"): dragging a handle keeps its direction; it becomes at most as deep as it is long. To turn it, use "Turn 90°".

## [2.26.0] - 2026-12-17

Not released; included in 2.27.0.

### Added

- **Shower and bathtub** (wish of the user): two new pieces of furniture under "Insert" › "Furniture". The shower (0.9 × 0.9 m) shows its tray with the drain and the glass walls at the front and at its start; in 3D a flat ceramic tray with two glass walls up to 2 m. The bathtub (1.7 × 0.75 m) shows the rounded tub with the drain; in 3D white ceramic, 55 cm high. Both can be moved, resized and turned like the other furniture.

## [2.25.0] - 2026-12-17

### Added

- **Dining table with six chairs** (wish of the user): a new piece of furniture under "Insert" › "Furniture". A tap places it at 1.8 × 1.8 m: the table in the middle, three chairs with backrests on each long side. Move it, drag it to any size, turn it or change it into another piece like the other furniture; the chairs follow the size. In 3D the table stands on four legs, the chairs have fabric seats and wooden backrests.

## [2.24.0] - 2026-12-17

### Added

- **More furniture** (wish of the user): sideboard, desk, kitchen unit, toilet and washbasin, placed and edited like the other furniture. The kitchen unit shows sink and hob on the map and has a stone worktop in 3D; toilet and washbasin are white ceramic.
- **Floor-length windows** (wish of the user): a window has the switch "Floor-length" below its kinds; glass then reaches down to the floor without a sill, and a linked window tilts from the floor.
- **Balcony doors** (wish of the user): new kind "Balcony door" for detected and placed openings: glass from the floor to the lintel; with a door contact the glass leaf swings open in 3D like a door. Door and window contacts both belong to it automatically.

### Fixed

- **Stairs down look like stairs in 3D** (report of the user: "too flat"): instead of stripes painted on the floor, the floor now has a real opening, and below it the steps go down one by one, getting darker towards the bottom, with the walls of the stairwell. They show only through the opening, never through the floor.

## [2.23.0] - 2026-12-17

### Added

- **Furniture in "Edit 3D model"** (wish of the user): the tool "Insert" now offers "Furniture" above "Openings": sofa, table, bed, chest of drawers and wardrobe. Tap where the piece should stand (it appears in a common size, for example a sofa 2.0 × 0.9 m) or drag a rectangle of its size. With "Select", move it anywhere, drag its length and depth freely at the handles, "Turn 90°" or "Turn around", or change it into another piece. On the map they are drawn like a furnishing plan (sofa with backrest and armrests, bed with headboard and pillows, chest with drawers, wardrobe with doors), in 3D in wood or fabric and never higher than the room. Furniture never cuts a wall.

### Changed

- **"Insert opening" is now called "Insert"** (wish of the user): it places furniture, openings in a wall and stairs. Below "Furniture" the choice "Openings" offers "In a wall" and "Stairs" as before.

## [2.22.0] - 2026-12-17

### Added

- **Stairs in "Edit 3D model"** (wish of the user): "Insert opening" now offers "In a wall" or "Stairs". Drag the stairs from where they start to where they end (1 m wide), choose "Up" or "Down", start them at the other end, move them anywhere and drag them longer or as wide as you like. Up: steps rise in 3D up to the ceiling. Down: an opening in the floor with the steps getting darker towards the bottom. Stairs never cut a wall. Straight stairs only for now. A placed opening can also be turned into stairs with the new kind "Stairs".
- **Move openings and change their size** (wish of the user): with "Select", drag an opening by its middle to move it along its wall; the round handles at its ends make it wider or narrower, the square handles on its sides deeper (at most as thick as the wall next to it). While dragging, the size is shown in metres; the selection card names width and depth. A detected opening that you drag closes to wall at its old place and becomes a placed opening of the same kind, hinge, side and a hand-made sensor link go with it. One step for "Undo".
- **"Tools" above the tool bar** of "Edit 3D model" on the computer (wish of the user).

### Changed

- **Clear symbols for openings on the map of "Edit 3D model"** (report of the user: "you cannot see which way the door opens"; mockup karte-oeffnungen-v1, variant B): like a building plan, in the colour of the kind. A door shows its leaf at the hinge and a dashed arc where it swings, the same as in 3D; a window two glass lines; a sliding door two offset leaves with a double arrow; a passage dashed lines; a garage door a bar with the dashed path under the ceiling. Sensors are round buttons with the symbol of their kind instead of an empty dot; the line to their opening is in the colour of the opening. The legend shows these symbols, including sliding door, garage door, stairs and sensor.

## [2.21.0] - 2026-12-16

### Added

- **"Detect again" for the 3D model** (wish of the user): in the plan editor, tab "Plan image", chapter "3D model", left of "Edit 3D model". After a confirmation that names exactly what goes, it drops all corrections of the floor (hidden and drawn walls, heights, blocks, kinds and openings set by hand, cut-outs, links to sensors, the scale set by hand and "Thin lines too") and the model is detected anew; wall height, crop and viewing angle stay. One step for "Undo", saved only with "Save". Locked while there is nothing to reset.

### Changed

- **3D model: small pieces along walls merge** (wish of the user). Detection now fills notches and narrow gaps in a wall, turns a wall drawn as two parallel lines (CAD plan) into one block instead of two paper-thin walls, and merges steps and strips along a slightly tilted or anti-aliased wall into larger pieces; single-cell nubs next to a door or window fall away. A stair drawn as evenly spaced lines and a curved hedge keep their shape; doors, windows, passages and the scale stay exactly as before. On test plans a tilted plan now has about 60 % fewer pieces, a CAD plan about 70 % fewer.
- **Corrections saved on a former splinter now apply to the whole piece it merged into.** Corrections are points on the plan image; a point that hid or raised a small splinter now hides or raises the wall the splinter became part of. If a wall is missing after the update, show it again in "Edit 3D model" or use "Detect again".

## [2.20.0] - 2026-12-15

Includes the changes from 2.19.1.

### Added

- **"Save" in "Edit 3D model"** (wish of the user): saves the plan with the changes made in the window right away, without closing it, so you can save in between and carry on. "Apply" and "Cancel" stay as they are. On the phone the button shows only the floppy disk.

## [2.19.1] - 2026-12-15

Not released; included in 2.20.0.

### Fixed

- **Every window can be moved by its title** (report of the user): the step editors of the actions and of the notifications, the sensor view, the logs of the HealthCheck services and the reception check and "Apply defaults" did not take the grip at their title; now they do, and dragging never selects the title text. Buttons and fields in the title stay buttons and fields.
- **Resizing a window with the mouse no longer leaves a distorted map or chart** (report of the user): the map in "Edit 3D model" and other content that draws to its size now redraws right away while the edge is dragged, not only after scrolling or zooming.

## [2.19.0] - 2026-12-15

### Added

- **Windows on the computer can be moved and resized with the mouse** (wish of the user): grab a window by its title and drag it, or drag its edges and corners to change its size, like a window on the computer; the pointer shows it. Every window opens at its default size, which applies again after closing; nothing is remembered. Never beyond the edge of the screen, never smaller than 320 × 240. On the phone and tablet the windows stay full screen.

## [2.18.1] - 2026-12-15

Includes the changes from 2.17.4 and 2.18.0.

### Changed

- **Testing one phone no longer skips the scheduled check of its recipient group.** If the test of a single phone was still running at a scheduled check time, the check of the whole group did not start and counted as done, so the other phones stayed unchecked for a whole cycle (for a monthly check, a month). Now the scheduled check of the whole group runs right after the test.
- **3D model: turning part of a block back into a wall keeps the rest.** Choosing "Wall" for one piece (or a marked part) of an area made a block in one go turned the whole area back into walls; now only those pieces become walls, the others stay blocks.
- **The self-test reports a monitoring step that switches a siren.** Such a step, saved before 2.18.0, is skipped (monitoring never sounds an alarm); the self-test now names the rule and the step, with what to do, instead of skipping it silently.

## [2.18.0] - 2026-12-15

Not released; included in 2.18.1.

Open points of the code review of 2026-12-14 (report `docs/REVIEW-2026-12-14.md`), as decided, and two wishes for the 3D model. Includes the changes from 2.17.4.

### Added

- **New type "Block" in the 3D model** for furniture and cupboards: a light wood tone with its own height (90 cm unless set). Choose "Block" under "Type" for a drawn wall, a detected piece or a marked area; no opening you insert cuts it.
- **The mode bar of the dashboard control card** works like the one in the panel: the highlight slides, can be grabbed with a finger and dragged to another mode.

### Changed

- **Drawn walls in the 3D model can be up to 200 units thick** (previously 40), to cover a cupboard or a block with one wall.
- **Monitoring never switches a siren:** the device list of "Switch device" offers no sirens, saving a new or changed step with one is refused, and an older step with a siren is skipped.
- **A restart during the entry delay with a damaged saved mode ends in an alarm** instead of silently disarming; the exit delay continues if only one mode is enabled. An alarm restored after a restart always lasts until it is disarmed or acknowledged.
- **Damaged routines and monitoring rules no longer run partly;** they stay off and are listed in the self-test.
- **"Apply defaults to sensors" keeps a sensor's own "Always active".**
- **A radio quality (LQI) of 0 counts as "no value"**, like 0 dBm; the signal strength (RSSI) is shown instead if there is one.
- **Error texts of devices no longer reach the panel;** it says "A device did not answer in time" or "A device reported an error (type)" instead.
- **Input checks no longer accept a trailing line break.**
- Texts: reset and delete dialogs, the health check log and the display-name hints now say correctly what is in a backup and where the display name is used; the floor plan options name the accent colour instead of orange; the self-test names recipient groups and the reception check instead of internal keys; smaller corrections.
- Manual: switching modes from Apple Home needs the code set in the HomeKit Bridge (or the option turned off); Block and wall thickness; updated numbers.
- Development: rules split into `CLAUDE.md` and `docs/rules/` with a completeness test; the mutation probe's counter-check covers every test selection; the badge workflow runs the checks for its own commit; validation images pinned by digest.

### Fixed

- **Setup wizard: adding a code no longer throws you out of the wizard** and onto another alarm system (the system briefly reloads after the code is saved).
- **Floor plan editor:** the clear button in the search field of an area or zone window works; after the arrow keys, Save and Undo are available right away; after "Redraw", closing and reopening, every shape is visible; the preview of a new plan image stays; a new plan image with 3D corrections no longer blocks saving (the corrections are removed, the window says so); some image sizes no longer make a sensor on the bottom line fail to save; the plan image no longer flickers while dragging; too many sensors in a shape and names in use are reported in the window.
- **3D model:** if the graphics context is lost (for example in the app after returning from the background), the floor shows 2D and switches back to 3D by itself; devices that cannot draw it show 2D instead of an empty frame; colours are correct with themes using oklch() or color-mix(); in "Edit 3D model" the preview follows a dragged wall, "As detected" works under an inserted opening, the limit of 200 corrections is reported at once, names in "Linked with" show correctly; a lost touch no longer makes the next finger zoom.
- **Overview, log and sensor view:** the sensor sheet stays closed after Escape on medium-width screens; the log keeps up during many changes; "Yesterday", chart labels and day rows are correct after a clock change; "Go to alarm" also shows older alarms and alarms of another system; the chart of a running incident keeps updating; loaded periods are remembered for a minute; "Add sensors" keeps the focus in the search field.
- **Configuration:** the "Saved" message no longer covers the buttons at the bottom of a window (on narrow phones it blocked "Add code"); the table header stays visible in the Codes, Recipient groups and Backups windows; actions check "Wait" and the click target like the server; the arrow key never moves a step into a full list; Escape in the step editor stops a preview sound; names of routines and rules are compared like the server; codes can be added for users with long names; saving an alarm system no longer fails on a value of a switched-off mode; Redo no longer brings back an old draft after a change on the server; after a loading error the backups reload; a failed save of the notifications switches nothing off; duplicating a rule never creates a name that is too long; after a connection error the monitoring editor no longer shows sensors as gone.
- **Push buttons also work for phones set as own recipients of the alarm notification.**
- **Monitoring no longer reports "back to normal" twice** when the system reloads right after a rule recovered.
- **Reception check:** changing the schedule no longer reports "overdue" at once; "Next check" shows no past time in the repeated autumn hour; "Only notable" counts all notable checks; the timeline matches the server.
- **Health check:** a call running while the last alarm system is removed creates no files; self-test failures are sent while life signs are paused during an alarm.
- **Backups:** the total size limit of plan images applies when restoring; alarms with a very narrow or wide plan image keep their plan view; a restored custom sound with a long name that is already used comes back under a free name.
- Tapping the mode the alarm system is already in does nothing; the self-test row is grey before the first check; a newer view layout on this device is not overwritten by an older one.

## [2.17.4] - 2026-12-15

Not released; included in 2.18.1.

Open points of the code review of 2026-12-14 (report `docs/REVIEW-2026-12-14.md`), as decided.

### Fixed

- **Disarming or acknowledging in the first moment of an alarm stops its actions.** If something was still running when the alarm went off (pre-alarm tone of the entry delay, a test), the alarm actions waited up to 3 seconds for it to stop. Disarming or acknowledging in this moment found nothing to stop, and the alarm actions started anyway: siren and alarm tone with the alarm system disarmed, a tone "until disarmed" without end, and the leftover run kept the actions of the next real alarm from starting. Now the actions do not start once the alarm has ended, the replaced run is put back like any other, and a leftover run of an earlier alarm never holds up a new alarm.
- **A system armed while a backup is restored keeps its mode.** The check that a backup never turns off the mode an alarm system is armed in ran only at the start; an alarm system armed during the restore (sounds, settings, history) was disarmed afterwards without a message and the mode was off. The check now runs right before the settings are written; the mode stays on.
- **A damaged backup no longer empties recipients, groups or health check services.** Damaged shared settings (notifications, presets, health check services, recipient groups, delivery check) fell back to the defaults and replaced yours, for example the recipients of the alarm notification, without an error, even in the preview. Such a backup is now rejected as invalid; older backup formats still come back.
- **A custom sound whose file went missing plays the default sound of the step.** If the file disappeared while Home Assistant was running, the speaker got an error and stayed silent, and the self-test stayed green. Now the default sound of the step plays, and the self-test reports the missing sound.
- **A damaged monitoring rule no longer keeps the other rules from starting.**
- **A backup is created even if the file of a custom sound or floor-plan image is missing** (without that file, with a warning in the log); before, every backup failed until a restart.
- **Damaged uploads are rejected instead of answered with a server error** (NaN or Infinity in a backup file, a step type given as a list).

### Security

- **The "Acknowledge" button of the alarm notification asks to unlock the phone when acknowledging needs the code.** Like "Disarm", iOS now asks for Face ID or the passcode on a locked phone before the alarm is acknowledged; before, the button acknowledged without any check even with "Acknowledging asks for the code" on. Android shows no prompt (the Companion app does not support it), as for "Disarm". Not checked on a device.

### Changed

- Panel files are sent compressed (gzip) when the browser accepts it, about 780 KB instead of 2.75 MB.
- Server hardening without visible change: saving zones checks entity IDs like the backup does, the name of an uploaded sound is read only up to 4 KB, checking the log of a backup looks at a bounded number of entries, sensor statistics and battery guard no longer come back after removing the last alarm system. Tests: more promises checked, tests without Home Assistant no longer start one, new rows in the mutation probe.
- Panel: listeners, observers and caches are released when the panel or a view goes away; small hardening without visible change; panel test suites check more strictly.
- **Minimum Home Assistant version is now 2026.2.0** (was 2024.12.0). Alarmageddon already needed at least 2025.10 and did not start on older versions; 2026.2 is the oldest version the tests run against.

## [2.17.3] - 2026-12-14

Code review of the whole integration (report `docs/REVIEW-2026-12-14.md`). This release contains only fixes that change no behaviour you rely on, plus security fixes; open points that need a decision are listed in the report.

### Security

- **Diagnostics no longer contain credentials from actions.** Addresses, passwords, tokens, API keys and click targets that you entered in service calls of your actions appeared in plain text in the diagnostics download (only code, hash and salt were redacted).
- **Resetting an alarm system checks again right before it changes anything.** An alarm system armed while the reset waited (backup, settings) lost its sensors, codes and mode without a message. The reset now also waits for a code being edited, which could otherwise bring deleted codes back.
- **A backup with an oversized floor-plan snapshot no longer stalls Home Assistant.** Checking such a (manipulated) snapshot blocked Home Assistant for seconds to minutes; snapshots larger than any recording ever stores are dropped unchecked, the alarm stays. Real backups are never affected.
- **The sound loop without login answers "not found" for invalid lengths** such as "²" instead of an error with a traceback in the log.

### Fixed

- **Battery guard is saved while reports keep coming.** With the panel open, every new report postponed saving, so after a crash the credible battery levels were lost.
- **Removing a code no longer fails** when the stored list contains a damaged entry.
- **Panel: no more busy loop while idle.** The panel measured its sticky bars on every frame (60 times per second); the 3D view kept drawing into a hidden canvas during a smoke alarm after switching tabs; the dashboard plan card kept asking the server after it was removed.

### Changed

- Tests: several checks that could never fail now really check (among them the rule "an arming routine never applies during an entry delay or an alarm" when saving), a time-dependent test the mutation probe missed is stable, new rows in the mutation probe.
- Removed dead code, 24 unused panel texts per language and unused style rules. Documentation of the checks updated.

## [2.17.2] - 2026-12-14

### Fixed

- **Plan editor: "Crop" did nothing visible in 3D** (report of the user). With the plan switched to "3D" under the surface, the button "Crop" in the chapter "Plan image" turned the tool on, but the frame lies on the flat plan and stayed hidden. The button now switches to 2D and shows the frame, like the other tools.

## [2.17.1] - 2026-12-14

### Changed

- **"Edit 3D model" is right-aligned** (wish of the user). In the chapter "3D model" of the plan editor the button now stands on the right, still half as wide.
- **3D model: the tool "Insert door" is now "Insert opening"** (on the phone "Opening"; decision of the user). It inserts every kind of opening: door, window, passage, sliding door or garage door.
- **Window "Edit 3D model" on the phone: the floor stands below the title** (decision of the user). Until now the title wrapped so that its separating dot hung at the end of the first line; on the computer it stays in one line.
- **3D model, English: the kind "Opening" is now "Passage"** (code review). In English the kind of a doorless opening had the same name as the new tool and as every opening; the German text ("Durchgang") is unchanged.

### Fixed

- **3D model: the hint "No doors or windows were found" named a button that no longer exists** (code review). It now names the tool "Insert opening"; the hint of the tool itself speaks of an opening (door, window, passage).
- **Windows: a title of several lines no longer overlaps the content** (code review). The head of a window was always 42 px high; a title that wrapped (a long name on a narrow phone) stuck out over the edge and the content below. The head is now as tall as its text.

## [2.17.0] - 2026-12-14

### Added

- **3D model: drag a drawn wall thicker or thinner** (wish of the user). In the window "Edit 3D model", tool "Select", the chosen drawn wall has a square handle in the middle of each long side. Dragging it changes the thickness; the opposite side stays where it is. The thickness stays between the smallest and largest allowed value and never flips over. The card of the wall shows the thickness as a number, also while dragging. One undo step per drag.
- **3D model: each kind has a coloured dot** (suggestion of the user). The tabs of the kind of an opening (door, window, passage, wall, sliding door, garage door) carry a dot at the top right in the colour the kind has on the map; "Wall" uses the accent colour. The legend below the map stays: it explains the map before anything is chosen and also names own height, drawn walls and hidden parts.
- **3D model: cut out exactly what lies in a rectangle** (wish of the user). With "Remove", a rectangle now cuts out precisely the area you mark: walls that only reach into it are trimmed and keep their part outside, nothing outside the rectangle disappears. Until now every wall piece whose middle lay inside vanished completely and the others stayed whole. The cut-out area has a red dashed frame on the map; a tap into it with "Remove" brings it back.
- **3D model: holes in the floor** (wish of the user, for example for a staircase). The switch "Also cut out the floor" in the tool "Remove" (off by default) makes the next rectangle also leave a dark opening in the floor, so you can see that it is open there.
- **3D model: tool "Insert door"** (report of the user: the button was hard to find). Inserting a door or window by hand is now a tool of its own in the tool bar (on the phone at the bottom, "Door").
- **Log: filter pill "Faults"** (report of the user). Under "All events" a pill lists the faults while the system is armed: a sensor that becomes unavailable or stays open. Until now they appeared only under "All".
- **Log: "Reachable again" with the duration of the outage** (wish of the user). When a sensor whose outage was reported while armed responds again, the log shows "Reachable again: <sensor> (outage 4 min 58 s)", also if the system has been disarmed in the meantime; the pill "Faults" lists it too. Only a log entry: no notification, no alarm. An outage that began in the exit delay counts from its start. Saving in the panel does not lose the outage; a restart of Home Assistant in the middle of it does (then there is no entry).
- **3D model marked as beta** (wish of the user). The switch "Create 3D model" carries a small violet pill "Beta": the function is still in development and may still change. You see it where you switch the model on.

### Changed

- **"Edit 3D model" stands above the preview** (wish of the user). In the chapter "3D model" of the editor the button now follows the scale directly, above the preview.
- **Manual: new head and all screenshots** (wish of the user). The manual starts like the README with the logo, the button "Open in the Marketplace" and a button back to the overview. All pictures are new, two show the 3D model (view and window "Edit 3D model").
- **3D model: "Insert door" only in the tool bar.** The second button of the same name in the empty card "Selection" is gone.

### Fixed

- **3D model: an opening can be removed** (report of the user). In the window "Edit 3D model" the tool "Remove" did nothing on an opening (for example a passage detected by mistake). Now a tap removes it completely: neither wall nor lintel stands there, the map shows it grey and dashed, and a second tap brings back the detected kind. A rectangle removes the openings inside it too. An opening you placed by hand is deleted. To close an opening into a wall, choose the kind "Wall" with "Select" as before.
- **Notifications: card text squeezed** (found while renewing the screenshots). At about 1180 px width the summary of the cards "Low battery" and "Sensor unavailable" next to the pill of the exceptions was squeezed to one letter per line. The pill now moves below the text when there is no room.

## [2.16.0] - 2026-12-14

### Security

- **Your own sounds are only served with authentication** (review of the submission to the HACS default repository). Until now the files of uploaded sounds could be downloaded by anyone who could reach Home Assistant and knew the address. The preview in the panel now loads them with the login of Home Assistant, and a speaker gets a signed address that expires a few minutes after the piece ends (5 minutes plus its length), signed for the content user of Home Assistant, the same way Home Assistant hands out its own media. The sounds that come with Alarmageddon stay as they are. If the address of your own sound cannot be signed, the default sound of the step plays: an alarm never stays silent.

### Fixed

- **No file system lookups in the event loop** (review of the submission to the HACS default repository). Whether PyAV is installed and where the program ffmpeg is, Alarmageddon now looks up once at start in the background; the overview (every 30 seconds) and an upload only read the stored result.

### Changed

- **Reception check: the form has three sections** (wish of the user). "Schedule", "Stages" and "Failure", each with a title. "Counts as failed after" used to stand indented below the repeat of a stage, as if it belonged to it; it now has its own section with the orange note. "Try again if there is no answer" belongs to the stages. The repeat of the last quiet stage (without a new start) stands directly below that stage instead of below the switched-off push action.
- **3D model: doors are brown** (wish of the user). On the map of the window "Edit 3D model" doors were green and could not be told apart from the walls with the accent colour green; they are now brown like wood, sliding doors light brown. Brown is in no accent colour.

## [2.15.0] - 2026-12-14

### Added

- **Reception check: stage 2 can be repeated too** (wish of the user). In the expert mode the message with an image can now also be sent again at a fixed interval, like the silent command since 2.14.0. Each new one replaces the previous message, so only one ever stays in the notification center. A stage repeats until the next stage begins; the last stage until the new start (with "Try again if there is no answer") or otherwise until the phone counts as failed. Stage 1 can now also be repeated when it is the only stage. The push action with sound is never repeated.

### Changed

- **Reception check: clearer texts and timeline** (wish of the user). Every red message names the stage and the times concerned (for example "Stage 2 would only start once the check has run for 1 day, but the check ends with the limit (3 h)"). A field in red now says below it what is allowed. The orange note below "Counts as failed after" says in one sentence what a longer limit means and refers to the timeline. The timeline "How it works" says for every step what goes out and when (silent, visible, with sound), how often a stage is sent again and until when, from when nothing goes out any more, and what happens when the phone does not answer.
- The switch "Repeat stage 1 until then" is now called "Repeat stage 1 until the next stage" (or "until the new start", "until it counts as failed").

## [2.14.1] - 2026-12-14

Not released; included in 2.15.0.

### Changed

- **Reception check: the orange note below "Counts as failed after" now explains what happens** (question of the user). It used to say only that checks in between are skipped while a check is running. Now it says: if a phone does not answer, its check goes on until it counts as failed, and no new check starts until then; if it answers, the next check starts as planned. With "Repeat stage 1 until then" it also says that stage 1 keeps asking until the next stage and only after that no new check starts.

## [2.14.0] - 2026-12-13

### Added

- **Reception check: ask again in silence until the next stage** (wish of the user). On some phones (for example iPhone) a silent request that does not arrive at once usually never arrives, so with a long wait after stage 1 a single request achieved little. In the expert mode, below "No answer? Next stage after", the new switch "Repeat stage 1 until then" sends the silent request again at a fixed interval (1 hour to 365 days) until the next stage begins, for example every day for 14 days and only then the message with an image. Each request goes out a fixed number of intervals after the first one, an answer ends the repeating at once, and the timeline shows how often it is asked again. The interval must be shorter than the wait after stage 1, otherwise a red message appears and Save stays disabled. Off by default; existing settings stay as they are.

### Changed

- **The plus for adding an alarm system only appears under Configuration** (wish of the user). In Overview and Log it only took up space in the header.

## [2.13.3] - 2026-12-13

### Fixed

- **Numbers stay with their unit when a line wraps** (report of the user). In the short descriptions under a title (action cards, notification cards, lists in windows), a number could end a line and its unit start the next one ("4" and "s"). Now a number always stays together with the short word after it ("4 s", "40 %", "3 checks"), and the separator "·" stays at the end of a line together with the word before it, never at the start. The text itself is unchanged; very long words still wrap so nothing sticks out of a narrow column.

## [2.13.2] - 2026-12-12

### Changed

- **Import and export symbols are easier to recognise when small** (wish of the user). The arrow now reaches deep into the square: when importing, its tip sits just above the bottom; when exporting, it starts there.

## [2.13.1] - 2026-12-12

### Fixed

- **Swiping between floors now also works in 3D** (report of the user). With the lock closed, a floor shown in 3D could only be changed with the floor bar; a swipe did nothing. Now a finger swipe changes the floor as in 2D: the floor in 3D slides along as a still image and the neighbour comes in (a floor not yet seen in 3D slides in flat), then the new floor stands in its own view again. With the lock open, a finger still turns the model.

## [2.13.0] - 2026-12-12

### Added

- **Crop the plan image** (wish of the user). In the plan editor, tab "Plan image", "Crop" next to "Reset" shows a frame with eight handles: drag a handle to resize, drag inside to move, draw a new frame outside; one undo step per gesture. The overview and the dashboard card then show only this part, enlarged to fill the frame, so a garden or an empty margin no longer takes room. The editor always shows the whole plan, darkened outside the frame. Sensors outside stay placed and are named in the chapter, but are not shown on the plan; the replay of an alarm always shows the whole plan. The crop is leading for the 3D model: the model takes it over, and in "Edit 3D model" you can only crop further inside it (an existing crop of the model is limited to it). A new crop resets the default view of the floor and the views kept on devices. Saved in the plan and in backups.
- **Plan editor: "2D | 3D" under the plan** (wish of the user). With a 3D model, the plan in the editor can be switched to 3D; turn and zoom it, then "Set view as default" under it makes this angle the default of the floor for every device without its own saved view, in the same place as the 2D view. This replaces the button "Use this angle" removed in 2.12.1 and also clears an old "starts in 2D".

## [2.12.1] - 2026-12-12

Not released; included in 2.13.0.

### Changed

- **Plan editor, chapter "3D model": the button "Use this angle" is gone** (wish of the user). The preview still turns and zooms; the angle of the view is kept with "Save view" in the overview, an angle taken over earlier still applies. "Edit 3D model" is half as wide and left-aligned like the other settings (on the phone with the short text "Edit model").
- **"Edit 3D model" on the phone: the small 3D preview next to the zoom bar is gone** (wish of the user); the tab "3D" at the top shows the model. The map has a little more room for it.

### Fixed

- **A window showed a value typed the time before instead of the value of the draft** (report of the user). Example: the disarming tone set to 6 s in the mode "Away", then the same action opened in "Home" (4 s): the card showed 4 s, the field in the window 6 s. Equally, after "Cancel" the discarded value stood in the field again on the next opening. The panel only redraws a window when its content changes; a typed value changes the field but not the remembered content, so a window opened with the same content kept the old field. Every window now forgets its remembered content when it closes and is always drawn afresh on opening. Affected were all windows that did not already do this themselves, above all the editor of the actions.

## [2.12.0] - 2026-12-12

### Changed

- **"Edit 3D model": drawn walls can be lengthened and moved directly** (report of the user: "drawing walls is unusable"). In the tool "Select", drag an end of any drawn wall to lengthen or turn it and drag its middle to move the whole wall, without choosing it first; a tap still only selects. One undo step per drag. The ends are shown larger as handles.
- **"Edit 3D model": a wall is square while you draw it.** The preview is a rectangle in the thickness of the wall with straight ends exactly at the two points; so far it was a dashed stroke with round ends, which made corners hard to hit.
- **"Edit 3D model" on the computer is as wide as "Edit plan" behind it** and follows the window size.

- **3D model: the detection runs in the background.** Working out walls and openings from a large plan image took noticeable time, and the panel stood still meanwhile. It now runs in a background worker of the browser; the panel stays usable. If the browser cannot start the worker or it does not answer within 20 seconds, the panel calculates itself as before, with the same result. Nothing is sent to the server for it, as before.

## [2.11.0] - 2026-12-12

Not released; included in 2.12.0.

### Added

- **"Edit 3D model": hints on the detection.** The chapter "Detection" says when the result needs help and what to do: no door found (the scale is only a guess: "Measure"), hardly any walls ("Thin lines too" or draw them), very many small pieces such as furniture or hatching ("Crop" or "Remove"), no doors or windows ("Insert door or window").
- **"Edit 3D model" on the phone: a small 3D preview next to the zoom bar** under the map, so that you see the effect of a correction without switching; a tap opens the tab "3D". The map is a little lower for it; nothing lies on the map.
- **"Edit 3D model": the preview turns to the selection.** If a chosen wall, opening or drawn wall would lie at the front, the preview turns so that it lies at the back, where the walls in front are drawn faintly; a gesture in the preview stops the turn.

### Changed

- **"Edit 3D model" on the computer: the hint stands at the bottom right of the map for every tool**, next to the zoom bar; so far it lay at the top over the walls.

### Fixed

- "Edit 3D model": a chosen wall with an opening inserted by hand is highlighted completely in the preview (each box of the model now names the wall it comes from).

## [2.10.0] - 2026-12-12

Not released; included in 2.12.0.

### Added

- **3D view: move the view.** With the lock open, two fingers moved together (or the right or middle mouse button, or Shift and drag) shift the view, so that after zooming in you reach every corner of the floor. The point you look at always stays inside the model, so it can never be pushed out of the picture. "Fit" brings it back to the centre; closing the lock restores the saved view as before, and "Save view on this device" and "Use viewing angle" keep the shifted view.
- **"Show on the plan" in "Active now".** Every sensor placed on the plan has a round button in its row: it switches to the sensor's floor and opens its mini window; in 3D the camera glides to the sensor and zooms in. This look is only temporary and never saved: any gesture, the lock, another floor or closing the mini window ends it.
- **3D view: soft shadows at the foot of the walls**, painted into the floor, so that walls stand out from the floor more clearly (also in the previews of the editor).

### Changed

- **Export and import carry the familiar symbol** (request of the user): a square with an arrow going out (export, download backup, export CSV) or coming in (import, upload sound, choose plan image), everywhere.

## [2.9.0] - 2026-12-12

Not released; included in 2.12.0.

### Added

- **3D model: set the scale yourself.** So far the scale was only estimated (from the width of a detected door, otherwise the plan counted as 12 m wide), and wall height, lintels, sills and the automatic link between sensor and opening depended on it. In the window "Edit 3D model", chapter "Detection", "Measure" lets you drag a line along something whose length you know and enter it in metres; "Estimate again" removes it. Note: a different scale also changes which sensors are within 0.8 m of an opening, so an automatic link (and its animation) can appear or disappear.
- **3D model: insert doors and windows by hand.** With "Insert door or window" (tool "Select", nothing chosen) you drag along a wall; the opening is cut into the wall, with lintel, sill and glass like a detected one, and a sensor nearby links to it. It can be changed to window, opening, sliding door or garage door and deleted again. Not possible in a slanted drawn wall.
- **3D model: sliding door and garage door** as kinds of an opening (also for detected ones): a linked sensor lets the sliding door glide aside and the garage door move up.
- **3D model: swap hinge and side.** A door, sliding door or garage door can get its hinge at the other end and open to the other side; a window can tilt to the other side.
- **3D model: move the ends of a drawn wall.** With a drawn wall chosen, drag one of its ends on the map (it snaps like when drawing); one undo step per drag.

## [2.8.1] - 2026-12-11

Not released; included in 2.12.0.

### Fixed

- **Rules of the monitoring:** the unit fields of "Must hold for" and "Repeat every" are now equally wide (they depended on their options).

## [2.8.0] - 2026-12-11

### Changed

- **Rules of the monitoring are sorted alphabetically** (request of the user: so far they stood in the order they were created, which made little sense). The list under Configuration › Actions › Monitoring shows the rules by name (numbers count by value, upper and lower case do not matter); a new or copied rule moves to its place at once. Only the display is sorted: the stored order and every other function stay as they were, nothing counts as a change.

### Fixed

- **Window "View" on the phone:** after choosing "Overview" as the standard view, the window now scrolls reliably until the new choice is fully visible (with the larger distance below the buttons it sometimes stopped a few pixels short).

## [2.7.0] - 2026-12-11

Not released; included in 2.8.0.

### Changed

- **Rules of the monitoring: "Repeat" is a switch with a unit** (request of the user). The reminder of a rule is now a switch "Repeat"; only when it is on, the interval appears, with a unit to choose: minutes, hours or days (1 minute to 7 days; so far whole hours up to 72). Rules saved before keep their interval (it is read as hours, shown in the right unit and saved in minutes with the next save). The interval is stored in minutes (`remind_min`); the reminder still repeats only the push steps.
- **Buttons at the bottom keep their distance from the screen edge** (report of the user, iPhone: the "Done" button of the sensor sheet sat right at the edge and was cut off by the rounded corner). On the phone, every bar with buttons at the bottom (windows, sensor sheet, footer of the pages, plan editor, assistant, replay) now keeps at least 18 px below the buttons; where the device reports a larger safe area, that one applies.

### Fixed

- **Crop tool: you now see at once what to do** (report of the user: on the phone nothing could be selected or made smaller). Choosing "Crop" shows the whole plan with the frame and all eight handles fully inside the map (so far the map stayed fitted to the detected walls, and the frame and its handles lay outside the visible area). The handles are larger (bigger still on the phone). The instruction now stands directly under the map on the phone as a highlighted box with "Reset crop" (it used to sit below the visible area), on the computer at the bottom of the map so that it no longer covers the top handles. Switching to or from the tool fits the map again. A second finger cancels a running frame drag.

## [2.6.0] - 2026-12-11

### Added

- 3D model: crop (wish of the user: cut off the margin or a garden instead of uploading a second plan). New tool "Crop" in the window "Edit 3D model": a frame on the map with eight handles; drag a handle to resize, drag inside to move it, draw a new one outside. Everything outside is not detected (no hedge, no lettering at the edge, no false door), the floor is drawn only inside, and the camera fits the cut-out into the frame, so the house fills it instead of standing small in the middle. Sensors outside have no place in 3D (in 2D they stay as before). One entry per floor (a rectangle on the plan image, at least 60 units on each side), "Reset crop" removes it, each gesture is one step for "Undo". The previews in the editor show the cut-out too. The server checks the rectangle (whole numbers inside the plan); it is part of the backup. In 2D nothing changes.

### Changed

- Turning the 3D view with a finger or the mouse feels better (wish of the user: "it is no fun to play with"), in the overview, in the preview of the editor chapter and in the preview of the window: the sensitivity follows the size of the surface (a swipe across the surface turns about the same on a phone and on a large screen), the turn keeps coasting after you let go and slows down (a tap or a new finger stops it; a finger that rests before letting go gives no coasting), a nearly horizontal swipe only turns and a nearly vertical one only tilts (no accidental drift on the other axis), two fingers zoom (spread) and turn (twist, clockwise turns the model clockwise), and the screen is drawn at most once per frame. A zoom button during a coast takes over and the coast stops.

## [2.5.1] - 2026-12-11

### Changed

- Plan editor, chapter "3D model": the preview is smaller (a fixed height of at most 240 px instead of the shape of the whole plan, which made it very tall for a plan in portrait format), and the switch "2D | 3D" under it is gone: it only chose how a floor starts and made no visible difference in the editor. A floor with a model always starts in 3D; "Use this angle" still sets the default angle (and also resets an older "starts in 2D"). With the lock open, the overview still switches between 2D and 3D.

## [2.5.0] - 2026-12-10

### Changed

- Window "Edit 3D model": marking or removing several wall pieces at once is now stored as one area (a rectangle on the plan image) instead of one correction point per piece. Removing with a rectangle in "Remove", "Remove" and "Height" for a marked area all use it: one entry hides every piece whose centre lies inside, or gives it its own height. Areas show as a dashed frame on the map (grey: hidden, accent colour: own height). A tap on a hidden piece inside an area brings the whole area back; "Show again" and "Room height" for a marked area remove the areas it touches. A single piece or one whole wall run is still stored as a point. A height that a single piece got by tap still wins over the area. The server checks every area (whole numbers inside the plan, always with an area, height 0.30 to 4.00 m); it is part of the backup like the other corrections.

### Fixed

- Window "Edit 3D model": a hatched area such as a staircase could not be removed (report of the user with a screenshot: "At most 200 corrections of one kind per floor"). The detection turns every hatch line into a small wall piece, and removing stored one point per piece, more than the server accepts per list (200, a limit against oversized plans). With areas, removing it is one entry.

## [2.4.0] - 2026-12-10

### Added

- Window "Edit 3D model": mark an area in every tool (wish of the user). With "Select", dragging draws a rectangle; with "Draw wall" and "Remove", press and hold, then drag (a ring shows that marking has started; a plain drag still draws or removes). Everything inside is selected: wall pieces and openings with their centre inside, drawn walls with both ends inside. A whole wall run inside the rectangle is kept as one point. The selection names its parts ("9 wall pieces · 3 openings") and changes all of them at once: height (room height or own, 0.30 to 4.00 m), remove or show again, kind of the openings (door, window, opening, wall, or "As detected") and the thickness of drawn walls. Each change is one step for "Undo". If the rectangle holds only one piece, run, drawn wall or opening, it is selected as with a tap.

### Changed

- Window "Edit 3D model": with "Select", dragging with one finger or the left mouse button now marks an area instead of moving the map. The map moves with two fingers, the right or middle mouse button, in every tool; the mouse wheel and the zoom bar zoom as before. The hints above the map are shorter.

### Fixed

- 3D view of the plan on the computer: the model used only the frame in the shape of the plan, not the whole dashed area (screenshot of the user with a plan in portrait format: a narrow model in the middle, empty space left and right). In 3D the area now reaches the edge of the card, as the plan does in 2D since 1.182.0, and the model is fitted into this wider area; seen from above it still fits the plan frame exactly, so switching between 2D and 3D does not jump. On the phone nothing changes.

## [2.3.1] - 2026-12-10

Not released; included in 2.4.0.

### Fixed

- Window "Edit 3D model" on the phone: the map was very small (report of the user with a plan in portrait format): it kept the shape of the whole plan image and was cut to 56 % of the screen height. The map now opens on the model itself (walls, openings, drawn walls and sensors, without the empty margin of the image), on the phone it is as wide as the window and as tall as the model needs, up to the tool bar at the bottom; the subtitle is left out there. The button "Fit model" (before "Show whole plan") returns to this section on the computer too.

## [2.3.0] - 2026-12-10

### Added

- Window "Edit 3D model" (mockup "plan-3d-v2", variant A): the chapter "3D model" under "Plan image" opens a large window for all corrections. On the computer the tools are on the left, the map of the detected walls in the middle and the 3D preview with the selection on the right; on the phone it fills the screen with "Map | 3D" and the tools at the bottom. "Apply" puts the changes into the plan draft as one step; they are saved with the plan as before.
- Wall runs: walls that touch each other form a run up to the next junction. A tap selects the whole run, a second tap only the piece. A curved line such as a hedge, which the model builds from many small pieces, is hidden or changed with one tap.
- Height of single walls: a wall piece, a whole run or a drawn wall can get its own height from 0.30 to 4.00 m (for example a stair railing or a hedge), shown hatched on the map.
- Draw walls: tap start and end (or drag); the ends snap to walls, nearly straight walls become straight (Shift: always). Inner or outer wall thickness, own height, delete.
- Remove: tap a wall or drag a rectangle; everything inside is hidden (a whole run with one point). A tap on a hidden wall brings it back.
- Detection "Thin lines too": thin lines that touch a wall become inner walls (they were dropped next to thick walls).
- Moving sensors in 3D: a door contact turns its door leaf open by 75°, a window contact tilts its window inwards, motion shows a cone, smoke a pulsing red ring with smoke under the ceiling, water a spreading pool. Drawn only while something moves.
- Links between sensors and openings: door, window and lock sensors belong automatically to the nearest matching opening (up to 0.8 m); in the window a sensor can be linked to another opening by hand, to none, or back to automatic.
- On the phone the 3D frame is only as tall as the model (with a plan in portrait format there was a large empty band below the model).

### Changed

- The chapter "3D model" in the plan editor now shows the switch, wall height, preview and the button "Edit 3D model"; the map "Detected walls" moved into the new window.
- Corrections are kept as points on the plan image, as before, so they survive a new detection; the server checks every new value (heights, walls, links, "thin lines too") and they are part of the backup.

## [2.2.1] - 2026-12-10

Not released; included in 2.3.0.

### Fixed

- Plan editor, chapter "3D model": every correction on the card "Detected walls" scrolled the side panel back to the top (report of the user). The side panel now keeps its position when the window draws itself again, and the card no longer changes height while you work: the bar "Kind of opening" always stays (greyed out until you tap an opening), and the figures always show how many pieces are hidden.

## [2.2.0] - 2026-12-10

### Added

- 3D model of a floor (wish of the user, mockup "plan-3d-v1"): in the plan editor, tab "Plan image", the new chapter "3D model" raises the walls of the plan image. Doors and windows become openings (a window with sill, lintel and glass, a door with a lintel), floor, furniture and lettering stay flat on the floor with the plan image, and the zones colour the floor as in 2D. The scale is estimated from the width of the doors (0.9 m each); without a door the plan counts as 12 m wide. Wall height 2.00 to 4.00 m (default 2.50 m). Everything is computed in your browser; Home Assistant only stores the setting and your corrections.
- Corrections in the editor: the card "Detected walls" shows what was recognised. A tap on a wall piece hides it (or shows it again), a tap on an opening lets you choose its kind (door, window, opening, wall). Corrections are stored as points on the plan image and survive a new detection; "Reset corrections" removes them.
- A floor with a 3D model starts in 3D. With the lock open, the bar "2D | 3D" switches the view, dragging turns and tilts the model, two fingers or the mouse wheel zoom, a double tap returns to the default. "Save view" keeps 2D or 3D, angle and zoom on this device; closing the lock without saving returns to the saved view. In the editor, "Use this angle" makes the angle of the preview the default of the floor for every device. With the lock open, "Walls" chooses how walls are drawn: "See-through front" (default; the walls facing you are transparent), "Full" or "Low"; the choice is kept on this device. Sensors stand as markers at their place in the room; a tap opens the small window as in 2D.
- Display only: the model never affects the alarm, and the dashboard card stays in 2D for now. Not tested: photos, scans and hand sketches; a browser without WebGL keeps the floor in 2D.

## [2.1.3] - 2026-12-10

### Fixed

- Once in the bar with the menu button, the main tabs stay there until you scroll back up yourself (screen recording of the user): choosing a shorter sub-tab (for example "Monitoring" or "Alarms" in the log after "All events"), or a page that drew itself again, shortened the page, the browser moved the scroll position up and the tabs came out of the bar again. The page now gets just enough room at the bottom before the next frame, and the tabs stay in the bar.
- "Detect rooms" no longer takes doors for walls (screenshots of the user): the swing of a door was proposed as a room of its own or cut a wedge out of a room. Each gap in a wall is now checked for a quarter circle as wide as the gap at one of its jambs (two halves for a double door; with the door leaf also right in a corner); door arc and leaf are no longer walls, and the gap of the door is closed. Thick walls stay thick on plans with many thin lines (railings, glass lines, furniture), and a long thin line counts as a thin wall only if it touches a wall: a table or a bed is no longer proposed as a room.

## [2.1.2] - 2026-12-10

### Changed

- Windows on the phone begin 18 points below the status bar, about where the icon of the window starts, and their top corners are rounded (wish of the user). The strip above them has the colour of the page background, like the bar with the menu button, so the windows no longer look squeezed in under the status bar. Small questions in the middle of the screen stay as they are.
- The window "View" shows only what belongs to the chosen layout (wish of the user): the columns with "List", the details on the cards with "Cards". Both settings are kept as before.

### Fixed

- Switching to another tab in the bar with the menu button could leave a dark rectangle below the bar, and the capsule did not sit at the chosen tab (screenshots of the user): when the tabs arrived in the bar while the capsule was still gliding to the new tab, it stayed where it was during the drawing in. It now always sits at the chosen tab as soon as the tabs are in the bar.

## [2.1.1] - 2026-12-10

### Changed

- The bar with the menu button is a few points taller (50 instead of 44): the menu button and the small tabs stay where they are, with a little more room below them before the content begins (wish of the user).

### Fixed

- Right after the tabs arrived in the bar, they shifted slightly back and forth for a moment (screen recording of the user): the short spring on arrival moved the background and the tabs around different points. The spring is gone; once in the bar, nothing moves any more.
- While being drawn into the bar, the icon of a tab could lie over the first letter of its text for a moment; it now moves beside the text first and then down to its height.

## [2.1.0] - 2026-12-09

### Added

- Main tabs in the bar (wish of the user, mockup "kopf-reiter-v1", variant A "suck in"): wherever the invisible bar with the menu button is visible (on the phone, or on the computer with the sidebar hidden), the three main tabs "Overview", "Log" and "Configuration" move into the bar while scrolling. As soon as they reach it, they shrink pixel by pixel, the icon moves next to the text, and they stay there, small, to the right of the menu button, with a short spring when they arrive. Scrolling back up brings them out again. So the tabs can be switched further down the page too.
- A tab chosen in the bar opens its page at the top, scrolled just far enough that the tabs stay in the bar (wish of the user); short pages get just enough room at the bottom for that. A tab chosen in the big tabs opens its page at the very top as before.
- Like every tab bar, the capsule in the bar can be grabbed with a finger and dragged to another tab.

### Changed

- With the bar the header row (logo, alarm system and tabs) no longer stays at the top while scrolling in Log and Configuration; its tabs are in the bar instead. Without the bar (computer with a visible sidebar, kiosk mode, Home Assistant before 2026.9) nothing changes.

## [2.0.1] - 2026-12-09

### Fixed

- Swiping between floors on the plan sometimes did nothing, mostly when swiping slowly, and then a few more swipes in a row did nothing either, until it suddenly worked again (report of the user). Cause: until a swipe is recognised (the first few pixels), the panel does not hold the finger, so that a tap on a sensor still opens its small window. If the overview was redrawn in that moment (for example because a sensor changed its state), the finger lay on an element that no longer existed: the panel lost the gesture and treated it as still running for up to three seconds. A slow swipe spends longer in that first phase, so it was hit more often. Now the overview waits with redrawing while a finger lies on the plan and no swipe is recognised yet (at most until the swipe is recognised or the finger is lifted), and the plan follows the gesture even if the element under the finger is replaced. The same applies to the plan card for dashboards.

## [2.0.0] - 2026-12-09

### Changed

- The side panel is now its own panel of Home Assistant (with Home Assistant 2026.9 or newer) and reaches the bottom edge of the screen, like the dashboards (wish of the user, report with screenshots: the dark strip at the very bottom was still there with 1.189.2). Home Assistant keeps that strip free below every iframe panel on purpose; an own panel may keep the space for the status bar and the home bar itself, which Home Assistant offers since 2026.9 ("handle_safe_area"). Now the plan, lists and the overview reach the bottom edge; only bottom bars, buttons and messages keep the space for the home bar. At the top the status bar sits on the background of the panel.
- Instead of the header of Home Assistant there is an invisible bar with only the menu button (44 points, the smallest safe touch target), in the colour of the background. It opens the sidebar of Home Assistant and shows a dot for open notifications, like the button of Home Assistant. Like Home Assistant, it appears only where the sidebar is not visible: on the phone, or on the computer with the sidebar hidden. On the computer with a visible sidebar the panel starts directly with logo and alarm system. Bars that stay at the top while scrolling stick below it; nothing is covered.
- Swiping in from the left edge opens the sidebar in the Companion app on the iPhone and iPad (on by default, setting "Gestures" of the app). The Android app has this gesture too, but without an action by default, and not when the gesture navigation of Android uses the left edge for "back"; the menu button is there for that.
- With Home Assistant before 2026.9 the panel stays an iframe panel as before, with the header of Home Assistant and the strip at the bottom; nothing else changes there.

### Removed

- The workaround from 1.189.2 that stretched the frame of the panel over the strip at the bottom: it had no effect on the iPhone. The own panel replaces it.

## [1.189.2] - 2026-12-09

### Fixed

- Plan: a zoom typed into the number field below the plan only counted after leaving the field. While the keyboard was open, "Save" stayed greyed out and a tap on it did nothing; closing the lock afterwards brought back the previously saved view (report of the user with screenshots). Now "Save" is available as soon as the typed number differs, takes it over and saves exactly this view, also when the field keeps the focus (iPhone). Closing the lock alone still saves nothing and brings back the saved view.
- Phone: the dark strip at the very bottom of the panel is gone (report of the user with screenshots: "it may go all the way down", like the dashboards of Home Assistant). Home Assistant keeps this strip free above the home bar for every iframe panel; the panel now extends itself over it, so the plan, lists and the overview reach the bottom edge. Only bottom bars, buttons and messages keep the space for the home bar. Scrolling and swiping between floors work the same, also when the finger starts in the former strip. The panel only changes its own frame and only when the layout of Home Assistant is the expected one; otherwise everything stays as in 1.189.1.

## [1.189.1] - 2026-12-09

### Fixed

- Phone: below the bottom bars (for example "Save" in the plan editor or "Done" in the window "View") the space for the home bar of the iPhone was kept free twice (report of the user with screenshots). Newer versions of Home Assistant already end the panel above the home bar (the dark strip at the very bottom belongs to Home Assistant); the panel now notices this and no longer adds the same space again. That gives the plan and every window about 34 points more room. If Home Assistant lets the panel reach the bottom edge (older versions), the panel keeps the space as before.

## [1.189.0] - 2026-12-09

### Changed

- Reception check: "Counts as failed after" and the waits of the expert mode now allow up to 365 days instead of 14 (wish of the user). If the limit is longer than the time between two checks, an orange note below the field says so: while a check is running, the checks in between are skipped (as before, now visible). A restart of Home Assistant ends a running check without a result; with a long limit that happens more often.

### Fixed

- Reception check: an invalid limit coloured the field red without saying why. Now the allowed range is written in red below the field.
- Reception check: with long limits the times in the timeline "How it works" ran into the symbols ("114 h 17 min 9 s"). They now use at most two units ("4 d 18 h"), also at the arrows between the steps.
- Reception check: after a check that lasted longer than the time between two checks, the self-test reported the skipped weekly, monthly or quarterly checks as overdue. Now the times that passed during a check count as done for every rhythm, as they already did for a custom interval.

## [1.188.2] - 2026-12-09

### Fixed

- Plan: swiping between floors no longer flickers (report of the user: "still not clean"). The overview redraws the plan several times during a swipe (when it starts, on release, when it settles and whenever a sensor changes); every time the plan image was created anew and had to be decoded again, so on the iPhone it briefly showed an empty area. Now the plan images stay the same through every redraw, in the panel and in the dashboard card. In addition the images of all floors are loaded in advance and only shown once fully decoded, so the next floor no longer appears without its image and pops in during the movement.

## [1.188.1] - 2026-12-09

### Fixed

- Plan: swiping between floors looks clean again (report of the user with a screen recording). With a zoomed plan, parts of the previous floor stayed visible next to and below the new one while it slid in, and with floors of different height the frame jumped to the new height at the moment of the change, so the plan seemed to stutter. Now every floor slides in its own rounded, clipped area (also the one you swipe away), and the frame changes its height smoothly along with the movement instead of jumping. The gesture itself is unchanged.

## [1.188.0] - 2026-12-09

### Changed

- Battery level: measuring errors are caught in the background (wish of the user). Some sensors briefly report an impossible value (for example 80 % - 3 % - 78 % within minutes); until now that sent "Low battery" and coloured the sensor orange in the overview, on the plan, on the status card and in the dashboard card. Now a drop of at least 25 points that is faster than a battery can discharge (2 points per minute plus 10) is held: until it is confirmed, the last credible level applies everywhere. It is confirmed by another report of the device with a matching value at least 10 minutes later (also the same number again), otherwise after 6 hours; if the level comes back before, the wrong value is dropped silently. A rise, a slow drop and a large drop after a long time without a report count at once. The history and the forecast of the sensor view leave out such a short drop (until now the rise after it even counted as a battery change). The rule follows Device Panel 2.43.0, with one difference: there a held value counts after 30 minutes even if the sensor has not reported again. Nothing of this is shown; a held level survives a restart of Home Assistant. The "3 checks in a row" for the notification stay.
- Log: the tab "Alarms" carries a red symbol, the tab "Monitoring" an orange one, like the tabs of the modes (wish of the user); the texts stay as they are.

## [1.187.1] - 2026-12-09

Not released; included in 1.188.0.

### Changed

- Phone: with the lock closed, "Edit plan" below the plan is as wide as the buttons next to the zoom bar when the lock is open and in the editor (wish of the user): an invisible placeholder keeps the place of the zoom bar, so the row always has the same layout and the button no longer changes its width when you open the lock. If the text does not fit next to the placeholder (narrow phones), the placeholder gives way and the text stays. On the computer nothing changes.

### Fixed

- Phone: tapping the zoom field below the plan hid the row with the field under the keyboard (report of the user with a screenshot). The panel runs in a frame of fixed height, so iOS did not move the field up by itself. Now the panel scrolls the row just above the keyboard as soon as it appears, in the overview, in the editor and in the dashboard card "Plan"; when the field loses the focus, everything is as before. On the computer nothing changes. New suite `planzoomkb-e2e.mjs`.

## [1.187.0] - 2026-12-09

### Changed

- Plan: swiping between floors is easier (report of the user: "a bit too strenuous", the plan seemed to stick). A quarter of the width (at least 60 instead of 90 pixels) is enough instead of 30 %, the time limit of 0.8 seconds is gone (a calm drag over the threshold also changes the floor), a quick flick changes from 10 % of the width instead of 18 %, and the plan follows the finger more directly (it starts after 10 instead of 18 pixels and lags behind by at most 20 instead of 38 pixels). Scrolling the page still never changes the floor.

## [1.186.0] - 2026-12-08

### Added

- Everything around the plan from 1.184.0 to 1.185.1 is back, now that the cause of the faulty swiping on the iPhone is found and fixed (1.185.4): the row with the controls directly below the plan in the overview, the dashboard card and the editor (zoom bar on the left only where it works, buttons on the right; on the phone "Save" with text and the pencil alone), the field to type the zoom in the unlocked view, and in the editor "Set view as default" greyed out until the plan was moved or zoomed (wish of the user).

### Fixed

- Zoom field of the view: on the iPhone a field often keeps the focus after tapping somewhere else. A tap outside the field and closing the lock now always release the focus, and the view never waits for the field before redrawing (in 1.184.0 a stuck focus could stop the redrawing for good).

## [1.185.4] - 2026-12-08

### Fixed

- iPhone: swiping sideways on the plan moved the whole panel instead of switching the floor, since 1.182.0 (report of the user with a screen recording; the cause of the trouble with swiping in 1.185.0 to 1.185.3 as well). When the plan was zoomed (for example with a saved default view), it reached beyond its frame and was only cut off visually; for scrolling the page counted its full width and was wider than the screen (on the phone 610 instead of 390 px). The plan card now cuts its content off at the sides, so the page is never wider than the screen; the wide area on the computer stays. New suite `planoverflow-e2e.mjs`.

## [1.185.3] - 2026-12-08

### Changed

- Plan in the overview and dashboard card "Plan": the zoom percentage of the unlocked view is plain text again, as up to 1.183.x; the field to type a number (since 1.184.0) is removed for now. Suspected cause of the faulty swiping on the iPhone since 1.184.0 (report of the user): while the field had the focus, the overview did not redraw, and on the iPhone a field often keeps the focus after tapping somewhere else; the end of every swipe between floors needs that redraw. This version tests the suspicion: if swiping works again, the field comes back with a safe focus. The field in the plan editor stays.

## [1.185.2] - 2026-12-08

### Fixed

- iPhone: swiping sideways still worked badly with 1.185.1 (report of the user). Everything around the plan is back to the state of 1.184.0: the gestures, the zoom bar on the plan, the save button next to the floors, "Edit plan" below the legend and the button "Set view as default" in the editor. The row of controls below the plan from 1.185.0 is removed again.

## [1.185.1] - 2026-12-08

### Changed

- Plan editor: "Set view as default" is greyed out until the plan is moved or zoomed in the editor, and greyed out again after setting it (wish of the user), like "Save this view on this device" in the overview.

### Fixed

- iPhone: the swipe gestures of the panel worked badly since 1.185.0 (report of the user: swiping between floors on the plan, grabbing the capsule of a tab bar and dragging it). The rule of 1.185.0 that allowed only vertical scrolling with the finger is removed again; all gestures work as in 1.184.0. A swipe to the side above or below the plan can move the panel sideways again, as before 1.185.0.

## [1.185.0] - 2026-12-08

### Changed

- Plan: one row of controls directly below the plan, the same in the overview and in the editor (wish of the user, mockup `plan-steuerung-v1`, variant D): on the left the zoom bar, only where it works (lock open, editor); on the right the buttons. Lock closed: "Edit plan". Lock open: "Save this view on this device" and "Edit plan", on the computer both with text, on the phone "Save" with text and the pencil alone. Editor: "Set view as default" (on the phone "As default"). If a text does not fit next to the zoom bar, only the icons remain and share the space equally; the full text stays as tooltip. Before, the zoom bar floated on the plan, the save button stood next to the floors and "Edit plan" below the legend; with the lock open there was no way to the editor except the button below the legend.

### Fixed

- Phone: a swipe to the left or right above or below the plan, in the list, in the cards, in windows and in the plan editor moved the whole panel sideways (report of the user with screenshots from the iPhone; only on the plan it did not). Every vertical scroll area, the windows and the panel itself now allow only vertical scrolling and zooming with the finger; rows that scroll sideways (filter pills, floors, wide tables) keep scrolling and no longer pass a swipe beyond their end on. New suite `noswipe-e2e.mjs`.

## [1.184.0] - 2026-12-08

### Added

- Plan in the overview, unlocked: the zoom percentage is a field like in the editor (wish of the user, screenshot on the phone): tap it, type a whole number (50 to 800) and press Enter; a value that is too large or too small is limited, anything that is not a number leaves the zoom as it is. The view does not redraw while you type, even if a sensor changes. The dashboard card "Plan" has the same field.

### Changed

- The zoom field is a little larger in the overview and in the editor (higher and wider; on the phone 16 px text so that iOS does not zoom the page when typing).
- Plan editor: the button below the plan is now called "Set view as default" (it applies the section as the view of the floor for all devices) and carries the same icon as the save button of the view in the overview (eye with a disk). On the phone it moves to its own line if the text does not fit next to the zoom buttons, and the zoom buttons never break across lines (wish of the user).

## [1.183.1] - 2026-12-08

### Added

- Self-assessment against the Integration Quality Scale of Home Assistant (`quality_scale.yaml`, wish of the user): every one of the 54 rules with its state and the reason; a test keeps the file complete and checks several statements against the code. Home Assistant awards a tier only to integrations in its core, so the manifest names none.
- Tests: the test run on GitHub now measures the test coverage per module and warns about every module at 95 % or below; new tests for paths that ran in no test so far (covers and lights return to their position, brightness and colour temperature after an alarm; a failure while saving the state never stops a step, a group, a tone or an "undo"; a step whose remaining time cannot be determined runs with its set duration; "Silence alarm" works even if remembering it fails; damaged entries of the delivery check and of the health check are dropped). Every module is now above 95 %.
- Manual: new sections "How the values update", "Examples for automations", "Adding, options and removal" (the dialogs of Home Assistant and how to remove Alarmageddon, with everything that stays on purpose) and "Troubleshooting".
- The service "Acknowledge alarm" has its own icon in the list of actions of Home Assistant.

### Changed

- Dialogs of Home Assistant: two outdated texts corrected. When adding an alarm system the dialog said the sensors were chosen afterwards in the options; it now points to the side panel and its setup assistant. The options dialog said the graphical setup would follow in a later version; it now says that these and all other settings are also in the side panel.
- The status sensor takes its icon from the icon translations of the integration (`icons.json`) instead of the code. It is the same icon; the state no longer carries an attribute `icon`.

### Removed

- Unused code in the self-test (a second way to remove the repair issues that nothing called). No change in behaviour.

## [1.183.0] - 2026-12-08

### Added

- Plan editor: guides while dragging, as in presentation programs (wish of the user). Drag a sensor or a freely placed name close to the line of another sensor or name, horizontally or vertically, and it snaps to it; a dashed line runs across the whole plan and the sensors on that line get a ring. Only while dragging; the switch "Guides" next to "Grid" turns them off, on the computer Alt (Mac: Option) while dragging does too. The arrow pad keeps moving by exactly one step. Works with a rotated plan image as well.
- Sensor view: the list of events can be sorted by every column for every sensor (wish of the user): a tap on the column header sorts, a second tap reverses. Until now only sensors of the monitoring could be sorted.

### Changed

- Sensor view: the sorting, the search and the tab of the list start again each time the window opens: by time, newest at the top (wish of the user). Until now they were kept while the same sensor was opened again.
- Sensor list: the column "Forecast" is now called "Battery left" (wish of the user); it shows how long the battery is expected to last.
- Plan in the overview, on the phone: the button "Edit plan" is half as wide and aligned to the right (wish of the user); until now it spanned the full width.

### Fixed

- Overview and configuration, on the computer: when scrolling down, a thin line appeared left and right of the fixed header rows (the shadow of the cards running underneath). The fixed rows now cover the margin on both sides, as they already did on the phone for the filters of the overview.

## [1.182.0] - 2026-12-08

### Changed

- Plan in the overview, on the computer: with the lock open the area for zooming and moving spans the whole width of the card (wish of the user). The dashed line surrounds the whole width, you can also drag next to the plan, and zoomed or moved the plan is only cut off at the edge of the card. Until now the area was a frame shaped like the plan; for a plan in portrait format it was narrow, and everything outside it was cut off although the card had room. Without zoom the plan looks as before, saved views keep their meaning, and on the phone (where the area is already as wide as the card) nothing changes. The plan card for the dashboard behaves the same.

## [1.181.1] - 2026-12-08

### Changed

- Plan editor: in the bar "where?" of the sensor list and of the window of a zone or an area ("Not placed / Placed / All", "In the area / Not placed / All") the number of each tab now stands as a pill in its top right corner; symbol and name stand centred one below the other (wish of the user; until now the number stood next to the symbol). The numbers and what they count are unchanged.

## [1.181.0] - 2026-12-08

### Added

- Setup assistant, step "Modes": a new chapter "Monitoring" with the row "Monitor readings" (for example a fridge that gets too warm or a damp cellar; never an alarm; off by default). The row is always there; without suitable readings it says so, and sensors can be added later. Only when it is switched on, the step "Monitoring" follows; the step list and "Step 1 of N" follow the switch at once, saved with "Next".

### Changed

- Setup assistant: the step "Monitoring" appears only when monitoring is switched on in the step "Modes", and it has no switch of its own any more. Until now it appeared as soon as Home Assistant had suitable readings, with its own switch "Use monitoring".
- Plan editor: on the computer the window "Edit plan" is as wide as the panel behind it and aligned with it (until now at most 1480 pixels, centred). The windows opened from it (zone or area, floors, floor) are as wide as any other window (880 pixels) instead of as wide as the editor.

### Fixed

- Setup assistant: after a jump from "More features" on the page "Done" (for example to the routines) and closing that window, the animation of the page "Done" no longer plays again.

## [1.180.0] - 2026-12-08

### Added

- Plan editor: "Detect rooms" finds the rooms in the plan image and suggests them, numbered and dashed on the plan (wish of the user). The button stands in the empty list "Areas and zones" and below the list once shapes exist; without a plan image it is locked and names the reason. In the card "Suggestions" each room is a row to tick (all ticked at first); a tap on a row or on the number on the plan ticks or unticks it, unticked rooms stay grey on the plan. "Take over N" creates the ticked rooms as zones "Room 1", "Room 2" … in one step for "Undo" (each keeps the number shown on the plan), "Discard" leaves everything as it was. Give each room its name and choose zone or area afterwards with the pencil, as with any shape. On the phone the two buttons stand directly below the plan.
- "Detect rooms" also runs over a plan with drawn shapes: what is already drawn stays as it is and is never suggested again (a room that lies half in an existing shape counts as drawn); only the missing rooms are suggested, with the next free numbers, and the card says how many were skipped. Changing a shape while suggestions are shown discards them.
- How rooms are found: everything is computed in the browser, the server still never decodes an image. Doors and windows in a straight wall are closed (gaps up to about a quarter of the plan width, never across a wall that crosses the gap, so a hallway between rooms stays open); with thick walls, door arcs, hatching, furniture and lettering are ignored, long thin lines stay walls. Edges go to the middle of an inner wall and through an outer wall, so door and window contacts on the outer wall belong to the room. A new zone takes the sensors lying in it, like a drawn one.
- Known limits: an open passage without a wall gives one room; very wide openings are not closed; sloped and round walls give a simplified outline ("Auto-align" helps afterwards). Tested on seven reconstructed plans and on a screenshot of a real plan; photos, scans and hand sketches are untested.

## [1.179.0] - 2026-12-08

Not released; included in 1.180.0.

### Changed

- Plan editor: an SVG plan image is taken over sharp. Until now the browser rasterized it in its own size, often only a few hundred pixels wide, so lines became blurred when zooming in. Now it is rasterized with up to 4096 pixels on the long side (at most 12 million pixels, the limit of the server) and kept as PNG; only if the file would be too big, it tries smaller PNG sizes before falling back to JPEG. Photos and other raster images stay at most 2400 pixels: enlarging them would not make them sharper.

## [1.178.0] - 2026-12-08

Not released; included in 1.180.0.

### Added

- Plan editor: a plan image can be dragged from the computer (for example from the file explorer) into the green area of the floor window. While a file hovers over it, the area turns stronger; dropped, the image is prepared and uploaded exactly as with "Choose image". A file dropped elsewhere in the window is caught, so the browser no longer opens it itself and leaves Home Assistant. A click on the area opens the file selection too.
- Plan editor, window "Floors": the grip on the left of each row works now. Drag a floor to its new place (a line shows where it lands; it moves only when you let go, one step for "Undo"), or use the arrow keys on the grip.

### Changed

- Plan editor, window "Floors": the list now has the same order as the floor bar, the top row is on the far left. Until now the highest floor stood on top and thereby on the far right in the bar. Up and down move a floor one place to the left or right in the bar.

## [1.177.0] - 2026-12-08

### Added

- Plan editor, "Auto-align": the edges of the other areas and zones on the floor count as lines too. An edge that runs close along an edge of another shape (within 2 % of the plan width, at most 15 degrees slanted, along at least 60 % of its length) goes exactly onto it, so neighbouring zones meet without a gap or an overlap. Several shapes in a row on the same line count together. If a line of the plan image lies clearly closer, it wins; otherwise the other shape goes first. Until now only the plan image counted, and the grey outlines of the other zones in the editor are not part of the image. Auto-align now also works on a floor without a plan image, as long as there is another area or zone.
- Plan editor, "Auto-align": an edge that finds no line but is nearly horizontal or vertical (up to 4 degrees) becomes exactly horizontal or vertical, through its middle; points of a free form on that side move onto it. A deliberately slanted edge (more than 4 degrees) stays. The suggestion says how many edges were straightened.

## [1.176.0] - 2026-12-08

### Added

- Plan editor: the list "Areas and zones" has a search field like the sensor list. It searches the name and the kind ("Area", "Zone"); while you type, the count in the title shows "N of M", the X empties the field.

### Changed

- Plan editor, "Auto-align": thin light lines are found reliably. Until now the editor measured across an edge only once per plan unit, so a stroke one pixel wide often fell between two measuring points and stayed invisible: on plans with thin grey lines an edge kept its slant or stayed next to its line. Now it measures in quarters of a unit, evens out image noise along the edge and works at the full resolution of the plan image. Faint furniture still does not pull anything; very faint lines (less than about an eighth of the brightness range) may still not be found.
- Plan editor, "Auto-align" with a free form: several points on one wall now count as one side. The whole side is searched as one line (so short pieces between close points are aligned too), and the points in between move onto that line. A real bend of the wall (from 12 degrees) stays a corner.
- Plan editor: the button "Auto-align" has its own symbol (a shape in the corner of a wall with a spark) instead of the magnet.
- README in English and German: shorter and clearer, also on a phone in HACS: the features as a list instead of a table with three columns (it was wider than the screen), fewer badges, buttons to open the repository in HACS and to add the integration, images load only when you scroll to them, the coffee button at the end.

## [1.175.0] - 2026-12-08

### Added

- Plan editor: "Auto-align" lays the edges of a selected zone or area onto the lines of the plan image. For every edge the editor looks in a narrow strip on both sides (up to 2 % of the plan width) for a wall edge or a stroke in the image. An edge is only pulled onto a line that runs along at least 60 % of its length: a door interrupts the line only briefly and does not matter, a large opening, a passage or a piece of furniture does not pull anything. Slanted walls work as well, and an edge that was drawn slightly rotated is turned onto its wall; nearly horizontal and vertical edges come out exactly straight. With a thick wall the edge goes to the side it already lies closest to, with a thin stroke to its middle. Short edges (under 4 % of the plan width) are not searched; they follow their neighbours. The result is a suggestion: dashed on the plan, with "Apply" (one undo step) and "Discard"; touching the plan discards it. Sensors stay where they are. No corner moves further than 5 % of the plan width, and if nothing fits, nothing changes and a message says so. Everything is calculated in the browser; the server still never decodes an image. On a floor without a plan image the button is disabled. Checked on rebuilt plans (thick grey walls, line drawings, slanted walls); on photos or hand sketches it may find fewer lines.

## [1.174.0] - 2026-12-08

Not released; included in 1.175.0.

### Added

- Plan editor: a zone or area remembers sensors you excluded by hand. Until now a shape took in every sensor it was moved, resized or redrawn over, also one you had unticked in its window before; the next small move put it back. Now a sensor that lies inside the shape and is unticked in the window of the zone or area is excluded (the row carries the mark "Excluded", a hint above the list explains it). Moving, resizing, dragging a corner and "Redraw" do not add it again, and neither does dragging the sensor itself around inside the shape. With the shape selected, the side panel lists these sensors under "Excluded", each with a round plus button "Add again", and on the plan they carry a dashed ring. A sensor that no longer lies inside the shape, or was removed from the plan, drops out of the list; if it comes back inside later, the shape takes it in again. The list is saved with the plan and is part of the backup.

### Changed

- Plan editor: the buttons of a selected zone, area or sensor are equally wide and stand in two columns (they used to be as wide as their text). On a phone they carry short texts ("Edit", "Redraw", "Delete"; the full text stays as tooltip) so that two fit next to each other.

## [1.173.0] - 2026-12-07

### Changed

- Plan editor, list of sensors: the filters now show how they belong together (mockup "plan-sensorfilter-v1", variant A). On top a tab bar "Not placed / Placed / All" with the number of sensors on every tab, below "Type" with "All types" first and every type with its number, then a line such as "6 of 47 sensors" and, while a type is chosen, "Reset type". Until now "Not placed", "All" and the types stood as pills of the same look in one row, the types without numbers, and it was not clear that "All" only meant the placement. A tab counts the sensors that match the search, of every type; a type counts only within the chosen tab, and types without a match there disappear (the chosen one stays). New: "Placed" (also sensors on other floors).
- Window of an area or zone: the same pattern with "In the area" (or "In the zone") / "Not placed" / "All" and the types with numbers; ticking a sensor updates the numbers at once, the list stays as it is. The filter "On this floor" is gone: the window only offers the sensors of this floor and the unplaced ones, so it was "All" without "Not placed"; with four tabs the bar would not fit in one line on a phone.

### Fixed

- Window of an area or zone: a sensor of the shape that stands on another floor said "not placed yet" and counted as not placed; it now says "on <floor>".

## [1.172.1] - 2026-12-07

Not released; included in 1.173.0.

### Changed

- Every button "Save" in the panel carries the floppy disk instead of the check mark: in the footers of sensors, actions, monitoring, messages, alarm system and plan editor, and in the windows for routines, codes, HealthCheck services, recipient groups, display name, presets, renaming and uploading a sound (those last three had no symbol). The check mark stays for "Apply" in windows that only change the draft.

## [1.172.0] - 2026-12-07

### Changed

- Floor plan with the lock open: the button that saves the section on this device looks like the button "View" (square with rounded corners, the symbol in a tile in the accent colour) and shows an eye with a small floppy disk instead of a round button with a floppy disk. It stays in the same place right of the floors, is as large as before (44 × 44 px) and does the same; as long as the section has not changed, the tile is grey. Also on the dashboard card "Plan".

## [1.171.0] - 2026-12-07

### Changed

- Overview on the phone: the choice of alarm system, area and type no longer sticks at the top. It stands in a row of its own below the filter pills and scrolls away under the fixed header, so the plan and the list get more room; the bar (List, Cards, Plan), the search and the filter pills stay at the top as before. The spacing is the same everywhere: pills to the choices, choices to the plan or list, and the strip below the pills while scrolling. The fixed header now also covers the margin on the left and right, where the shadow of the card below used to show as a thin line.
- Dashboard card "Plan": the bar of floors carries the sliding capsule as in the panel. It glides to the chosen floor, moves along while swiping between floors and can be grabbed with a finger and dragged to another floor. Panel and card use the same building block for it.

## [1.170.0] - 2026-12-07

### Changed

- Sensor view of doors, windows and locks: every change is a row of its own with its own time, "Opened" and "Closed" (for locks "Unlocked" and "Locked", the closing with a green dot), the duration at the closing. Until now there was one row per opening with its duration, and the time of closing or locking did not appear. A sensor that was already open before the chosen period only shows its closing; if it goes unreachable while open, the row "Unreachable" follows instead of a closing. The number above the list counts these rows for the whole period, also when the list only shows the newest 300 sections (the server sends it as `rows_total`). Motion and other sensors keep one row per event.

## [1.169.0] - 2026-12-07

Not released; included in 1.170.0.

### Changed

- Plan editor: every selected area or zone starts in "Rectangle" mode, however it was drawn, because moving it or dragging it larger or smaller is far more common than editing single corners. "Freeform" applies until another shape or none is selected; "Redraw" still starts with the kind the shape was drawn with.

## [1.168.1] - 2026-12-07

### Changed

- Plan editor: the button that finishes drawing a shape no longer says "Done" with a check mark, but shows a floppy disk with "Create" for a new area or zone and "Apply" for "Redraw". The hint for drawing a freeform names the same button. The plan is stored as before only with "Save".
- Plan editor on the computer: the zoom bar ("−", zoom value, "+", "Fit the whole plan", "Set view") and the hint on Ctrl + mouse wheel now stand in a line below the plan surface instead of lying on the plan, where they covered handles and the size shown while dragging.
- Plan editor: "Place" brings the tab "Sensors" with the tray to the front of the side panel; a selected area or zone is deselected, as when switching to that tab.

### Fixed

- Plan editor: the plus between two corners of a freeform sat slightly next to the centre of its circle, depending on the font of the system. It is now drawn instead of being a character and sits exactly in the centre.

## [1.168.0] - 2026-12-07

### Changed

- Plan in the overview: "Edit plan" moved from the top right next to the lock to the bottom right of the plan card, as an angular button with text like "Presets". On the computer it stands to the right of the legend in the same line, on the phone in its own line below the legend across the full width. The top right now only holds the lock, next to the floors only the floppy disk appears when the lock is open.

## [1.167.0] - 2026-12-07

### Changed

- Plan editor: the button next to the floors is no longer a round pencil but an angular button with the floor symbol and text, "Manage floors" (on the phone "Floors"), like "Presets". It opens the window "Manage floors" as before; there is no second pencil in the editor any more (the round pencil of the plan opens the editor). On the computer the floor tile in front of the floor bar is gone, the symbol is on the button now. On the phone the button stands next to the floors when it fits, otherwise in its own line below.

## [1.166.0] - 2026-12-06

### Added

- Plan editor: every area and zone can be edited as "Rectangle" or "Freeform". As a rectangle, a dashed frame with eight square handles surrounds the whole shape: a corner handle drags in both directions, an edge handle in one; the whole shape gets larger or smaller and all edges stay parallel, a freeform shape too (the sensors stay where they are, the name placed by hand moves along). While dragging, the size is shown at the handle. As freeform, every corner has its own round handle and a plus between two corners inserts a new one, as before.
- The choice is preselected with how the shape was drawn: new shapes remember it (saved with the plan and in the backup); older shapes with four straight corners open as a rectangle, all others as freeform. Switching only changes how you edit, never the shape itself; "Redraw" remembers the new kind.

### Changed

- Plan editor: three tools "Move", "Place" and "Draw" instead of four. A second bar appears only when it is needed: while drawing it offers the shape ("Rectangle" or "Freeform", "Draw" remembers the last one), while an area or zone is selected with "Move" it offers the way to edit it. On the phone it stands left-aligned below the tools with its own gap, on the computer indented directly under its tool.
- "Freeform" replaces "Polygon" everywhere.

### Fixed

- Plan editor on the computer: on a narrow surface (for example in a window about 1200 pixels wide) the hint "Ctrl + mouse wheel: zoom …" covered the zoom value. When both do not fit side by side, the hint now stands above the zoom bar.

## [1.165.1] - 2026-12-06

Not released; included in 1.166.0.

### Changed

- Plan editor on the phone, tab "Plan image": the two turn buttons stand side by side ("90° left", "90° right"; the full name stays as tooltip), "Reset" below them, half as wide.

## [1.165.0] - 2026-12-06

### Added

- Self-test window: the tile of the delivery check lists the monitored recipient groups, one line each with a traffic-light dot (green: all phones confirmed, red: at least one phone without confirmation, orange: check running, grey: not testable), the phones with confirmation out of the testable ones and the time of the last signal (the newest confirmation of one of its phones).

### Changed

- Self-test window: "What does the self-test check?" stands at the top, above the result; the tile of the delivery check follows the result.
- Plan editor: the controls "Turn 90° left", "Turn 90° right", "Reset" (plan image) and "Grid" (control pad) are angular with the symbol in a tile, like "Presets", instead of looking like filter pills; "Grid" shows "on" with frame and tile in the accent colour. On the phone the three buttons of the plan image stand below each other with equal width.

### Fixed

- Plan editor: deleting an area or a zone (in the list, in the side panel and in its window), deleting a floor and removing a sensor from the plan (button and Delete key) now ask first, like everywhere else; an empty floor too, and the text names what is deleted. Until now areas, zones and sensors disappeared at once.

## [1.164.1] - 2026-12-06

### Changed

- Plan editor on the computer: the tools in the bar on the left show their name below the symbol, as on the phone; the line below the last tool is gone.
- Texts speak only of "Backup", no longer of "Alarmageddon backup" (titles of windows, confirmations and the message about a failed automatic backup).

### Fixed

- Window "View", chapter "Names": the symbols of the two switches stay small and square on the phone (they were stretched wide).
- Plan editor below a width of 1200 pixels: the tabs of the side panel show the symbol above the name; until now the names were cut off.
- Tab bars in several rows (for example the modes on the phone in two rows): the grabbed capsule now follows the finger in every direction, also down, up and diagonally, and the tab under it is chosen (it keeps its size on the way, so a wide tab in between no longer makes it stick). Until now it only moved left and right. In bars with one row, moving up or down first still scrolls the page.
- Plan editor: the tool "Move" shows arrows in four directions instead of a mouse pointer (also in the side bar on the computer).

## [1.164.0] - 2026-12-06

### Added

- Tab bars: in every bar with tabs (overview, log and configuration, the tabs below them, the layout of the overview, the bars in windows and in the plan editor) the chosen tab can be grabbed with a finger and dragged across. The capsule follows the finger, the tab below it lights up, and on release it is chosen and the capsule springs into place. A tap still chooses; moving up or down first scrolls the page; the mouse does not drag.

### Changed

- Plan editor on the phone: the tools show their names (symbol above, name below).
- Plan editor: "Add floor" is now the last button of the floor bar, a round plus in the accent colour after a thin divider, instead of the dashed circle next to the bar.

## [1.163.0] - 2026-12-06

Not released; included in 1.164.0.

### Added

- Setup assistant, step "Sensors": the locks of the house can be chosen there too (pill "Locks", only when there are any). Each row says "Lock · display only", a note below explains it: a chosen lock goes into the alarm system's list of locks like under Configuration › Sensors, never into the assignment to the modes, and never triggers an alarm.

### Changed

- Monitoring: the button "Expand all" / "Collapse all" no longer looks like a filter pill. It is squared like "Presets" with its symbol in a tile, and the symbol follows the state (arrows apart to expand, towards each other to collapse).
- Window "View", chapter "Names": "Use display names" and "Device name before the sensor name" now start with a symbol like every settings row (a label and a chip, in the accent colour while the switch is on).

### Fixed

- Floor plan, swiping between floors: at the first or last floor a quick swipe beyond the end could throw the plan out of view (especially when the phone cancelled the touch). The spring now never goes further out than the rubber band, and only a little past the middle.

## [1.162.1] - 2026-12-06

Not released; included in 1.163.0.

### Fixed

- Backups window: the buttons "Export" and "Import" showed angle brackets that elsewhere in the panel mean "open a menu" or "move". They now show file arrows, the same everywhere in the panel: what goes out points away from the line ("Export", "Download" in each row of the backups, "Export as CSV" in the log), what comes in points onto the line ("Import", choosing a file for your own sound or a floor plan image).
- Confirmations: the focus ring of a red button (delete, remove) is red as well, no longer in the accent colour.
- Setup assistant, "Later": the three buttons only show their text; the small extra lines did not fit into the narrow window (the explanation is in the text above).

## [1.162.0] - 2026-12-06

### Changed

- Floor plan, swiping between floors: the plan now follows the finger after a few pixels, starting softly; the neighbouring floor slides in from the side and the capsule of the floor bar moves along; the target floor lights up once the swipe is far enough. On release everything springs over to the new floor or back, carrying the speed of the finger. Besides a strong swipe (30 % of the width within 0.8 s), a quick, shorter flick (from 18 %) now also changes the floor. At the first and last floor the plan only gives a little and springs back. As before: never when scrolling, with the mouse, two fingers, an open lock or in the editor.

## [1.161.0] - 2026-12-06

### Added

- Floor plan: while the lock is closed, a strong horizontal swipe with one finger changes the floor (to the left the next one, to the right the previous one, no wrap-around); the new floor glides in. Short, slow, slanted and vertical movements never change it, so scrolling does not switch the floor by accident; not with the mouse, two fingers, an open lock or in the editor.

## [1.160.1] - 2026-12-06

Not released; included in 1.161.0.

### Changed

- The windows with lists (routines, your own sounds, codes, HealthCheck services, recipient groups, backups) and their forms are as wide as before 1.160.0 on a computer again (880 px, like every window); only small windows such as confirmations stay small. Routines: "Applies in" no longer has a column of its own, it stands in small type below "then" (there is not enough room for five columns and four buttons).
- HealthCheck services: the time of the last successful signal never breaks in the middle ("02:21:05 PM").
- Routines: the bin asks first, in the same small window as every confirmation ("Delete routine?"); before, a routine was gone from the list at once (it was only gone for good after saving).
- Sensors: "Remove from list" (in the sensor sheet and the bin of the table) asks first ("Remove sensor?", red button "Remove", never "Delete": the sensor stays in Home Assistant). The button in the sheet stands on the left and is only as wide as its text, no longer across the whole width.

## [1.160.0] - 2026-12-06

### Changed

- Every window with a list is a sortable table now, with the search at the top and the round buttons as before (mockup `listen-tabelle-v1`). Routines: columns active (switch), name, when, then and applies in; warnings stand below the name. Your own sounds: columns sound, length, size and used. Backups: the size has a column of its own. On a computer all these windows have the same width (1040 px), so the table and all buttons fit; the forms for codes, recipient groups and HealthCheck services are as wide as their list. On a phone the main columns stand in one row and the buttons in a row below, as before for the backups; the column headers sort there too.
- HealthCheck services: the list shows the last successful signal with its time instead of the URL (the URL is in the form and can still be searched). On a phone the columns service and status sort in the header; the choice "Sort by" is gone.
- Recipient groups: on a phone the column members shows only their number instead of the pills, which made the rows very tall.

## [1.159.1] - 2026-12-06

Not released; included in 1.160.0.

### Fixed

- Incident chart: labels no longer overlap. The labels "Limit" and "OK" sit above and below their line when the two lines are close (before, "OK" was moved to the left and ran into "Limit"). Each time on the time axis stands at its line: start, end and limit change sit to the left and right of each other when they are close, the end at the right edge ends at its line (before, it was pushed away from it). A value of the axis that is wider than its margin ("2,000 ppm" on a phone) widens the margin instead of running into the chart; the label "Incident … to …" never covers a value. The labels are measured after drawing and are laid out again when the width changes (turning the phone, resizing the window). If three times do not fit next to each other, the limit change drops out of the axis (the legend still names it). A label that is wider than the chart (narrow phone) wraps to two lines instead of running over the values of the axis.

## [1.159.0] - 2026-12-06

### Changed

- Monitoring: in a rule whose sensors are linked with "or", a sensor that does not respond only holds the end back if it triggered the rule itself. Before, any unreachable sensor of the rule kept it open, so a permanently dead sensor kept a CO2 rule with several rooms running for ever although every other room was fine. If the sensor that triggered drops out, the rule still never reports "back to normal"; rules with "and" stay as before.

## [1.158.0] - 2026-12-06

### Changed

- Floor plan: a sensor that is excepted from the maintenance notification "Sensor unavailable" keeps its red dashed mark with "!", but muted in a pale red, so it carries less weight than a sensor that is reported. The same for the orange battery mark of a sensor excepted from "Battery low".

## [1.157.0] - 2026-12-06

Includes the changes from 1.156.2.

### Changed

- Every question in the panel is now the same small window in the middle of the screen, also on a phone; the background stays visible (mockup `loeschen-bestaetigung-v1`, variant B). At the top is an icon in a circle (red for deleting, orange otherwise), then the title and the text with the name in bold, "Cancel" on the left. Cancel, Escape or a tap next to the window close it. Before, a question opened as a sheet from the bottom, a full-screen window or a narrow window, depending on the place.
- Deleting asks the same way everywhere and the button always says "Delete" in red: actions, groups, rules and steps of the monitoring, incidents, alarms, backups (before with a green button), codes, recipient groups, HealthCheck services, own sounds and floors. Titles say "… delete?" instead of "… remove?". The backup question names the backup.
- "Discard changes?" and the questions of the setup wizard use the same window.
- Log, buttons under an incident on a phone: "Delete" now stands on the left under "Read"/"Unread" (with only two buttons, as for an alarm, next to it).
- Recipient groups: a group of Home Assistant shows the bin greyed out (it cannot be deleted here, the tooltip says so); before, its place was empty.

## [1.156.2] - 2026-12-06

Not released; included in 1.157.0.

### Changed

- Log, buttons under an incident and an alarm on a phone: two columns of equal width, "Delete" on the right and only as wide as one column. The button for read/unread says just "Unread" or "Read" there (the full text stays for screen readers and as a tooltip); on a computer nothing changes.

## [1.156.1] - 2026-12-05

### Fixed

- Log › Monitoring: if a changed limit ends the running incident (the value is no longer beyond the new limit), the incident now also carries the change: the chart shows the new limit with the grey mark at the time of the change. Before, it ended with the old limit and without the mark.
- Floor plan: the round button with the floppy disk next to the floors is now as big as the lock and the pencil (44 px).
- Footer of the actions, the monitoring and the floor plan editor: "Undo" and "Redo" no longer jump sideways when "No changes" turns into "1 change"; the text next to them always takes the room of its longest form.

## [1.156.0] - 2026-12-05

Includes the changes from 1.155.0.

### Added

- Log › Monitoring: if you change the limit, the kind of limit or the return margin of a running rule, the running incident takes over the new values with their time. The chart draws the limit, "OK" and the buffer zone section by section (the old value until the change, the new one after it), a grey mark on the time axis shows the time of the change, the labels name the value in force, and the detail "Limit" carries "(changed HH:MM)". Before, the incident kept the values from when it started. Older incidents look as before.

### Fixed

- Chart of an incident on a phone: a long time on the time axis (for example "09:10 PM") stuck out on the right.

## [1.155.0] - 2026-12-05

Not released; included in 1.156.0.

### Added

- Actions and monitoring: button "Redo" next to "Undo" in the footer, as in the floor plan editor. It takes back an undo, until your next own change.
- Monitoring: deleting a rule or a step asks first, as for the actions. It is only gone once you save.
- Setup wizard, "More features": "Floor plan" first. The arrow closes the wizard, shows the overview as a plan and opens the editor.

### Changed

- Floor plan: lock and pencil have the same size and spacing as the other round buttons (44 pixels, 14 pixels apart on a phone).

### Fixed

- Chart of an incident on a phone: the values of the axis on the left were cut off. They now stand in a margin of their own; the time of the end no longer sticks out of the chart, and a value right on the time axis no longer carries a label that lay below the time of the start.
- Buttons below an incident on a phone: the text wrapped onto three lines. The buttons now share the width and the text stays on one line.

## [1.154.0] - 2026-12-05

Includes the changes from 1.151.0, 1.152.0 and 1.153.0.

### Added

- Monitoring: button "Undo" in the footer next to the number of changes, as for the actions.

### Changed

- Floor plan editor: "Undo" and "Redo" are in the footer next to the number of changes instead of the toolbar. On a phone "Cancel" and "Save" stand in a row of their own, equally wide.

### Fixed

- Configuration › Notifications was a few pixels too wide on a phone since 1.153.0 (a rule of the new footer applied to every footer).

## [1.153.0] - 2026-12-05

Not released; included in 1.154.0.

### Added

- Actions: deleting an action or group asks first ("Remove action?"). As before it is only gone once you save.
- Actions: button "Undo" in the footer next to the number of changes. Every press takes back the last applied change, in groups and on the fixed notifications too, step by step back to the saved state. After "Save" or "Cancel" there is nothing left to undo.

### Changed

- Footer of the actions on a phone: the number of changes is never covered any more, "Cancel" and "Save" stand in a row of their own, equally wide.

## [1.152.0] - 2026-12-05

Not released; included in 1.154.0.

### Added

- Configuration › Alarm system › "General": switch "Show the floor plan on the dashboard to all users" below the accent colour. Switched on and saved, people without administrator rights also see the plan of this alarm system in the card "Alarmageddon: Plan", for viewing only. Off by default.

## [1.151.0] - 2026-12-05

Not released; included in 1.154.0.

### Added

- Dashboard card "Alarmageddon: Plan": shows the floor plan of an alarm system for viewing, with the bar of floors, the lock (unlocked you zoom and pan, the view can be remembered per device) and the small window per sensor. Nothing can be changed in it, no button leads into the side panel. The card has a minimum size so the plan stays readable. Administrators always see the plan; for other people it has to be shared per alarm system (off by default).
- Backups: the list shows the size of every backup below its date, including the sounds and floor plan images it contains.

### Changed

- Small window of a sensor on the floor plan: "Last change" and "Updated" show only the time for today, otherwise date and time (with the year for an earlier year). Before, older times showed only the date.

## [1.150.0] - 2026-12-05

Includes the changes from 1.149.0.

### Added

- Backups with history: backups of your own, automatic and downloaded ones now contain the statistics of the sensors and the reception history (about 30 days, as long as Alarmageddon keeps them) and the log of the HealthCheck services (up to one year). Backups of your own and automatic ones contain the same. A restore only adds what is missing: the time since the backup stays as it is, nothing is replaced or deleted. The switch is now called "Add the log, the alarms and the history too". A backup older than 30 days brings no sensor statistics back; on a new alarm system the time between the backup and today is missing.
- Floor plan, window "Edit floor": ten more icons (roof, car, sleeping, kitchen, office, tree, garden, sport, hobby, workshop), 24 to choose from now.

### Changed

- Every backup lives in a file of its own instead of all in one; plan images and custom sounds are stored once, even if several backups contain them. Creating, listing and deleting stay fast, with the history too. The previous storage is converted once at the first start and only removed after every backup has been read back from its new place. A downloaded backup remains a single file, and older files can still be imported.

## [1.149.0] - 2026-12-05

Not released; included in 1.150.0.

### Added

- Locks as display-only devices: "Add sensors" (Configuration › Sensors) has a new pill "Locks". A lock added to an alarm system appears in the overview (list and cards), in the sensor table, and can be placed on the plan like any sensor. It shows "locked", "unlocked", "open" or "jammed"; unlocked is shown in the accent colour like an open door, jammed and unreachable as a fault. A lock never triggers an alarm, is never part of a zone, never blocks arming, and Alarmageddon never operates it.
- The lock uses the lock drawn for "Lock the view" of the plan, with the shackle closed or open. On the plan the shackle moves briefly when the state really changes.
- Sensor view of a lock: state with "since", history over time with the list of events, battery and reception where available, and a display name like every sensor.
- Monitoring, rule editor: a new button "Lock" offers only the locks added to this alarm system (several can be ticked at once). Locks are no longer offered under "Device state"; existing rules with a lock stay valid.
- Locks count for the maintenance notifications "Low battery" and "Sensor unreachable" and can be excluded there like any sensor. The list of locks is part of the backup.

## [1.148.0] - 2026-12-05

Includes the changes from 1.147.1.

### Added

- Chart of an incident (Log › Monitoring): a green dashed line "OK: 13 °C or lower" shows from which value the incident ends (the limit moved by the return margin of the rule), with the buffer zone between it and the limit lightly shaded. The start of the incident is a vertical orange line with its exact time on the time axis; an ended incident has a green line with the time of its end. Incidents recorded before this version do not know the return margin and show only the limit, as before.

### Changed

- Chart of an incident: the line is orange for as long as the incident runs (also in the buffer zone below the limit), no longer only while the value is beyond the limit; the red tint beyond the limit is gone. The legend says "during the incident", "Back to normal" and "Buffer zone".
- Plan: the legend says "Battery low" and "Unreachable" instead of "Maintenance: battery low" and "Fault: unreachable".

## [1.147.1] - 2026-12-05

Not released; included in 1.148.0.

### Changed

- Plan: the legend says "Battery low" and "Unreachable" instead of "Maintenance: battery low" and "Fault: unreachable".

## [1.147.0] - 2026-12-05

Includes the changes from 1.146.1.

### Added

- Notifications: the cards "Low battery" and "Sensor unreachable" now show the number of exceptions as a pill to the left of the play button: "No exceptions", "1 exception" or "3 exceptions" (highlighted in orange when there are any). So it is visible at a glance that exceptions exist and whether any are set. A tap on the pill opens the exceptions of that notification. The short summary of the card no longer repeats the number.

### Changed

- Window of a notification: the buttons "Edit exceptions" and "Send test notification" are now the same size, in both languages; on a phone "Send test notification" starts in line with the content of the cards above it.

## [1.146.1] - 2026-12-05

Not released; included in 1.147.0.

### Changed

- Window of a notification: the buttons "Edit exceptions" and "Send test notification" are now the same size, in both languages; on a phone "Send test notification" starts in line with the content of the cards above it.

## [1.146.0] - 2026-12-05

### Added

- Exceptions for the maintenance notifications "Low battery" and "Sensor unreachable": the window of each of the two notifications (Configuration › Notifications, pencil) has a new section "Exceptions" with the button "Edit exceptions". It opens a second window with all sensors of all alarm systems in one list, with search and the usual filter pills; ticked sensors are excluded, they stand at the top under "Excluded", and "Only excluded" shows just them. An excluded sensor does not get this notification and does not count as a problem for it (status tile of the overview, status entity, dashboard card); its state stays visible in the overview, and alarm and fault notifications are not affected. The two lists are independent, apply to all alarm systems and modes, are saved with "Save" on the page like every setting of a notification, and are part of the backup. For "Low battery" the list offers only sensors with a battery.
- Sensor view: a sensor that is excluded from one of the two notifications carries an orange pill "No notification: Low battery" or "No notification: Sensor unreachable" under its name. A tap on it opens the exceptions of that notification.
- Incident of monitoring (Log › Monitoring): the chart of an incident has the tabs "Incident", "1 h", "3 h", "24 h" and "7 days". "Incident" shows the values the incident recorded; the other periods show the history of the sensor from Home Assistant up to the end of the incident (for a running one up to now), so the incident can be compared with how the sensor usually behaves.

### Changed

- Chart of an incident: a time axis with clock times (and the day for longer periods), a value axis with units, the limit as a red dashed line with a label ("Limit: above 8 °C"), the area beyond the limit tinted, the incident itself as a shaded band with a flag ("Incident since 22:25"), the line orange while beyond the limit, and a legend. While another period loads, the previous chart stays dimmed with the loading dots.
- Plan, small sensor window: a tap on a rule of monitoring that is "triggered" now leads to its running incident in the log (Log › Monitoring, opened, in view and briefly highlighted) instead of to the settings of the rule. Rules in the state "OK" or "off" open the rule as before, and so does a triggered rule with "Keep as an incident" switched off. If there is no running incident, a message says so and offers "Open rule".
- Monitoring, rule editor: when adding a condition "Measured value" or "Device state", the selection window is now a list to tick. Several sensors can be chosen at once; "Add (N)" creates a condition of its own for each, in the order they were ticked (in a group they land in the group). A rule holds at most 10 conditions: once that is reached, no more can be ticked and a note says so. Changing the sensor of an existing condition works as before: one tap replaces it.

## [1.145.0] - 2026-12-05

Includes the changes from 1.144.0. Results of a review of the whole flow of the actions.

### Changed

- Action group with "duration" or "until disarmed": a step that runs in parallel and is still running when the next round begins now starts again right after its end, instead of being left out for that round. A sound that is as long as the round (or a little longer) therefore repeats without a gap; before, it played only every second round. Never two copies at once, at most one is queued, and nothing starts after the group has ended. A sound "until disarmed" still plays once; a group with a number of rounds is unchanged.
- An action group with a number or a duration that runs in parallel now goes on after a restart of Home Assistant or a reload in the middle of an alarm, with its remaining rounds or its remaining time. Before, it stopped; only "until disarmed" and groups the flow waits for went on.
- Action editor: a group in which nothing waits carries an orange note that it repeats its actions every second (and that a notification in it goes out every second), with the button "Add a wait". A group whose "duration" is shorter than one round carries a note that it runs through once in full. Nothing is locked.
- "Flow" of a cover, valve or lock: the note under "Until opened", "Until closed" and "Until locked" now says that the flow waits until the device has accepted the command, not until it has reached its end position.
- Note on a sound in an action group that runs longer than a round: it now says that the sound repeats back to back.

### Fixed

- A sound with a duration that runs in parallel and is the step the flow stood at (for example the last step) played its whole duration again after a restart of Home Assistant or after saving a setting in the middle of an alarm, so longer than set. It now plays only its rest, and nothing when its time is over.
- Log: when the app was opened again while the log was showing (or the connection dropped briefly), the whole log was replaced by "That did not work: Connection lost" for about five seconds. What is loaded now stays, the request is repeated right away, and the log reloads at once when the app becomes visible again. A real error of the server is still shown, but only the second time in a row and never in place of loaded entries.

## [1.144.0] - 2026-12-05

Not released; included in 1.145.0.

### Added

- Plan: while the small window of a sensor is open, that sensor stays enlarged and carries a ring in the accent colour, and the other sensors and names step back (a sensor in alarm is never dimmed). This makes it clear which sensor was hit when several are close together, on the computer and on a phone.
- Plan: in the small window of a sensor, every monitoring rule is now shown in the colour of the rule, with the same light gradient as its card under Configuration › Actions › Monitoring. A triggered rule keeps its orange border.

### Changed

- Setup wizard, step "Code": the two notes at the bottom are now one field with two lines.
- Wording: the panel now says that codes are stored "encrypted" instead of "as a hash" (wizard and Configuration › Alarm system › Codes per person). Nothing changes in how codes are stored.

### Fixed

- "Switch device" with "Undo after a time": when the device answered later than 10 seconds or the call reported an error, the device was never switched back after the set time (it stayed on until disarming, and only with "Undo when disarming"). The counter-service is now scheduled in that case as well, so a socket with a siren is switched off after the chosen time even if it answered late. The step still counts as failed and never holds up the next step. "Toggle" is the exception: after a failed call it is not known whether the device switched, so it is not toggled a second time. The fault existed since 1.37.0.

## [1.143.0] - 2026-12-05

Includes the changes from 1.142.1.

### Changed

- Action editor: every step now chooses under "Flow" what the flow waits for, in a tab bar with icons, instead of the switch "Wait until the action has finished": "In parallel" (default) or the end of the step ("Until switched on" for a device, "Until the sound ends" for a sound, "Until done" for a scene and a custom service, "Until the group is done" for a group). The pill on the card uses the same words. Where waiting is not possible (a sound until disarmed, a tone that follows a delay, a group "until disarmed") only "In parallel" can be chosen. Saved flows and their behaviour do not change.
- Every tab bar in the panel now carries an icon on each tab (bars whose tabs are plain numbers or periods of time stay as they are).
- Volume: the slider is now a wide track with a fill in the accent colour and a speaker icon that follows the level, as high as a switch, with a number field to its right for the exact value (0 to 100 %). It applies to sounds (also per media player), critical notifications and the rules of the monitoring. The value can now be set in steps of 1 %.

## [1.142.1] - 2026-12-05

Not released; included in 1.143.0.

### Changed

- Action editor: the tab bars "Flow" (In parallel, Until switched on, Until switched off) and "How long to repeat?" of an action group (Number, Duration, Until disarmed) now carry an icon on every tab; on a phone the icon stands above the text.
- "Flow" of "Switch device" with "Undo after a time": the first choice is now called "In parallel" instead of "Alongside".

## [1.142.0] - 2026-12-04

Fixes from a code review of 1.141.0, and waiting until a device is switched back.

### Added

- "Switch device" with "Undo after a time" can wait until the device is switched back ("Wait until switched back"); the time counts across reloads and restarts, disarming switches back at once.

### Changed

- "Switch device" with "Undo after a time": instead of the switch "Wait until the action has finished", a tab bar chooses what the flow waits for (Alongside, Until switched on, Until switched off), and the pill on the card says exactly what it waits for; in an action group, every action that runs alongside for longer than the shortest round carries an orange note on what will happen, with the button "Wait for the end".
- In an action group with a number of rounds, every step runs exactly as often as set: a round waits for the copy of a step running alongside from the round before (a sound "until disarmed" still plays once).

### Fixed

- A counter-service of "Undo after a time" that had already started is no longer cut off when its run ends (disarming, reload, an alarm taking over, or a delay resumed after a restart); the device is always switched back, never twice.
- After a restart, a run that starts while Alarmageddon is cleaning up (disarming, an alarm) is no longer replaced; an alarm takes over the pending counter-services with their time, any other run switches them back at once.
- After a restart or reload, the alarm actions no longer wait until the devices of a saved run (a test or an earlier alarm) are restored. An alarm or arming that begins while the actions start is never replaced or started twice, restoring a saved run never switches off the siren of such an alarm, and only the saved run of the running alarm resumes at its step (the run of an earlier alarm starts the actions anew).
- A restored entry or exit delay now ends on time after a restart or reload, even when starting the alarm actions has to wait for unresponsive devices, and a sensor opened during a reload no longer replaces the sensor that started an entry delay that had already run out.
- Plan editor: a manually placed name of an area or zone now moves along when a floor gets a plan image with a different aspect ratio (as sensors and shapes already did); before, it stood beside its shape, and with a shorter image saving failed with a misleading message.
- When the panel cannot combine a plan update with the plan it already has, it now waits for the full reload (once) instead of continuing with the old plan, so the next save no longer fails with a conflict.
- Backups: a backup created while the list was being read (for example the automatic backup at startup) no longer goes missing from the list.
- Delivery check: time spent waiting for a free sending slot (many phones, a hanging notification service) no longer counts against a device's deadline, and the response time counts from sending.
- Recipient groups: the log no longer says a notification service belongs to another integration when it is merely gone or could not be read.

## [1.141.0] - 2026-12-04

Code review: fixes in the state machine, the push buttons and the delivery check.

### Changed

- Arming the mode the system is already armed in, or is arming, is ignored: the exit delay no longer starts over and actions and notifications do not run again.
- A sensor opened during the exit delay and still open when the system arms is now logged and notified (like an unreachable sensor while armed); it does not trigger an alarm and stays watched.
- Push buttons no longer accept a notification service whose name is used by devices of different users; the action is ignored with a warning in the log (two devices of the same user still work).
- The delivery check now checks all phones of a group at the same time; only the sending is limited to five at once.
- During an alarm only the running alarm is written every two seconds (in its own store); all other recorded alarms are written once when it ends, so Home Assistant no longer stalls while writing large recordings.
- Creating and listing backups no longer stalls Home Assistant: copying and checksums run in the background, and the list comes from a small index.
- The sensor history from Home Assistant is evaluated in the background instead of the event loop.
- The reception history trims old values without rebuilding every list each minute and is written in the background.
- The floor plan snapshot for an alarm recording is prepared when the plan is saved, so nothing extra is computed when the alarm triggers.
- The log tab now only fetches the parts of the log (events, alarms, monitoring incidents) that changed for each alarm system, instead of the whole log of every system every 5 seconds.
- The overview no longer sends the floor plans of all alarm systems with every refresh; floors are only sent when a plan has changed.
- Battery and signal sensors are now looked up only for the devices of the alarm systems' sensors instead of scanning the whole entity registry on every refresh.
- The status entity computes its values once per update instead of three times.
- The zone sensors no longer store their full sensor list in the recorder with every change; the open sensors are still recorded.
- Limits and steps from the field descriptions of other services are only used as numbers in the action editor.
- Floor plan editor: the position of an area's or zone's name now offers Top, Centre, Bottom and the new "Manual" (drag the name anywhere or move it with the arrow pad); "Left" and "Right" are gone, and names placed left or right are converted once to "Manual" at the same spot (also in backups and when replaying older alarms).

### Fixed

- A command whose code check was still running while the alarm system reloaded no longer changes the old instance; it fails with "The alarm system is reloading, please try again." and the saved state stays correct, also after a restart.
- An entry or exit delay restored after a restart only continues once the log, recordings and notifications are listening, so an alarm at the end of a short remaining delay always has its log entry, recording and notification.
- A sensor set to "Always active" in the zone of the mode being armed (for example a smoke detector) now also triggers during the exit delay, with the actions of "Always active" (if "Always active" has no alarm actions of its own, those of the mode run, so an alarm never stays silent).
- Acknowledging an alarm that started during the exit delay now reports sensors that went offline or were left open during the delay, as the end of the exit delay does.
- Push buttons now also work when the recipient is an Alarmageddon recipient group; only members of the group may press them.
- The delivery check only listens to the entities of the device being checked instead of every state change in the house.
- Removing a recipient group never removes a notification service of the same name that another integration registered in the meantime.
- A running monitoring incident was not saved while its sensor kept reporting new values; it is now on disk within two seconds.
- A step running alongside in an action group no longer starts again while its copy from the previous round is still running; a tone "until disarmed" in a group "until disarmed" now plays once instead of multiplying every second.
- Repeating and pausing of "Report health check" now also end with the alarm after a re-alarm.
- "Undo after a time" in the actions beside the alarm (armed, disarmed, silent alarm, after acknowledging, delays) now keeps its remaining time across a reload or restart instead of being lost or switching back at once.
- The watchdog limit for tones now accounts for every speaker, so several slow speakers no longer cause a false "step hangs" finding.
- A device call that does not answer no longer holds up starting or stopping Home Assistant; it still ends when disarming.
- Plan: a refresh of the overview that was already on its way when a plan was saved no longer puts the older plan back over the new one (an open editor jumped back to the old state).
- Plan editor: opening it again right after saving no longer leaves a window that does not react (the delayed close of the previous window switched the new editor off).

## [1.140.1] - 2026-12-04

Not released; included in 1.141.0.

### Changed

- Plan: the mark for a low battery is now an orange capsule with a lying battery whose level is almost empty, at the sensor and in the legend. The round dot with the outline battery could hardly be read at its size. The capsule also differs in shape from the round red "!" of a fault.

## [1.140.0] - 2026-12-04

### Added

- **Plan: limits in the small sensor window** (wish of a user): when a sensor is part of a monitoring rule, the small window on the plan shows the limit for this sensor (for example "above 14 °C", or the condition such as "is wet" for a yes/no sensor) with the rule name and its state: "triggered" (orange), "OK" or "off". With several rules on the same sensor, triggered ones come first, then running, then switched-off ones; at most three are shown, "+N more" opens the sensor view on the tab "Rules". A tap on a rule opens it under Configuration › Actions › Monitoring.

## [1.139.1] - 2026-12-04

### Changed

- **Plan: more space between the lock and the pencil on the phone** (wish of a user): the two round buttons at the top right of the plan now stand 12 px apart instead of 6 px (lock open) and 8 px (lock closed), so a tap no longer hits the wrong one easily.

## [1.139.0] - 2026-12-04

### Changed

- **Plan: saving the view is a floppy disk** (wish of a user): with the lock open, a round button with a floppy disk saves the section on this device; it stands directly right of the floors, far from the lock, so a tap no longer hits the wrong button. It replaces "Keep this view" and is the same on the computer, the tablet and the phone. The info button next to it is gone.

## [1.138.0] - 2026-12-04

Includes the changes from 1.135.1, 1.136.0 and 1.137.0.

### Changed

- **Notifications name the display name** (wish of a user): when you gave a sensor a display name, push notifications (alarm, entry delay, silent alarm, unreachable, maintenance such as a low battery, the placeholder {sensor} of the monitoring rules and the lines of the self-test) now use it, because it is the name you chose and know. Without a display name, or with "Use display names" switched off, they keep the name from Home Assistant. Error texts of the alarm system and its entities keep the name from Home Assistant.
- **Plan: a sensor grows slightly under the mouse** (wish of a user): on the computer a sensor on the plan becomes a little bigger when the pointer is over it; a click opens the small window as before. Not on touch screens, not in the editor and not in the playback of an alarm.

## [1.137.0] - 2026-12-04

Not released; included in 1.138.0.

### Changed

- **One floor plan per alarm system** (wish of a user): until now there was one plan for all alarm systems. Now every alarm system has its own plan with its own floors, plan images, areas, zones and sensors. The overview shows the plan of the alarm system chosen in the header, the editor offers only the sensors of this alarm system and saves only its plan. Plan images that several alarm systems use are stored once.
- **Update without loss**: the existing plan is copied into every alarm system once, with all floors, images, areas, zones and their names, but only with the sensors of that alarm system. A plan that is open in the editor on another device at the time of the update cannot overwrite it.
- **Backup**: the plan now belongs to its alarm system in the backup and comes back with it, also to another target system and without "Also restore shared settings". A backup from 1.112.0 to 1.136.0 still carries one shared plan: as before it is restored only with that switch, and every restored alarm system gets it with its own sensors.
- **Resetting an alarm system also deletes its floor plan** (it belongs to the alarm system now); the window "Reset alarm system" lists it. "Reset shared data" no longer touches any plan. **Removing an alarm system** removes its plan as well; plan images still used by another alarm system stay.

### Fixed

- The invitation for a missing plan no longer says that an area lights up "orange" (motion takes the accent colour since 1.136.0).

## [1.136.0] - 2026-12-04

Not released; included in 1.138.0.

### Changed

- **Plan: motion in the accent colour** (wish of a user): motion and open sensors, their areas, zones and the counters at the floors now take the accent colour of the alarm system instead of a fixed blue. If the colour of the theme ("Home Assistant") is grey, red or orange, a fixed blue is used instead, so motion never looks like a fault or an alarm.
- **Accent colours without orange, red and graphite**: orange and red now belong to maintenance, faults and alarms alone, graphite looked like "calm". An alarm system or a backup with one of these colours takes the colour of the theme. "Pink" is now "Magenta" and further away from the red of an alarm.
- **Plan: the small sensor window shows only the display name** (wish of a user); the name from Home Assistant is in the sensor view ("Open").
- **Plan on the phone without the info button** (wish of a user): "Keep", the lock and the pencil fit next to two floors.

## [1.135.1] - 2026-12-04

Not released; included in 1.138.0.

### Changed

- **Plan: the lock is also animated with "Reduce motion" switched on** (wish of a user), like the magic wand of the setup wizard. Until now the body of the lock stood still then.

## [1.135.0] - 2026-12-04

Includes the changes from 1.134.0.

### Changed

- **Plan: colours follow the rest of the integration** (wish of a user). Orange stands for maintenance everywhere, so it no longer marks motion on the plan. **Motion and open** are now **blue** (areas, zones, sensors, the counters at the floors and the card "Active now"; the smallest area or zone full, larger ones around it faint, as before). **Maintenance** stays orange: a low battery is a small orange battery mark at the sensor, a measurement with a triggered rule of the monitoring has an orange frame. An **unreachable** sensor is a fault: red and dashed with a red "!" (instead of grey). The alarm stays red. The legend names all five. The playback of an alarm on the plan uses the same colours.
- **Plan: "Keep this view" next to the lock** (wish of a user): when the view is unlocked, the info button and "Keep this view" stand left of the lock in the header, on one line, instead of a row of their own. On the phone the button is called "Keep"; the four buttons stand on one line, and only when the floors do not fit next to them, the floors move to a line of their own above (they are never squeezed).
- **Plan: the lock is animated**: when it opens, the shackle lifts and flips aside while the body nods briefly; when it closes, the shackle snaps back in with a light spring.

## [1.134.0] - 2026-12-04

Not released; included in 1.135.0.

### Added

- **Sensor view: pencil next to the title** (wish of a user): the display name of a sensor can now be changed right in the sensor view, on every page. The pencil stands directly behind the name, opens the same small window as the sensor sheet and saves at once; the title shows the new name without reopening.

## [1.133.0] - 2026-12-04

### Added

- **Plan editor: type the zoom as a number** (wish of a user): the percentage between − and + is now a field. Tap it, type any whole number (50 to 1000) and press Enter; anything that is not a number leaves the zoom as it is.

### Changed

- **Plan editor: finer steps for + and −**: they now go to the next step of ten (56 % → 60 % → 70 %) instead of 25 % per press.
- **Plan: smaller sensors on medium-sized screens** (report of a user: on an 11-inch tablet they looked too large): up to a width of 1366 px sensors, measurements and their names are 20 % smaller, in the view, the editor and the playback of an alarm. Phones and large screens stay as they were.
- **Log on the computer: the three tabs line up with the main tabs** (report of a user): "Alarms", "Monitoring" and "All events" are now exactly as wide as "Overview", "Log" and "Configuration" above them, tab below tab. On the phone this was already the case.
- **Default view: the explanation stands above the selection** (wish of a user), directly below the chapter title.

## [1.132.1] - 2026-12-03

### Changed

- **Default view: the window scrolls to what appears** (wish of a user): choosing "Overview" in the window "View" shows the layouts below it, and the info button its explanation. Both appear at the very bottom and were hidden below the edge; the window now scrolls so that they are fully visible.

- **Default view: the explanation is a fold-out row below the selection** (wish of a user), the same row with the info symbol as "What is in the backup?", instead of a round button next to the selection.

### Fixed

- **Log on the phone: the three tabs are equally wide** (report of a user): "Alarms", "Monitoring" and "All events" had different widths and did not line up with the main tabs above them. They now share the width equally, exactly below "Overview", "Log" and "Configuration".

## [1.132.0] - 2026-12-03

Includes the changes from 1.129.0, 1.130.0 and 1.131.0.

### Added

- **Afterglow of motion: 5 and 10 seconds** (wish of a user): "Keep areas and zones lit after motion" in the window "View" now offers off, 5 seconds, 10 seconds, 30 seconds, 1 minute and 5 minutes. Short times make it easier to follow a movement through the house.

### Changed

- **Sorting columns and card details by dragging** (wish of a user): in the window "View" the two arrows per row are replaced by a handle on the right. Grab it and drag the row up or down; a line in the accent colour shows where it will be inserted, the list itself stays still until you let go, and the window scrolls along at its edges. Releasing outside the list or an interrupted touch changes nothing. With the keyboard: arrow up and down on the handle.

## [1.131.0] - 2026-12-03

Not released; included in 1.132.0.

### Added

- **Default view** (wish of a user): a new chapter at the bottom of the window "View". Choose where the panel returns to when it was not open for more than 10 minutes: "Remember last page" (default; always stays exactly where you were, also in the configuration), "Overview" with its layout ("Last used", list, cards or plan), or "Log". A round info button explains it. The choice applies per device like the rest of the view. Unsaved changes, an open window and the setup wizard are never interrupted.

### Changed

- **Returning to the overview after half an hour is gone**: until now the panel always went back to the overview after 30 minutes. With the default "Remember last page" it now stays where it was; choose "Overview" as the default view to get the earlier behaviour (after 10 minutes).
- The note below the switches for the names in "View" now says what applies to notifications: the device name does, display names never do.

## [1.130.0] - 2026-12-03

Not released; included in 1.132.0.

### Added

- **Incidents of monitoring in the log** (wish of a user). Every time a rule of monitoring is triggered, the alarm system keeps it as an incident in a new tab "Monitoring" of the log, between "Alarms" and "All events": start, end, duration, sensor, limit, the value when triggered, the highest and lowest value, the value at the end, and a small chart of the values during the incident with the limit as a line. An incident is never an alarm: it does not appear under the alarms and triggers nothing.
- **Read and unread, with an orange circle in the header**: a new incident is unread and shows an orange circle with an eye next to the name of the alarm system (never the red one of an alarm). Tapping it opens the incident in the log; opening it there counts as read, and it can be marked as unread again. Ended incidents can be deleted after a confirmation.
- **Per rule: "Keep as an incident"** (on by default). Switched off, a rule only writes the ordinary log entry, for rules that trigger often and do not need attention.
- Incidents are kept for one year (at most 200 per alarm system), are part of the backup together with the log, and are removed with "Delete log and recordings".

## [1.129.0] - 2026-12-03

Not released; included in 1.132.0.

### Changed

- **Plan: sensors and measurements grow when zooming in** (report of a user: at a high zoom they stayed the same size and seemed tiny next to the plan and were hard to hit). They now grow along in a damped way, less than the plan itself (about 1.4 times at 200 %, about 1.9 times at 400 %, at most 2.2 times), in the view and in the editor. When zooming out they stay as they are.

## [1.128.0] - 2026-12-03

### Added

- **Measurements on the plan** (wish of a user). The measurements of the alarm systems (temperature, humidity, CO2 and the like, added under Sensors with monitoring switched on) can be placed on a floor like every sensor: dragged, named with a display name, and assigned to areas and zones. On the plan a measurement shows its **current value in a frame** instead of a symbol. A tap opens the small window with the value, when it was updated, battery and reception where available, and "Open" to the sensor view. The frame turns orange while a rule of monitoring is triggered for the measurement, and grey and dashed when it is unavailable; a measurement never turns red. In the playback of an alarm a measurement appears as a symbol without the value of that time.

### Changed

- **Tidier head of the sensor view and of the sheet of a sensor** (wish of a user): the display name is the bold title, the name of the sensor stands small below it, and type, area and integration are small tags. Without a display name the name of the sensor is the title. With "Use display names" switched off, the sensor is the title and the display name stands in quotation marks below it.

## [1.127.0] - 2026-12-03

Not released; included in 1.128.0.

### Changed

- **A display name may be up to 80 characters long** instead of 40 (wish of a user: 40 were sometimes tight), in the sensor settings and in the plan editor. Names of floors, areas and zones stay at 40.

## [1.126.0] - 2026-12-03

### Added

- **One display name per sensor, for the whole panel and the plan** (wish of a user). Configuration › Sensors: the sheet of a sensor has the new row "Display name" with a pencil; the window is prefilled with the current name, so that it only needs adjusting. A sensor with a display name is shown under it in lists, cards, the log, the playback of an alarm and the sensor view. It is the same name as the display name on the plan: set on either side, it applies on both. Names that were set on the plan before this version are taken over. Notifications keep the name of the sensor. The display names are part of the backup and of "Reset shared data".
- **View: switch "Use display names"** (on by default), above "Device name before the sensor name", which applies to sensors without a display name. The plan always shows the display name.

### Changed

- **The sensor view and the sheet of a sensor name the sensor and, in quotation marks, its display name**, so that the reference to the sensor is never lost.
- **A sensor with a display name brings it along when it is placed on the plan.**

## [1.125.0] - 2026-12-03

Not released; included in 1.126.0.

### Changed

- **Plan editor: the card of a selected sensor shows its display name** below the name of the sensor (wish of a user), so that both names are visible at a glance.

## [1.124.0] - 2026-12-03

### Changed

- **Plan editor on the phone: the tabs "Sensors", "Areas & zones" and "Plan image"** (wish of a user). They sit directly below the plan, as on the computer; only one part is shown at a time instead of one long list. Selecting an area, a zone or a sensor brings its tab to the front, switching the tab clears the selection.

## [1.123.0] - 2026-12-03

### Changed

- **Play an alarm on the plan: a sensor without a place of its own lights its area or zone** (wish of a user). If a sensor of the alarm is not placed on the plan but belongs to a shape (it is in its list, or the shape is linked to the area of Home Assistant the sensor is in), that shape lights up and the sensor stands as a dashed symbol in its middle, with its state and its number in the order. Only sensors that belong to no shape remain "not on the plan".
- **Plan editor: every tab of the side panel shows only its own content** (wish of a user). Selecting an area or zone brings "Areas & zones" to the front, selecting a sensor brings "Sensors" to the front; switching to another tab clears the selection. "Plan image" shows only the plan image.
- **Plan: the small sensor window shows the display name of the plan** (wish of a user), with the name of the sensor in small print below it.

## [1.122.0] - 2026-12-03

### Changed

- **Automatic backups carry the log and the alarms too** (wish of a user): both kinds of backup now contain the same. If only the log has changed since the last automatic backup and the settings have not, no further backup is created; the newest automatic one gets the log of now and the time of now, so the kept backups still show different states of the settings. Backups get larger by the log (at most one year, 5000 events and 200 alarms per alarm system).
- **The main navigation "Overview / Log / Configuration" is taller, with the icon above the text** (wish of a user), so that it stands out as the main switch from the tab bars below it. On the phone the icon was already above the text; there the bar is taller with a larger icon.
- **Plan: the window of a placed sensor shows its name already filled in** as the display name (wish of a user), so that you can simply adapt it. Left unchanged, no display name is stored and the plan keeps following the name of the sensor.
- **Plan editor: the tabs "Sensors", "Areas & zones" and "Plan image" are always pinned at the top of the side panel** (wish of a user). With a selected shape or sensor they used to slide below its cards and jump around; now they are the first element and stay in place while the panel scrolls.
- **Play an alarm on the plan: the notes are one collapsed line** (wish of a user). "3 notes on this playback" opens a list; they no longer take the room of the plan, on a large screen and on the phone. A failed request colours the line orange.

## [1.121.0] - 2026-12-03

### Added

- **Play an alarm on the plan** (wish of a user). Every recorded alarm in the log has the button "Play on the plan". It opens a large window (full screen on the phone) with the floor plan and the states of that time: a timeline with a mark per event, play and stop, previous and next event, the speed (0.5× to 4×) and the sequence next to it; a tap on an entry of the sequence jumps there. What is active right now is strong orange, what was active before is faint and dashed, the trigger is red. Every sensor gets a number when it first responds from the trigger on, and a dotted line connects the numbers on the same floor: the path through the house. With several floors, a floor with activity carries a mark, and "Follow along" switches to the floor where something is happening while it plays. It is not a video: the recording already holds every change of every sensor of the alarm system; the window only draws from it and changes nothing.
- **Every alarm keeps the plan of its time.** From this version on an alarm stores the plan as it was (shapes, positions and names of the sensors), so a later change to the plan does not falsify an old alarm. Plan images are not copied: if an image of that time no longer exists, the areas, zones and sensors are shown without it, with a note. Alarms recorded before this version play on today's plan, with a note.
- **Lead-in before the trigger.** The window also shows what the sensors of the alarm system did in the minute before the alarm (from the history of Home Assistant, read in the background shortly after the trigger): hatched on the timeline, without numbers. Without the recorder, or when the history has nothing, the alarm simply has no lead-in.
- **The log and the alarms are part of the backup** (wish of a user). A backup you create or download now carries, per alarm system, the events and the finished alarms with their recordings: what the alarm system keeps anyway, so at most one year (at most 5000 events and 200 alarms). When restoring, the switch "Add the log and the alarms too" (on by default) adds only what is missing in the chosen alarm systems; nothing there is replaced or deleted, and an alarm that comes back does not light the red circle. Automatic backups stay without the log: they show states of the settings, lie on the same disk as the log itself and would otherwise be "changed" every time. Codes are never included.
- **Plan: symbols on the tabs of the editor** (wish of a user): zone and area, the position of the name (a bar at its place in the frame), the font size (an "A" that grows) and "Show the name on the plan" each carry a symbol per tab.

### Changed

- **Plan: with the lock open, a tap on a sensor opens the small sensor window** (wish of a user): whoever zooms in can then tap the sensor; dragging still moves the view.
- **Plan: the number fields of the plan image are aligned** on the left and the right, with and without a unit (wish of a user).
- "What is in the backup?" lists the log and the alarms.

## [1.120.0] - 2026-12-03

### Added

- **Plan: a display name and "show the name" per sensor** (wish of a user). Every placed sensor has a pencil in the list of the editor: a display name for the plan only (for example a shorter one) and whether its name is shown: as in "View", always or never. This overrides the option "Names at the sensors" for this sensor.

### Changed

- **New icons for windows and smoke detectors**, easier to recognise at the small size on the plan (wish of a user); they apply everywhere the sensor appears.
- **Plan: the floor window is more compact**: the font size bar and the image area no longer span the whole width. A line says when all areas and zones follow the size of the floor; the switch to apply it appears as soon as one has a size of its own.
- **Plan: the list of sensors no longer shows a grip icon**; placed sensors carry the check mark and the pencil.
- **Plan: a shape takes up the sensors it is moved, enlarged or redrawn over**, in the same undo step, and the side panel of the selected shape lists its sensors, so that you see what you save (wish of a user). Sensors that end up outside keep their assignment.
- **Plan: "Redraw" starts with the rectangle** instead of the polygon; the polygon stays selectable.
- **Plan: "Take the sensors of this area" stands out** when sensors of the area are not selected yet: the button in the accent colour, the note next to it larger and in the accent colour.
- **Plan: the window of an area or zone names the shape in its title** ("Edit area: Living room"), also while you switch between zone and area or type a name (wish of a user).

### Fixed

- **The X of a confirmation had no effect** (report of a user). It now closes the confirmation like "Cancel".

## [1.119.0] - 2026-12-03

### Added

- **Plan: areas and zones instead of rooms** (wish of a user). A shape on the plan is either an **area**, linked to an area of Home Assistant (its name comes from there and follows every renaming; several shapes may carry the same area), or a **zone** with its own name, for example a sofa corner inside an area. You switch between the two in the window of the shape at any time. If an area is deleted in Home Assistant, the shape becomes a zone with its last name; shape and sensors stay. Existing rooms are zones after the update, nothing changes on the plan.
- **Plan: "Take the sensors of this area"** selects the sensors that belong to the chosen area in Home Assistant, in the window of the shape. It applies with "Apply" only and never changes the plan by itself.
- **Plan: a zone inside an area lights up brighter.** A sensor belongs to every shape it lies in; the smallest one lights up fully, every larger one around it only faintly.
- **Plan: the view of a floor for all devices.** The button in the editor, now called "Set view", sets the section for all devices and users. It belongs to the plan (one undo step, applies after "Save", part of the backup). The lock of the view still remembers on this device only; a view set later in the editor applies again everywhere.
- **Plan: an icon per floor**, chosen from 14 icons in the floor window and shown in the bar of the floors.

### Changed

- **Plan: the name on the plan is set in the side panel of the selected shape** (switch, position, font size) instead of the window, so that you see the plan while adjusting. Every choice changes the draft at once (one undo step each); it is saved with "Save" of the editor. Both tab bars are equally wide.
- **Plan: the switch "Apply to all areas and zones of this floor" appears whenever a shape has a differing font size of its own**, not only after changing the size of the floor. The chapter is called "Default font size of areas & zones", with more space below it.
- **Plan: the tabs of the side panel carry an icon each**, and the tab of the areas and zones no longer shows a count.
- **Plan: the pill "Placed here" is called "On this floor"**, the pill of the selected sensors "In the zone" or "In the area".
- **Overview: the grouping dropdown stands between the layout tabs and "View"**, so the tabs no longer jump when you switch to the plan (wish of a user).
- **Plan: the info button of the unlocked view stands right next to "Keep this view"** on the computer, in the accent colour.
- **Tests: the mutation probe and the panel suites run in parallel jobs** on GitHub (about 10 to 15 minutes instead of 45).

## [1.118.0] - 2026-12-02

Includes the changes from 1.117.1.

### Added

- **Plan: a sensor placed inside a room belongs to that room** (wish of a user). Placing or moving a sensor into a room in the plan editor assigns it to that room, no matter whether the room or the sensor was there first; it leaves any other room. Where rooms overlap, the smallest one counts. A sensor outside every room keeps its assignment. One undo step restores position and assignment.
- **Plan: apply the font size of a floor to all its rooms** (wish of a user). When you change the font size in the floor window and rooms of the floor have a size of their own, a switch "Apply to all rooms of this floor" appears. Switched on, "Apply" removes the own sizes; saved is only with "Save" of the editor.

### Changed

- **Plan: "Redraw" hides the old shape while you draw** (wish of a user). "Cancel" brings it back, "Done" replaces it. The sensors of the room now move with it: their position inside the frame of the old shape applies inside the frame of the new one, in the same undo step.
- **Plan: the hint of the unlocked view sits behind a round info button** next to "Keep this view" instead of taking a whole block (wish of a user).
- **Plan: the pill in the room window is called "In the room"** instead of "Chosen" (wish of a user).

## [1.117.1] - 2026-12-02

Not released; included in 1.118.0.

### Fixed

- **Rooms and sensors stood shifted after the update to 1.117.0** (report of a user). Since 1.117.0 the position of the plan image applies to the whole content of a floor. Plans from 1.115.0 and 1.116.0 with an aligned image were not converted, so their rooms and sensors moved away from the image. They are now converted once when Home Assistant starts and stand where they stood before the update; the same happens with backups from those versions when they are restored. Floors without an aligned image were never affected. A point that would end up outside the image is placed on its edge. If you already corrected rooms by hand in 1.117.0, check that floor once after the update.
- **"Keep this view" in the plan editor seemed to do nothing.** The view was saved, but the confirmation appeared behind the window. Messages now appear inside an open window, above its footer; this also applies to the other messages of the plan editor ("room redrawn", limit reached).
- **"Keep this view" in the plan editor: no frame within a frame.** On the phone the zoom buttons no longer have their own border around the button; on the computer the button is tinted without a border.

## [1.117.0] - 2026-12-02

### Added

- **Font size of the room names per floor.** In the floor window: small, normal, large or very large, for every room of the floor. A room can override it: its own setting "Default" follows the floor, any other value is its own. Part of the backup; existing plans stay unchanged.
- **Floor plan view: "Keep this view".** With the lock open a button "Keep this view" appears. Only this button saves the section on this device. If you just look around and close the lock again, the saved view comes back.
- **Plan editor: "Keep this view".** Next to the zoom buttons. The section you set in the editor with zoom and moving becomes the view of this floor on this device; the editor starts with the saved section.
- **Text fields in the plan windows have an X to clear them** (floor name, short name, room name).

### Changed

- **Aligning the plan image moves rooms and sensors along** (wish of a user: "exactly like the image"). Moving, zooming and rotating in the tab "Plan image" now applies to the whole content of the floor: image, rooms and sensors stay together. Sensor symbols and room names stay upright and keep their size. A sensor or a corner you drag still lands under the pointer, and the control pad moves in the direction you see. Note: if you aligned an image with 1.115.0 or 1.116.0 after placing rooms and sensors, they now move along with that alignment; check the floor once.
- **The floor plan view zooms and moves like the editor** (wish of a user: "the way it works in the edit mode is perfect"). With the lock open you can also zoom out to 50 % and move the plan freely; a part always stays in the frame. The panel now holds the finger during the gesture, so it no longer breaks off when the overview redraws.
- **Plan editor in the style of the other settings** (report of a user: "a different design language"). Sensors, rooms, plan image and control pad are chapters with the title and the bar in the accent colour; pencil, trash and lock are the round buttons with a border used everywhere.
- **Room window on the phone:** fills the width, search, filters and list have space between them, the five positions and the five font sizes stand in one row each, the four buttons at the bottom in two equal columns. The floor windows fill the width as well.

## [1.116.0] - 2026-12-02

### Added

- **Floor plan view: a lock for zoom and position.** A lock button next to "Edit". Unlocked, you zoom (buttons "+", "−", "Fit the whole plan", mouse wheel, two fingers) and drag the plan; locked again, the plan stays exactly like that. The section is remembered per floor on this device (browser or app), never on the server and not in the backup: a section that fits the monitor rarely fits the phone. It does not replace the basic position of the image set in the editor.
- **Floor plan view: a small window per sensor.** A click or tap on a sensor on the plan opens a small window on the plan: name, state, battery and reception (only where the device has them), last change, and a button "Open" for the sensor view. Never on hover; a click on an empty spot or the X closes it.
- **Font size of the room name.** In the room window, below the position: small, normal, large or very large, per room. The server accepts only these four values; "normal" is never stored, so existing plans stay unchanged; part of the backup.
- **Redraw a room.** A selected room and the room window have a button "Redraw": draw the new shape with the polygon or the rectangle; name, sensors and the position of the name stay, the old shape is replaced when you finish (one step for "Undo", "Cancel" leaves the room as it was). The room window also has "Delete room" now, next to the trash in the list and the button at the selected room.
- **Plan editor on the phone: zoom.** The plan sits in its own surface with "+", "−" and "Fit the whole plan" below it; two fingers zoom. Zoomed in, dragging moves the plan.
- **Plan editor, tab "Plan image": drag the image.** With the tab "Plan image" open on the computer, dragging in the plan moves the image; the number fields follow, one drag is one step for "Undo".

### Changed

- **Plan editor on the phone: swiping on the plan scrolls the page** (report of a user: "I cannot scroll when I touch the plan, it feels as if the app hangs"). With the tool "Select" and without zoom a swipe on the plan scrolls; sensors, corner handles and the selected room are still dragged directly. A room is selected when the finger lifts, so a swipe selects nothing. While drawing (sensor, rectangle, polygon) the surface stays fixed.
- **Plan editor on the phone: the bottom bar is one line and closes flush.** Counter on the left, "Close" and "Save" on the right. The bar is now a part of the window below the scroll area; before, a strip remained below it through which the content showed (report of a user). The window fills the screen to the bottom.
- **Room names stay where their position says.** A name no longer moves on its own when a sensor lies at its place (wish of a user). Switch "Show the room name" and position per room as before.
- **Dragging on an empty spot or on a room that is not selected moves the plan in the editor** (zoomed in), like a map.
- **Panel files are no longer cached for a long time.** The browser asks on every load whether a file changed and usually gets the short answer "not modified". Before, after an update without a restart of Home Assistant, new and old files could mix under the same version number: the plan editor appeared without its layout (report of a user). Needs one restart of Home Assistant to take effect.
- **The tab "Image" of the plan editor is called "Plan image"** (wish of a user).
- **Window "Manage floors"**: the list stands in a chapter like in the other windows.

## [1.115.0] - 2026-12-02

### Added

- **Align the plan image (editor only).** A new tab "Image" in the side panel of the plan editor (on the phone a card below the rooms) moves, zooms and rotates the image of the floor, all continuous: zoom 20 to 500 % in steps of 0.1 %, rotation -180° to 180° in steps of 0.1°, two shifts across and up and down, each as a slider and as a number field, plus "Turn 90° left/right" and "Reset". The change shows at once on the surface; one gesture is one step for "Undo". The view shows the result fixed, with no controls. Rooms and sensors stay where they are, only the image moves. The position is saved per floor (`tf`: `x`, `y` in plan units, `s` in per mille, `r` in tenths of a degree); the server checks keys, whole numbers and limits and refuses a position for a floor without an image. The default is never stored, so existing plans stay unchanged; the position is part of the backup.

### Changed

- **Plan editor: the mouse wheel no longer zooms.** Scrolling over the plan scrolled the page and zoomed the plan at the same time (report of a user). Zoom now needs Ctrl (or Cmd) with the wheel, a pinch on the trackpad, or the buttons "+" and "−"; a plain wheel scrolls the page as everywhere else.

## [1.114.0] - 2026-12-01

### Added

- **Floor plan editor on the computer, redesigned (mockup "Plan bearbeiten", variant A).** The tools stand in a bar on the left, the plan sits in a surface of fixed height that shows the whole plan, and on the right the side panel has the tabs "Sensors" and "Rooms". **Zoom and move** the plan (editor only, never saved, the view still shows the whole plan): mouse wheel around the pointer, buttons "+", "−" and "Fit the whole plan", dragging the background, the middle mouse button or the space bar with dragging; a rest of the plan always stays visible. **Drag the divider** to change the width of the side panel (300 to 640 px, remembered in the browser). The tray has filters by type next to "Not placed" and "All", a search, and long names run over two lines. On the phone the editor stays as before.
- **Room name per room.** In the room window a switch "Show the room name" (on by default) and the position: centre, top, bottom, left or right. The server checks the six values (`label`: `off`, `center`, `top`, `bottom`, `left`, `right`; `center` is never stored, so older plans stay unchanged); it is part of the plan and therefore of the backup.
- **Room window redesigned.** As wide as the editor with a fixed height (only the list scrolls): room name and room name position on top, below a search and the filters All, Chosen, Placed here, Not placed and by type. The list offers the sensors of the floor and all sensors that are not placed yet, wherever they end up. The windows "Manage floors" and "Add floor" have the same width.

### Changed

- **Better symbols for smoke detectors, heat and humidity** (report of a user: the smoke detector symbol is bad). The symbol "smoke" was a water drop with a percent sign and stood for smoke, gas, carbon monoxide, heat and humidity alike. Smoke, gas and carbon monoxide detectors now show a detector (ring with a smoke cloud), heat shows a flame, and humidity keeps the drop with the percent sign.
- **Floor plan view on the computer: the plan follows the visible height, not the width of the column** (report of a user on a 36-inch monitor: "the plan is far too big"). A tall plan is never taller than the window and needs no scrolling; the filter row scrolls away in the plan layout so the plan gets the height, and the cards on the right stay in view. On the phone nothing changes.

## [1.113.1] - 2026-12-01

### Fixed

- **Floor plan view: a selected room could not be deselected.** A click or tap on an empty spot of the plan card (the plan itself outside the rooms, the legend, the margins) now clears the room selection. Sensors and buttons keep their behaviour: a click on a sensor still opens its view and leaves the selection alone.

## [1.113.0] - 2026-12-01

### Changed

- **Backup: restoring and importing no longer depend on the size of one message.** Home Assistant accepts at most 4 MB per WebSocket message; a backup file with your own sounds and floor plan images is often larger and could not be imported. A stored backup is now restored by its ID (`restore_backup`): the content stays on the server and never travels through the browser. An imported file goes to the server in parts of at most 400,000 characters (`backup_upload_start`, `_chunk`, `_finish`, `_cancel`), up to 64 MB in total. The server reads the file once and the preview and the restore use it by ID, exactly like "import" (which remains for existing integrations). An upload belongs to the administrator who started it, lives only in memory (never on disk, never in the log), at most two at the same time, and expires after 15 minutes without access; cancelling the window releases it at once.

## [1.112.1] - 2026-12-01

### Fixed

- **Floor plan editor: the "Sensor" tool did nothing on the phone.** Without a chosen sensor the tool gave no sign: the tray lies below the plan on the phone, so tapping the plan did nothing visible. Now a note says "Choose a sensor in the tray first, then tap the plan." (on the phone with a button "Show tray"), choosing the tool or tapping the plan without a sensor scrolls to the tray, and nothing is placed by mistake.
- **Floor plan editor: switching the tool could stall on large plan images.** Every change of tool redrew the whole window and rebuilt the plan image; the image is now kept.

## [1.112.0] - 2026-12-01

### Added

- **Floor plan: a third layout of the overview.** Next to "List" and "Cards" there is now "Plan" (switch in the row of the overview; on the phone in a row of its own). It shows one floor at a time with its plan image, the sensors as symbols (the same tile as in the list, tap opens the sensor view) and the rooms you drew. A room is **orange** while a sensor in it is open or detects motion, **red** while an alarm triggered by a sensor of the room is running or a danger sensor of the room is on (smoke, gas, carbon monoxide, heat, water leak, glass break, tamper), and **grey and dashed** while a sensor of the room is unreachable (never orange: a failed sensor is not an open one). A tap on a room opens a sheet with its sensors. The floor strip on top shows a counter on every floor where something is active; the floor opens by itself on the one with an alarm, otherwise on the most active one. The card "Active now" lists every sensor that is orange or red, with its room and floor. The filters of the overview dim the symbols that do not match, they never empty the plan. In this layout the cards of the alarm systems scroll away (in the list they stay in place on a tall window), so the plan keeps the height.
- **Edit mode for the plan.** "Edit" opens a large window (full screen on the phone) with a draft, "Cancel" and "Save" like everywhere else; the footer counts the unsaved changes and closing asks first. In it you add, rename, reorder and delete floors ("Manage floors", the highest floor on top), upload the plan image per floor, place sensors (select one in the tray and tap the plan, or drag it; the tray shows which sensors are not placed yet and has a search and a filter) and draw rooms as a **rectangle** (drag from corner to corner) or a **polygon** (3 to 64 corners). The **arrow pad** (four arrows and a button that sets the point, the arrow keys of the keyboard work too) moves the crosshair, a selected corner, a selected sensor or the whole room by one step; the step (1, 5 or 20 units of 1000 across the plan) is chosen next to it. A coordinate label shows where the point is. Undo and redo cover every step. A room gets a name; the sensors inside it are suggested by their position, you can change the list. Floors work without an image too (drawing on a grid).
- **Plan images.** PNG, JPEG and WebP; your browser reduces large images to at most 2400 pixels, recodes photos as JPEG and turns SVG and GIF into PNG before uploading. PDF is refused with a clear message (export the plan as an image or take a photo of it). A floor can have its own image, the plan keeps the proportions of the image, and sensors and rooms keep their place relative to it.
- **View options for the plan.** In the window "View": names below the symbols, colour the rooms (on by default), adapt the plan to the dark theme (inverts light plans so they do not glare, on by default) and **"Keep rooms lit after motion"** (off, 30 seconds, 1 minute, 5 minutes; default 1 minute): many motion sensors report for a few seconds only, so the room stays orange for the chosen time afterwards (display only).
- **Several people at the same time.** Saving the plan checks a revision: if another device saved a newer version in the meantime, the footer says so, "Save" is locked and "Reload" shows the newer plan. A draft you did not touch follows the plan of the server without any question.
- **Backup, reset and diagnostics.** The plan (floors, symbols, rooms, images) is part of the Alarmageddon backup and replaces the existing plan on restoring (with the switch "Restore the shared settings too"); the preview before restoring shows floors, sensors and rooms. "Reset shared data" removes the plan with its images. The diagnostics contain only counts, never names or images.
- Tests: `tests/test_plans.py` (119 tests: format, limits, image sniffing, upload and download views, saving, conflicts, backup, reset, diagnostics), 40 new lines in the mutation check, the suite `plan-e2e.mjs` (view, edit, upload, conflict, backup preview; both languages, computer and phone).

### Changed

- **Texts of the backup:** "What is in the backup?" and the hint under the backup settings name the floor plan. The line "Reset shared data" names it as well.

### Security

- **The plan only displays.** Nothing of it triggers an alarm, acknowledges, arms or disarms, and an error in the plan never touches the alarm system. The sensors on the plan are only read.
- **Plan images are only for administrators.** Upload and download need a logged-in administrator (`/api/alarmageddon/plan_images`); a floor plan shows where sensors are missing, so there is no unauthenticated access. The panel loads an image with the login of the panel and shows it as a local image (`blob:`).
- **The server never decodes an image.** The format comes from the first bytes (never from the file name), only the header is read (with bounded loops) to get the size; SVG and PDF are refused on the server whatever the file is called. Limits: 3 MB per image, 12 MB for all images, 4096 pixels per side, 12 megapixels, 12 images waiting. The image is delivered with `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
- **The format of the plan is checked strictly** on saving and on restoring a backup: ids, names (no duplicates), at most 12 floors, 60 rooms per floor, 64 corners per room, 400 sensors on the plan, 100 per room, only `binary_sensor` entities, whole numbers inside the plan.

## [1.111.0] - 2026-11-30

### Changed

- **Reception check: the buttons are in the same order and look as at the HealthCheck services.** In the list of recipient groups the history button stands at the far left, then the test button, then the pencil. The test button is the green check mark (no play symbol any more; while a check runs it is the red stop button). The window "History" shows the same green check at the top right.

## [1.110.0] - 2026-11-30

### Changed

- **Reception check, expert mode: the row of the repeats reads "At most [20] times".** The label stands next to the field like all other rows, also on the phone (before, the long word "Number of repeats" was cut off or moved above the field).

## [1.109.0] - 2026-11-30

### Added

- **Reception check, expert mode: a suggestion pill.** The red message (waits longer than the limit, or repeats that do not fit) offers a pill with the computed maximum that still fits: the number of repeats, or the wait before the last step ("Set the wait after step 1 to 44 h 59 min"). A click applies it.

### Fixed

- **Reception check, expert mode: the warning sign stayed without text.** Without a problem the red message was hidden, but its warning sign stayed visible. It is now gone completely.
- **Reception check on the phone:** "Number of repeats" now stands above the field, the word was cut off.

## [1.108.0] - 2026-11-30

### Added

- **Reception check: expert mode.** The switch "Expert mode" sits at the bottom left of the form, next to Cancel and Save. When on, the computed wait text between the steps becomes fields (number with minutes, hours or days, 1 minute to 14 days): "No answer? Next step after" between the chosen steps, and, with "Try again if there is no answer" on, "No answer? Start over after" below the steps with an arrow back to the top. When switched on, the fields hold what the automatic mode did. If the waits do not fit into the limit ("Counts as failed after") or the repeats do not fit, a red message appears and Save stays disabled; nothing is shortened silently (the server checks the same). The settings carry `expert` and `wait_after` and are part of the backup.

### Changed

- **Reception check: the number of repeats appears only in the expert mode.** Otherwise there are always 20 repeats, spread evenly over the limit as before. A saved number counts only in the expert mode.

## [1.107.0] - 2026-11-30

### Changed

- **Reception check: the messages of steps 2 and 3 are replaced at the end.** On the iPhone the instruction to clear a message ("clear_notification") often runs only with background time, and the message stayed. After the check a quiet note with the same tag now replaces the message with image and the push action ("The check is over, you can delete this message", no image, no button, no banner and no sound), so at most one message stays on a phone, and the next check replaces it again. The clearing as before (at once, after 30 seconds and after 5 minutes) still follows: if it works, the note is gone too. The tag of the messages is now fixed per group and device (a hash, never a name; before it was random for each check), so the messages and the note of the next check replace the ones of the previous check instead of piling up, and the late clearing of a previous check ends when a new one starts. A check with only step 1 sends nothing. Not yet checked on the iPhone.

## [1.106.2] - 2026-11-30

### Changed

- **Reception check: the time field is as wide as the number field of the days** (72 px, before 96 px).

## [1.106.1] - 2026-11-30

### Fixed

- **Recipient groups: the buttons stand in the same place in every row.** A group of Home Assistant leaves the place of the bin empty, so play, history and pencil stand exactly below each other in all rows (on the phone and on the computer).
- **Reception check, time of day on the iPhone:** the time still stood in the middle of the field. The iPhone draws its own time field and centres it, which cannot be changed. On devices with touch an ordinary field now shows the time on the left and in the middle of the row, and the real time field lies invisibly on top and opens the picker of the iPhone on a tap. The field is also narrower (96 px). On the computer it stays the real field (not yet checked on the iPhone).

## [1.106.0] - 2026-11-30

### Changed

- **Setup assistant: the animation on the last page also plays with "Reduce motion"** (like the wand), so it is no longer left out on a computer with that setting.
- **Self-test window: the whole area of a tile is a button.** A tap anywhere on "No problems found", "… entries checked" and "Reception check" opens the list (Enter and space work on the keyboard); the round arrow stays as the sign.

### Fixed

- **Reception check, time field on the iPhone:** the time of day ("10:00") stood in the middle of the field and too high; it now stands on the left like the other fields (the iPhone centres it by itself; not yet checked on the iPhone).

### Added

- **Reception check: the history shows when the next check is planned** ("Next check: Today, 10:00", "Tomorrow, …", otherwise weekday and date), right of the state in the header; on the phone under it. Only while the check is on.

## [1.105.1] - 2026-11-30

### Added

- **Reception check tile in the window of the self-test:** under "What does the self-test check?" a tile shows at a glance whether the reception check is fine (off, reached, no answer, running, no result yet) with the numbers of all groups, and the round arrow opens the recipient groups. Without any group the tile is not shown.

### Changed

- **Reception check: up to 500 repeats** (before 20). With limits of days, 20 repeats were too few; the spacing is automatic and never below 30 seconds, so 500 covers hourly checks over 14 days.
- **Reception check: the waiting time is shown between the steps.** The line under a step now says how long the check waits for an answer before the next step ("No answer after 7 min 30 s? Next:"), calculated like the server from the limit and the number of repeats, and it follows while you type.

## [1.105.0] - 2026-11-30

### Changed

- **Reception check, rhythm:** the choice is now minutely, hourly, daily, weekly, monthly, every 3 months. For minutely, hourly and daily a field appears to say how often: "every 5 minutes", "every 10 hours", "every 3 days" (1 minute to 365 days). Weekday and time of day appear only where they matter: minutely and hourly have neither, daily has only the time of day, weekly and longer have both. "Custom interval" is gone (the number is in every interval).
- **History grid finer, like the HealthCheck log:** one cell per 5 minutes (3 hours, 36 cells), 15 minutes (12 hours, 48), 30 minutes (1 day, 48), 1 hour (7 days, 168), 6 hours (30 days, 120); so checks every minute or every few minutes are visible. 6 months (weeks) and 1 year (months) as before. A cell names day and time from 7 days on.
- **Form of the reception check:** the labels stand right-aligned close in front of their field, all fields are equally wide (176 px) and end on the same right edge, and the number fields (interval, limit, number of repeats) are equally small and stand exactly one below the other (variant B of the mockup `empfangspruefung-felder-v1`). The time field can no longer stick out over the edge.

### Fixed

- **Texts about the message with image corrected:** step 2 does not go out invisibly. On the iPhone it arrives without banner and sound but is visible in the notification center; the statement in 1.104.0 that it is removed at once and normally never seen was wrong. The form, the explanation and the manual say so now, and the manual says that the silent command (step 1) often works on the iPhone only when the Companion App is opened.
- **Messages of the reception check are cleared again later:** the first instruction to clear comes right after the confirmation, often before the message is shown. It is now repeated after 30 seconds and after 5 minutes (a background task that never holds a check). Whether the phone follows is up to iOS (not yet checked on the iPhone).
- **History of the reception check updates itself during a check on schedule:** until now the open window did not notice a check that started or ended without a click (header "Being checked", play/stop button, grid, list). Every refresh of the data (every 30 seconds) now brings the open history up to date, and while a check runs the state is fetched every 3 seconds.
- **The form of a group opens as wide as the windows behind it** (the list and the history) on the computer.

## [1.104.1] - 2026-11-30

Not released; included in 1.105.0.

### Fixed

- **Reception check: the messages now carry the Alarmageddon icon** at the left, like every other message of Alarmageddon (the step 2 message with image and the step 3 push message had none). A statement in 1.104.0 that the icon cannot be changed on the iPhone was wrong and is removed.
- **Form of a group of Home Assistant:** under the title there is no service name (`notify.…`) any more, only the name and the note.
- **Arrows between the steps:** a thin line with an arrowhead under the tile instead of a round button with a chevron, which looked like an expand button.
- **Form of the reception check:** the time field no longer sticks out over the right edge on the iPhone (it is drawn without the system look and with the width of its column; not yet checked on the iPhone).

## [1.104.0] - 2026-11-29

### Added

- **Reception check, new rhythms:** every minute, hourly and daily, plus "Custom interval" (1 minute to 365 days in minutes, hours or days, for example every 5 minutes). Weekday and time of day stay in place and are greyed out when they have no effect (no weekday with any interval, the time only with daily or days). A custom interval never catches up, never starts a second check while one is running, and the times that passed during a long check count as done.
- **Arrows between the steps:** in the form the three steps are linked top to bottom ("No answer? Next:"), so the order is clear.
- **History:** one list of all checks with the pill "Only notable" (failed or confirmed only by step 2 or 3) instead of the two tabs "Events" and "All checks", which almost always showed the same.

### Changed

- **"Try again if there is no answer":** instead of the free field "Repeat every" there is a switch (default on) and the number of repeats (1 to 20, default 3), alone in its own row. The interval is always automatic: the repeats are spread evenly over the limit (limit divided by repeats + 1, never faster than every 30 seconds), and the waits of the steps are shares of one round (25 %, 25 %, 50 %) instead of fixed 1, 3 and 30 minutes. Before, the repeats ended after the chosen number at 15-minute intervals (with 20 repeats after 5 hours of a 3-day limit); now they cover the whole limit. Settings with a free interval are taken over: 0 = never becomes "off", everything else "on" with 20 repeats.
- **Message with image is silent, and the texts say so:** step 2 goes out without banner or sound and is removed again as soon as the phone has loaded the image, so it is normally never seen (decision of the user). The form, the explanation and the manual no longer call it "visible".
- **Short explanation:** the text "What is the reception check?" is much shorter (purpose, steps, no answer, good to know).
- **Icon before the switch:** in the form every row begins with the icon tile, then the switch, then the text, as everywhere else.
- **Message on the phone:** the sender is "Alarmageddon" (subtitle), the group name no longer appears (it stood twice and told the recipient nothing), and the text says why the message comes: at regular intervals so that Alarmageddon can check that the phone is still reachable, with the request to tap "I received it".
- **A test looks like any other check:** no own colour, no "Test" mark and no column "Trigger" in the history, so the grid shows which step (1, 2 or 3) was tested. The colours of the steps differ more (green, blue, orange, red).
- **Form:** all fields are two exactly equally wide halves (input left, selection right); the rhythm stands alone in the first line, below it weekday and time side by side.

### Removed

- **"Every 6 months" and "Yearly"** are gone from the rhythm (decision of the user). A saved setting with one of them checks every 3 months from now on, never less often.

### Fixed

- The switch in the form was labelled "Switch device" (a text key was defined twice); it now says "Monitor whether messages reach these devices".
- With the check off, the card showed two lines under the switch; now only the border.
- Weekday and time of day are always two exactly equally wide halves, also on a narrow phone and whatever width the browser draws a time field with (the CI browser drew it wider).

## [1.103.0] - 2026-11-29

### Added

- **Own message type "Reception check":** under Configuration › Notifications › Maintenance messages, a card with switch, test (play) and pencil like the self-test and the HealthCheck message. A device that did not confirm goes out as this message (own recipients, text and "stays in Home Assistant", default on, not critical) and no longer as "Self-test"; the finding itself stays in the self-test. Each device once, again only after it confirmed.
- **"What is the reception check?":** an expandable text under the list of recipient groups and in the form explains the steps, the sequence and the connection with the self-test, the maintenance message and the HealthCheck services.
- **Sequence in the form:** a timeline "How it works" follows the chosen steps, the time limit and the repeat live.

### Changed

- **History window rebuilt like the HealthCheck log:** same building blocks (header with selection and round buttons, tabs and range with sliding capsule, key figures, grid with one row per device in the colours of the steps, list with search and sorting that scrolls while the header stays). Before, the window was a simplified own version.
- **List of recipient groups:** the line with the service name (`notify.…`) is gone, name, mark and lock stand together, on the phone the buttons have their own row. The checkbox "Show unused groups" is now a large switch with a counter; it is greyed out and says so when there is nothing to show.
- **Form:** the units of "Counts as failed after" and "Repeat every" are fully readable (minutes, hours, days), rhythm and weekday stand side by side.

### Fixed

- **CI:** the search field of the list of recipient groups was covered by the checkbox on wider fonts (test `groupsui`).

## [1.102.0] - 2026-11-29

### Added

- **Reception check for recipient groups:** a group can check on a schedule whether messages reach each phone. Off by default; set per group under Configuration › Notifications › Recipient groups (pencil, also for groups of Home Assistant). Three steps, each can be switched on or off (at least one): a silent command (invisible on the phone), a message with an image (the phone loads the image, which confirms it) and a push action "I received it" (asks to confirm). It runs only on the schedule you choose (weekly, monthly, every 3 or 6 months, yearly; weekday and time; default monthly, Sunday, 10:00), never when arming. "Counts as failed after" (1 minute to 14 days, default 3 hours) starts with the check; the waits of the steps are shortened to the time left. Inside that time the quiet steps repeat (default automatic, every 15 minutes or earlier for a short limit; your own interval from 1 minute to 14 days, 0 = never); the push action is sent once. A device that does not confirm in time is a finding of the self-test (message "Self-test" to the maintenance recipients, error to the HealthCheck services like every finding) and goes away when the device confirms again. Services without proof of delivery (everything except `notify.mobile_app_*`) are "not checkable", never a failure. The list shows the state per group, a play button (check now, red while running, stops it), the history and the pencil; the checkbox "Show unused groups" shows groups of Home Assistant that are no recipient anywhere (hidden by default). The window "History" shows history (a dot per check and device in four colours), confirmation time and device (name and service to copy) with ranges from 3 hours to 1 year, search and sorting. Part of the backup and of "Reset shared data". The image address contains a code that is valid only during the check; nothing secret is shown, logged or stored in the backup.

### Known limits

- Tested on the iPhone: step 1 and step 2. Not tested: step 3, the quiet form of step 2 and Android.

## [1.101.0] - 2026-11-29

### Added

- **A group of Home Assistant as a member is resolved:** when you choose a group that Home Assistant brings itself as a member of a recipient group, its phones are added individually (state of that moment; later changes to that group are not applied) and an orange note says so. Duplicates are added once, nested groups are followed (a loop ends), each phone can be removed on its own. The choice names such a group with its number of members.
- **Self-test checks the members of recipient groups:** a group that is used somewhere as a recipient (default recipients, notification types, actions, "Alarm ends", fixed notifications, monitoring rules) is checked for its members. A missing service gives a finding (one per service, naming every group that uses it); if no member exists any more (or the group has none), the group is empty and the finding is more serious, because the notification would reach nobody. Groups that Home Assistant brings itself are checked too (they can only be fixed there). Groups nobody uses are not checked; a group inside a used group counts as used (nested groups are followed, a loop ends). The status tile counts the findings, the members appear in the list "Checked". The check only reads and never calls a service. In the window "Recipient groups", a note points to own groups with findings.

### Fixed

- **Home Assistant logo missing in the window "Recipient groups" (phone):** the module of the groups loaded `common.js` without the cache buster of the page, so the app could use an older copy from its cache (an empty space instead of the logo). It now loads like all other modules; a test checks that no module imports another without the cache buster.
- **Search fields without the clear button (X):** in the window "Recipient groups" the X did not appear while typing; the search of the sensors in the setup assistant and the search in the choice of the action of a monitoring rule step had none at all. Every search field now shows the X once something is typed (basic rule), and a test checks that no search field is built without it.

## [1.100.1] - 2026-11-29

### Changed

- **Clearer symbols in the window "Recipient groups":** the pill "From Alarmageddon" shows the shield, the pill "From Home Assistant" the Home Assistant logo (no lock any more). In the table the mark "Home Assistant" carries the logo; the lock stands apart next to it and only means "read-only".

### Fixed

- **Edit and remove buttons of a group (phone):** pencil and bin always stand in one row, the bin on the right. If there is no room next to the text, they start one row below and the entry grows downwards (before, they stood one above the other).

## [1.100.0] - 2026-11-29

### Added

- **Recipient groups:** several phones or other notification services under one name. A group is an own service `notify.<name>` (for example `notify.family`) that passes title, message and `data` (critical pushes, action buttons) unchanged to all members. It is available in all of Home Assistant, also for your own automations, and can be chosen as a recipient like any other service. Under Configuration › Notifications a new chapter "Recipient groups" stands at the very top (summary, "Add group", "Show groups", like routines and codes); the window lists the groups with search, filter pills (All, From Alarmageddon, From Home Assistant) and a table with the members; groups that Home Assistant brings itself (notify platform `group`) are listed too, read-only and marked "Home Assistant". The setup assistant has one row with a button at the top of the step "Notifications" that opens the same window. The name becomes the service name and cannot be changed afterwards (automations and recipients use it); a name that already exists as a service is refused, an existing service is never overwritten. A member that fails, hangs (limit 10 seconds) or is missing never stops the others. A group cannot contain another group. The groups are part of the backup and of "Reset shared data". Why not the groups of the Home Assistant helpers: they consist of notification entities, and the Companion App only offers the older service `notify.mobile_app_*`.

### Changed

- **A code linked to a Home Assistant user takes the name of that user:** in the form "Add code" the field "Name" is locked and shows the name of the chosen user ("Follows the name of this user in Home Assistant"). Renaming the user in Home Assistant applies at once everywhere: the list of codes, "changed by" and the log entries made from then on, whether the user switches in the panel or types the code. Without a user the code keeps its own name, also when the user is deleted in Home Assistant (the last name serves as fallback). Older log entries keep the name they were written with.

## [1.99.1] - 2026-11-29

Not released; included in 1.100.0.

### Changed

- **Notes in the "Reset" window stand out:** "The log is not part of a backup." starts with a yellow warning triangle, "Only available for the last remaining alarm system." with a red cross, both in the size of the text.

### Fixed

- **Accent color changes with the alarm system:** switching between systems in the selection field kept the color of the previous system until the page was reloaded. The color now follows the selected system at once.
- **A newly added alarm system shows up right away:** after "Add alarm system" the new system could be missing (the wizard did not open) until the panel was left and opened again, because a system only appears once it is loaded. The server now answers when the system is loaded, and the panel asks again for a few seconds if it is still missing.

- **"Reset" and "Delete" open at the top on the phone:** the windows started scrolled all the way down. The field for the name sits at the bottom, and focusing it opens the keyboard, which makes iOS scroll to it. On the phone the field no longer takes the focus (the keyboard appears when you tap it) and the window always starts at the top; on the computer the field keeps the focus.

## [1.99.0] - 2026-11-29

### Changed

- **All questions and small windows with a symbol in the title:** "Discard changes?" and the other confirmation windows (test an action, move a group, copy, delete a service, delete the log, delete a sound) show a warning symbol on an orange tile; "Delete backup", "Remove code" and the second warning of "Reset" show the red tile of the Danger Zone (bin, circular arrow); the entry of the code when arming or disarming shows the key tile of the codes. Same type as all other windows.
- **Every window with a symbol in its title:** "View", "Add sensors", "Presets per sensor type", "Add action", "Add routine", "Edit step" and the other windows of the monitoring, "Add measurements" and the two questions of the setup assistant ("Continue the assistant later?", "Discard changes?") now show the symbol tile and the type of the other windows. A test (`tests/test_panel_titles.py`) keeps plain titles out.
- **Delete button on the action cards like the others:** the bin on the cards under Configuration › Actions is no longer red but has the colour of the other round buttons.
- **Setup assistant, step "Notifications": chapter "Test notifications":** the card "Do the notifications arrive?" has a chapter title with the bar in front, like the other cards of the step.
- **"Alarmageddon backup" in every title:** the titles of the chapter and the windows (Alarmageddon backup, create, restore, delete, list of backups, "What is in the Alarmageddon backup?") and the title of the notification "the automatic Alarmageddon backup failed" say so, to tell it apart from the backup of Home Assistant. In running text it stays "backup".
- **"What is in the Alarmageddon backup?" as a list:** every item stands on its own line under the subtitles "Per alarm system", "For all alarm systems" and "Not included".
- **Symbols of the chapters always coloured, windows with the same symbol and colour as their row:** the tiles of Codes, Your own sounds, Backup, Routines and HealthCheck no longer turn grey when there is nothing yet, so the row and the window it opens show the same symbol in the same colour. "View", "Presets per sensor type" and the windows for adding take the accent colour like their buttons. A new suite (`dlgicons-e2e`) compares ten pairs of row and window in both languages, on desktop and phone, light and dark.
- **Codes in violet everywhere:** the symbol of the codes (row, windows, setup assistant, summary) is violet (purple, a little redder than the routines) in every state, also when there are no codes yet; it was grey or turquoise in places.


## [1.98.0] - 2026-11-28

### Changed

- **Reset asks a second time:** "Reset" in the window now opens one more warning with the name of the alarm system, what happens next (with or without a backup, log and shared data) and a red "Reset" button; only that one resets. "Cancel" there leaves the first window open.
- **Reset window: texts:** "The log is not part of a backup." stands in its own line in bold under "Also delete log and recordings". "Also reset shared data" no longer says why it is offered; with several alarm systems it is shown greyed out (cannot be switched) with the note "Only available for the last remaining alarm system." instead of being hidden.
- **Reset window: "What is in a backup?":** under the switch "Make a backup first" the same expandable list as in the window "Show backups" shows what a backup contains and what it does not (closed when the window opens).
- **Reset window shorter and clearer:** the texts are cut down, the remark "(switch on below to remove them)" is gone, and under "What stays" the presets and notifications of all alarm systems, the HealthCheck services and your own sounds are listed as separate points (with their number).
- **Delete window lists what stays point by point:** the other alarm systems, presets per sensor type, recipients and settings of the notifications, HealthCheck services, own sounds and backups, each as its own line (instead of several things in one sentence).
- **Reset: type the name of the alarm system:** like "Delete", the window "Reset" has a chapter "Confirmation"; the red "Reset" button is free only when the name has been typed (spaces at the edges do not matter). The second warning follows after that.
- **Delete window with the last alarm system:** under "What goes away" it also names the shared histories (self-test, HealthCheck log, maintenance, sensor statistics, reception), which are deleted with the last alarm system.
- **"What is in a backup?" without "main code":** the main code has not existed since 1.90.0; the text now says only "codes".
- **Accent colour window with the icon of its row:** the title shows the same neutral palette with colour dots as the row under Configuration › Alarm system, instead of the orange palette.
- **Windows "Rename alarm system" and "Add alarm system" with an icon:** the titles have the symbol tile and the type of the other windows (pencil, plus) instead of plain text.
- **Windows "Reset" and "Delete" with the symbol of their row:** the titles show the red symbol tile of the Danger Zone (circular arrow, bin) in the type of the other windows, instead of a small warning triangle.
- **Page "Done" waits a little longer before the wave:** the check mark and the text "The system is ready" stand 0.7 seconds longer before the wave spreads out, so the text can be read.

### Fixed

- **Every step of the setup assistant starts at the top:** after scrolling far down on a long page and tapping "Next", the following page stayed scrolled down, and the animation on "Done" played in the wrong place. Content, parent elements and the page are now set back to the top, again after drawing (until you touch the content yourself).

## [1.97.0] - 2026-11-28

### Added

- **Setup assistant: new step "Presets" after "Sensors":** the same view as the window "Presets per sensor type" (table with a box per option, "Apply to sensors", "Restore defaults"), as an own step. "Next" saves the presets (only if something changed), "Back" returns to the sensors. The presets apply to all alarm systems. The assistant now has eight numbered steps (the progress bars and the list of steps grow by one) and the summary on the last page shows the presets.

## [1.96.0] - 2026-11-28

Not released; included in 1.97.0.

### Changed

- **Setup assistant with the same colours as the settings:** the modes and "Always active" are red, "Time to leave" orange, "Time to deactivate" blue, monitoring orange (also in the summary on the last page, together with the code).
- **Colour of "Follow-up alarm":** its symbol is red-orange (an alarm again) instead of the colour of the alarm system.
- **Single buttons as big as the others (phone):** "Start assistant", "Reset" and "Delete" are exactly half a row wide and left-aligned, like each button of a pair (for example "Continue" and "Don't show again").
- **Reset and Delete: the name moves into the title:** the row is titled Reset "Name" / Delete "Name", the button only says "Reset" or "Delete" with its symbol; the description no longer repeats the name.
- **Colours of the times (Configuration › Alarm system › Times):** "Exit delay" is orange, "Entry delay" blue and "Confirmation window" green, instead of all three in the colour of the alarm system.

## [1.95.0] - 2026-11-28

### Added

- **Setup assistant: animation on the page "Done":** the seven bars of the progress come loose, whirl to the middle and become a shield, the check mark draws itself, one wave in the shape of the shield spreads out, and the shield flies up, shrinks and stays in front of the title as a small shield with a check mark. About 4 seconds, plays once each time the page is opened (not on every redraw), never blocks a tap, ends at once when you leave the page and is left out with "Reduce motion" (the small shield is there at once). Pure CSS animation (`panel/celebrate.js`).
- **Setup assistant footer with symbols:** "Back" has an arrow pointing back in front of it on every page, "Done" a check mark (next to "Next" with its arrow forward).
- **Setup assistant: "Later" with a clock symbol:** the button "Later" at the top right has the same clock symbol as "Show again tomorrow" in the window that follows (on the phone too).
- **Setup assistant, phone: the bars of finished steps are buttons:** a tap on a green bar at the top jumps back to that step (the later bars stay locked, like the list of steps on the computer).

### Changed

- **Colours of the mode rows (Configuration › Alarm system):** the symbols of "Present", "Away", "Night" and "Always active" are red and the one of "Monitoring" orange, like the tabs of the modes under Actions; a switched-off mode is grey.
- **Reset window shows exactly what happens:** the lists "What is removed", "What stays" and "Afterwards" follow the switches (backup, log and recordings, shared data) and show the real numbers of this alarm system (sensors, codes, action steps, routines, monitoring rules, and with shared data HealthCheck services and own sounds). The warning above says whether a backup is made.
- **Two buttons in one row share the width on the phone:** "Continue" and "Don't show again" on the setup assistant card now take half of the row each, like all other rows. Rule in the design notes.
- **General chapter:** "Rename" and "Change accent colour" are left-aligned and equally wide on the phone; the rename row has its own colour and the accent row a neutral palette symbol with colour dots.

### Fixed

- **"That did not work: [object Object]" after reopening the app:** an unknown error right after the app comes back (connection still being set up) no longer shows a message; the panel retries once quietly and only shows a second error in a row. An error object without a text is never shown as "[object Object]" any more.

## [1.94.0] - 2026-11-28

### Added

- **Reset with two extra switches:** the window "Reset" now offers "Also delete log and recordings" (log, alarm recordings and the remembered state of this alarm system; always offered) and "Also reset shared data" (presets per sensor type, notifications, how names are shown, HealthCheck services, your own sounds and the shared histories: self-test, HealthCheck log, maintenance, sensor statistics, reception). The second switch appears only when there is exactly one alarm system, because it would affect all others otherwise; with several systems it is not shown at all, and the server refuses it too. Both are off by default. Backups always stay, including the "Before reset" backup that was just made. New fields `clear_log` and `clear_shared` of the command `reset_system`.
- **Battery and reception symbols with a level:** in the sensor view the tile "Battery" shows a battery filled by the percentage (orange below the warning threshold, red from half of it) and the tile "Reception" four bars, as many lit in the accent colour as the value gives (dBm by the zones of the chart: good from -65, medium to -80, weak below; LQI and percent in quarters).

### Changed

- **Chapter "General" with the name of the alarm system:** the chapter "Accent colour" under Configuration › Alarm system is now called "General" and holds the row "Name" with the button "Rename" above the accent colour. The pencil beside the name in the header is gone (renaming is rare, but the pencil took a permanent place in every view).
- **Setup assistant card:** "Start over" is gone; "Continue" and "Don't show again" stand in one row with symbol and text, on the phone too.
- **Sensor view, tab "Device":** "Show in the configuration" has the same shape as "Defaults" (corners of 12 px, symbol in a tile) instead of a pill.

### Fixed

- **HealthCheck tile:** a grey dot stood in front of the green one (a class of the window of the services drew it too).

## [1.93.1] - 2026-11-28

Not released; included in 1.94.0.

### Fixed

- **Routines and daylight saving time:** in autumn the hour from 02:00 to 03:00 happens twice, and a schedule time inside it ran twice, an hour apart (the 10-second lock does not cover that). It now runs once per calendar day. In spring that hour is skipped and a schedule time inside it did not run at all; it is now made up at 03:00, once, and so is a time window that begins inside the skipped hour. After a start of Home Assistant nothing is made up.

## [1.93.0] - 2026-11-28

### Added

- **Danger Zone with "Reset":** the last chapter under Configuration › Alarm system is framed in red and called "Danger Zone" in every language. New above "Delete alarm system": "Reset" sets the system back to factory settings, as if you had just created it (sensors and zones, own sensor values, codes, actions, routines, monitoring, accent colour and all other settings go; the setup assistant starts again). Name, device, entities, log, recordings and the settings shared by all systems stay. A window warns first and, by default, makes a backup beforehand named "Before reset · date and time". Only while the system is disarmed (the server checks it too); new WebSocket command `reset_system` (administrators only).
- **"Don't show again" on the card of the setup assistant:** Configuration › Alarm system offers "Continue", "Start over" and "Don't show again" in one row (the step number is no longer in the button; on the phone the buttons are symbols). "Don't show again" acts at once, without asking, and drops the current run.

### Changed

- **Times with coloured symbols:** the symbols of "Exit delay", "Entry delay" and the confirmation window are coloured as soon as the setting is on, like the other rows.
- **HealthCheck tile turned around:** the green dot, slightly larger, and "All in order" are the focus; "1 of 5 services" stands below, small.
- **Defaults per sensor type without "Always active":** that is a mode and you choose it per sensor (tab "Always active"). Existing defaults (smoke, water, gas) stay unchanged.
- **"What is in a backup?" moved into the window "Show backups"** and opens below the list, like the explanation of the HealthCheck services.
- **"View" on the phone:** the button in the overview is a rectangle with rounded corners and a symbol tile like on the computer, still only the symbol without text.

## [1.92.3] - 2026-11-26

### Changed

- **Symbols of "Try it out" in the setup assistant coloured:** in the last step the symbols of "Test the alarm actions" and "Test notification: alarm" are red, "Test notification: maintenance" orange and "Ready to arm" green, like the notifications and states they stand for.

## [1.92.2] - 2026-11-26

### Changed

- **Default recipients in the settings in the colour of the notifications:** under Configuration › Notifications the symbols of the recipients of alarms (bell) and of maintenance notifications (cog) are red and orange as in the setup assistant.

## [1.92.1] - 2026-11-26

### Changed

- **Recipients in the setup assistant in the colour of the notifications:** in the step "Notifications" the symbols of the recipients of alarms (bell) and of maintenance notifications (cog) are red and orange like the notifications below them.

## [1.92.0] - 2026-11-26

The option "Bypass when arming" is gone: it contradicted "Must be closed when arming". Where it worked, the sensor may now be open when arming; arming works as before, and the sensor is watched afterwards instead of being skipped until disarming.

### Changed

- **Sensor settings:** the text of "Own entry delay" (a row without switch) now lines up with the texts of the other rows; where the switch would be, there is empty space.
- **Buttons next to filter pills:** "Defaults" (Configuration › Sensors) and, on the computer, "View" (Overview) have the rounded corners of the search field instead of round ends and their symbol in a small tile like the rows of the settings, so they no longer look like one more filter pill. Same height, not wider; on the phone "View" stays the round symbol button next to the search.

### Removed

- **"Bypass when arming":** the switch below "Must be closed when arming" (sensor settings, per mode and the column in "Defaults per sensor type") no longer exists. A sensor that must be closed always prevents arming while it is open; "Arm anyway" (in the notification "Arming not possible") still skips open sensors until disarming. The explanation of "Must be closed when arming" now says what "off" means: it may be open, only opening it again after arming counts.
- **Your settings are converted once:** with the update, every sensor where "Bypass" was in effect (own value, per mode or from the defaults of its type) gets "Must be closed when arming" off. Arming with that sensor open works as before, but the sensor is no longer ignored until disarming: once it closes, opening it again triggers like any other sensor. Sensors where "Bypass" was set but had no effect (because "Must be closed" was off anyway, or for motion sensors) stay as they were. Defaults per sensor type with "Bypass" become "Must be closed when arming" off. Backups from earlier versions are converted the same way when restored, with the defaults stored in the backup. Check the sensors you had bypassed: if you want arming to be prevented while they are open, switch "Must be closed when arming" on again.

### Security

- The panel can no longer save "Bypass" (rejected like any unknown value); the conversion of the stored settings, of not loaded alarm systems and of old backups has tests and seven lines of the mutation check.

## [1.91.1] - 2026-11-25

### Changed

- **"Apply to sensors" always visible:** in the window "Defaults per sensor type" the row "Apply to sensors" now always stands below the table. When no sensor has own values that differ from the defaults, the button "Choose sensors (0)" is locked and the row says that all sensors follow these defaults; as soon as a default in the window makes an own value differ, the button becomes available. In 1.91.0 the row was missing in that case, so the function looked gone.

## [1.91.0] - 2026-11-25

The defaults per sensor type can now be applied to chosen sensors: a window lists every sensor whose own values differ, shows what would change, and lets you choose sensor by sensor or a whole type at once. The log starts at "Last 7 days" and keeps the period you choose, and the setup assistant shows its symbols like the configuration: symbol, switch, text.

### Changed

- **Apply the defaults to chosen sensors:** in the window "Defaults per sensor type" the switch "Apply to all sensors" is replaced by the row "Apply to sensors" with the button "Choose sensors (7)". The row appears only when sensors have own values that differ from the defaults in the window (also from changes not saved yet) and counts only those: an own value equal to the default changes nothing and does not count (until now the switch counted every sensor with own values). The button opens the window "Apply the defaults to sensors": every such sensor of every alarm system with its area and alarm system, and for each option that would change its symbol, its name and "before → after" (an own value for one mode only carries the mode, for example "Away"); what stays is shown in green ("Own entry delay 45 s stays"). A search, the same filters as the sensor table (only the types that occur), a box per sensor type (the whole type on or off, half filled when partly chosen), "All" and "None"; at first all are chosen. On the computer the window always has the same height and only the list scrolls; on the phone it fills the screen. "Apply" returns to the defaults: the row names who takes the defaults and who keeps own values, carries "Not saved yet" and offers "Discard" and "Change selection". Only "Save" of the defaults removes the own values, and only those of the chosen sensors (until now the switch removed the own values of all sensors of every type). Changing a default afterwards recalculates the row. While the page Sensors has unsaved changes, the button is locked with a hint: those changes hold own values that would otherwise be written back.
- **Symbols in the setup assistant:** every row of the assistant now starts with its symbol, then the switch, then the text, as in the configuration since 1.90.0 (until now the switch stood in front of the symbol, and several rows had none). The notifications carry the same symbols and colours as under Configuration › Notifications (faults red, maintenance orange, grey while off; until now partly other symbols), the recipients of alarms and of maintenance notifications the bell and the cog, "Do the notifications arrive?" a phone with a tick. The alarm notification, which is always on, shows its lock where the switch would be. On the phone every entry sensor shows the symbol of its type (blue for the entry); "Use monitoring" has the eye, "Measurements" the chart; in the last step "Test the alarm actions", both test notifications, "Ready to arm" and "Open configuration" have a symbol too, and the further functions use the same coloured tiles as under Configuration › Alarm system.
- **Period of the log:** starts at "Last 7 days" (until now "All"). A period you choose stays, also after reloading the page (per browser). An alarm opened with the red circle or from a notification is always visible: if it lies before the chosen period, the list shows "All" this once, without changing your choice.
- Pictures of the manual: the new window, and the log with the period "Last 7 days".

### Fixed

- **Changes from elsewhere showed as unsaved changes:** if Home Assistant changed something while a page of the configuration was open (for example own values removed with "Apply to all sensors", or saved on another device), the page showed "1 change" or more with orange dots although you had changed nothing, and "Save" would have written the old values back. Now the page takes the new values; your own unsaved changes stay as before.

### Security

- Saving the defaults takes the chosen sensors per alarm system: only binary sensors, only loaded alarm systems of this integration. An unknown or unloaded alarm system rejects the whole call before anything changes, the defaults included. The own entry delay and "Armed: only the mode counts" stay, as with the previous switch. New tests and four lines of the mutation check.

## [1.90.0] - 2026-11-25

There is no main code any more: an existing one becomes a code per person called "Main code" and keeps working. Every row of the configuration shows its symbol at the top left, in front of the switch, and the chapter "Times" holds all times in one card.

### Changed

- **Symbol at the top left:** every row of the configuration with a symbol shows it first, at the top left in the white area of the row, then the switch, then the text (until now the switch stood in front of the symbol, and in many rows the symbol was centred beside a long text). A long text starts at the height of the symbol, the switch sits in the middle of the symbol. On the phone fields and buttons wrap below the text as before. In the cards of the notifications, in the fixed messages under Actions and in the rules of the monitoring, too, the symbol stands in front of the switch. Sub-options ("Bypass when arming" in the settings of a sensor, the modes below "Armed" in a routine) start with their symbol below the switch of the row above.
- **New symbols:** "Settings per mode" has the symbol of settings on all four pages (Sensors, Actions, Notifications, Alarm system), blue while it is on. Further symbols for the times (exit delay, entry delay, confirmation window), the switches for the code (lock, arrows, crossed-out bell), "Self-test every", the recipients of alarms (bell) and of maintenance notifications (cog) and "Delete alarm system" (red bin).
- **Chapter "Times":** until now "Times and behaviour" with two cards and the subtitles "Times" and "Behaviour". Now one card with exit delay, entry delay and confirmation window.
- **"At most" of the re-alarm:** belongs to the re-alarm and now stands directly below it, without a line in between, aligned with its text.
- **Window "Defaults per sensor type" on the computer:** as wide as the panel behind it (until now at most 880 pixels), so the table needs no sideways scrolling. On the phone full screen as before.
- **Window "Add sensors" on the computer:** always the same height (900 pixels, at most 92 % of the window), however many entries it shows: search, filters and buttons stay in place, only the list scrolls. On the phone full screen as before.
- **User of a code explained:** the hint of the field "Home Assistant user" when adding a code now says what it does: it links the code with a user of Home Assistant; when that user switches without a code (for example in this panel), the log names the same person. Without a user the code stands on its own, for example for guests or connected systems.
- Pictures of the manual: the configuration with the new symbols and the chapter "Codes per person" made again. The script that makes the pictures smaller now also compares the average deviation: until now a light grey on large areas could turn slightly pink (each pixel only a little off, so the check of the largest deviation let it through).

### Removed

- **Main code:** until now an alarm system had, besides the codes per person, a main code that belonged to nobody (set when adding the alarm system, in the options dialog of Home Assistant or, since 1.89.0, in the panel). It could do nothing a code per person cannot do, because a code per person does not need a user: "Home Assistant user" simply stays empty, for example for guests or connected systems. So there are only codes per person now. **Anyone who uses the main code keeps typing the same digits:** on the first start after the update it becomes a code per person called "Main code" ("Hauptcode" when Home Assistant runs in German; "Main code 2" if a code already has that name), without a user. The same digits keep working, it is stored as before only as a hash, and the switches "Arming", "Switching modes" and "Acknowledging asks for the code" stay as they were. One visible difference: the log and the attribute "changed by" now name this code ("Main code") when it is typed; until now they named the Home Assistant user who switched, or nobody. You can rename it, link it with a user or remove it in the window "Show codes". A damaged main code (hash or salt missing or unreadable) is dropped. The conversion runs once.
- **Code in the dialogs of Home Assistant:** adding an alarm system under Settings › Devices & services asks only for the name and the mode "Night"; the options dialog no longer has the section "Code". Codes are added in the panel: Configuration › Alarm system › Codes per person, or in the step "Code" of the setup assistant. "Code required to arm" and "Code required to acknowledge" in the options dialog still need a code; without one the dialog says where to add it.
- **Main code in the panel:** its row in the chapter "Codes per person" and in the setup assistant is gone, and so are the commands `set_main_code` and `remove_main_code`. The summary of the chapter "Codes per person" counts the codes ("1 code"); without a code it shows "No codes yet" with the note that the alarm system never asks for a code and that the switches for the code appear with the first code.

### Security

- Removing the last code still switches off "Arming" and "Acknowledging asks for the code"; only complete codes count (a damaged entry no longer counts as a code). The options dialog checks the same. The conversion of the main code never writes the code, hash or salt into the log; new tests and lines of the mutation check cover the conversion, the language of the name, names already taken, damaged values and the removed commands.

## [1.89.0] - 2026-11-25

Everything the options dialog of Home Assistant sets can now also be set in the panel. The re-alarm can be set per mode, a sensor that drops out during the exit delay is no longer passed over in silence, and "Bypass when arming" applies only to open sensors.

### Added

- **Main code in the panel:** under Configuration › Alarm system, chapter "Codes per person", the main code can be set, changed and removed. Without a main code its row shows "Set main code", with a main code two round buttons to change and remove it (like in the table of codes). The window is the same as for "Add code", with only the two code fields (eye, warning for simple codes). The same rules as in the options dialog: 4 to 8 digits, never the same code as a code per person; the current main code is not needed. It is saved at once and only as a hash; never shown, never in the log, never in an answer to the panel. Removing asks first and says when no code remains afterwards; then "Arming" and "Acknowledging asks for the code" switch off (as when removing the last code per person).
- **"Arming asks for the code" in the panel:** the switch is now also in the chapter "Codes per person" (part of the draft of the page). It applies everywhere, also in the panel, and also to switching modes.
- **Re-alarm per mode:** in the chapter "After an alarm" the switch "Settings per mode" (like for the times, off by default) gives the enabled modes and "Always active" their own tab, each with its own re-alarm (on or off, at most 1 to 10 times). The value of the trigger of the running alarm applies; an alarm of an "Always active" sensor takes "Always active". Off: one re-alarm for all, as until now. Saved with "Save" of the page, part of the backup (checked strictly: only the four triggers, only on/off and 1 to 10).
- **All code settings in the setup assistant:** the step "Code" also has the row of the main code (set, change, remove) and, as soon as there is a code, the switches "Arming", "Switching modes" and "Acknowledging asks for the code" ("Next" saves them).

### Changed

- **Chapter "Codes per person" more compact:** the switches for the code ("Arming", "Switching modes" and "Acknowledging asks for the code") appear only with a code; without a code one line says that the alarm system never asks for a code (until now three locked switches). "Switching modes asks for the code" appears only while "Arming asks for the code" is off: otherwise every switch asks for the code anyway, and the switch would have no effect.
- The button "Open options" next to the main code is gone. The options dialog of Home Assistant stays and sets the same.
- When a code is added or the last one removed, the switches follow the state of the alarm system instead of staying as an unsaved change.
- **Setup assistant as a window on the computer:** it covers the whole panel, nothing of the panel shows behind it; on a wide screen it is centered like the panel (at most 1680 pixels wide). On the phone it fills the screen as before. Messages of the panel (for example an error while saving) appear above it and above its footer.
- The hint of the message "Arming not possible" names unreachable sensors too (since 1.87.0 they block arming as well).
- **"Bypass when arming" only for open sensors:** until now it also let an unreachable sensor arm despite "Must be reachable when arming", exactly the same as switching that off, so the same thing was set in two places. Now "Must be reachable when arming" alone decides about unreachable sensors, "Bypass" only about open ones. **Stricter than before:** a sensor with both "Bypass" and "Must be reachable when arming" now prevents arming when it does not answer (the message "Arming not possible" offers "Arm anyway"); nothing is converted. In the settings of a sensor the switch is indented directly under "Must be closed when arming" and appears only while that is on (otherwise it has no effect: a sensor that may be open stays watched); motion sensors no longer have it. In the presets it shows "–" where it has no effect. Panel, card and the entity "Ready to arm" calculate the same.
- **Logo of the README:** "Alarmageddon" in one line directly under the shield, in the orange of the shield; the lettering is drawn as paths, so GitHub no longer shows it in a fallback font. The heading "Alarmageddon" below the logo is gone (the logo carries the name).

### Fixed

- **Sensor drops out during the exit delay:** until now the alarm system became armed silently: no message, no log entry, and if the sensor came back open afterwards, only a log entry, no alarm. Now a sensor of the mode that drops out during the exit delay and is not back when the alarm system becomes armed is reported like a failure while armed (message "Sensor unreachable while armed"; with "Failure counts as alarm" the alarm). If it was closed when it dropped out and comes back open after arming, it counts as opened after 2 seconds (alarm). A sensor that comes back during the exit delay changes nothing; sensors that were already unreachable before arming (allowed or "Arm anyway") are not reported again; disarming or a new attempt during the exit delay forgets the dropouts.
- **Settings of a sensor on the computer scrolled away with the list:** the sheet beside the table was meant to stay put, but its column was only as high as the sheet itself, so the settings of a sensor far down the list were out of view. Now it stays beside the table header while the list scrolls, and its settings scroll on their own.
- An invalid number of re-alarms showed the range "0 to 3600" instead of "1 to 10".
- The setup assistant (step "Sensors") named "may be open" as an example of a setting per sensor; since 1.87.0 it is called "Must be closed when arming".
- Pictures of the README and the manual: small areas of colour could turn grey when the pictures were made smaller (the green dot "All in order" of the HealthCheck services). The script now picks the method with the smallest deviation for every picture and keeps a picture lossless when every method deviates visibly; all pictures were made again.

### Security

- The new commands `set_main_code` and `remove_main_code` are for administrators only, work under the same lock as the codes per person (an identical code per person added at the same time does not get through) and never return a code, hash or salt. Checked by the test that searches every answer and store of the integration for secrets, and by new lines of the mutation check.

## [1.88.0] - 2026-11-24

### Added

- **"Switching modes asks for the code" per alarm system:** since 1.87.0 switching between "Home", "Away" and "Night" while armed or during the exit delay asks for the code. The new switch under Configuration › Alarm system (next to "Acknowledging asks for the code", and in the options dialog of Home Assistant under "Behaviour") turns that off. On by default, also for existing alarm systems; a damaged stored value leaves it on. Off: switching asks for the code only if arming does ("Code required to arm"), as up to 1.86.x. Only has an effect with a code; disarming always asks for the code. Part of the backup.
- The alarm entity has the attribute `code_mode_required` (the effective value).

### Changed

- The dashboard card asks for the code when switching modes only if the alarm system requires it (attribute `code_mode_required`).

## [1.87.0] - 2026-11-24

Not released; included in 1.88.0.

Result of a full code review of the alarm logic (2026-11-24). Every finding was first reproduced by a test against 1.86.2; the tests now guard the fixes.

**Please note two changes of behaviour:** a door, window or motion sensor that does not answer now prevents arming (switch "Must be reachable when arming" off for a sensor or a sensor type if you do not want that), and switching between modes while armed asks for the code (Apple Home: set the code in the HomeKit Bridge configuration).

### Added

- **"Must be reachable when arming":** a new option per sensor and per sensor type. A sensor that does not answer when arming (unavailable, unknown, missing) prevents arming like an open one; with "Bypass when arming" the alarm system arms and watches the sensor as soon as it responds. On by default for doors, windows and motion sensors; existing installations get it once with this update (presets and old backups), switching it off afterwards stays off. The message "Arming not possible", the error in the panel, "Ready for" in the overview, the dashboard card and the setup assistant name the sensors that are not reachable; the entities "Ready to arm" turn off and carry the new attribute `unreachable_sensors`.
- **Another sensor during an alarm:** while the alarm system is still in the alarm state, another sensor is recorded in the log and reported by the new message "Another sensor during an alarm" (on and critical by default, at most once per sensor every 5 minutes). Until now it left no trace.
- **Re-alarm:** under Configuration › Alarm system › "After an alarm". Once the alarm actions have run through, another sensor starts them again, at most 1 to 10 times per alarm (default 3). Off by default. Disarming returns the devices to their state before the first alarm. Part of the backup.
- **Wrong codes in the log and a message on a lockout:** every wrong code is recorded (never the code itself), and the new message "Codes locked after wrong entries" (on by default, not critical) reports a lockout with its duration.
- **Diagnostics:** the diagnostics of Home Assistant (Settings › Devices & services › Alarmageddon, menu of the alarm system, "Download diagnostics") contain the settings and the state of the alarm system, without codes, hashes or salts.

### Changed

- **Sensor options read the same way for every sensor:** "May be open when arming" is now shown as its opposite, "Must be closed when arming" (stored as before). Motion sensors no longer show it: they may report motion while you leave. Together with "Must be reachable when arming" and "Bypass when arming" in the settings of each sensor and in the presets per sensor type.
- **Lockout after wrong codes grows:** five wrong codes lock the codes for 1 minute, every further lockout for 2, 4, 8 and then 15 minutes, until a right code is entered. Counter and lockout now survive saving in the panel and a restart.
- **Mode change while armed asks for the code:** switching between "Home", "Away" and "Night" while armed or during the exit delay needs the code, also when arming from "disarmed" works without one (a mode change can take motion sensors out of the watch). Routines and the buttons of the message "Arming not possible" need no code. With a code in the HomeKit Bridge configuration, Apple Home switches as before.
- **Fewer messages from a flapping sensor:** "Sensor unreachable while armed" goes out at most once per sensor every 10 minutes; the log still records every dropout.
- The hint of "Acknowledging asks for the code" now says that it applies to the dashboard cards and the action `alarmageddon.acknowledge`, and that administrators acknowledge in the panel without a code.
- The service "Acknowledge" is registered when the integration starts, not with the alarm entity (Home Assistant Quality Scale "action-setup"); the platforms set `PARALLEL_UPDATES` ("parallel-updates"). The own store of the state is written with a flush to disk.

### Fixed

- **Acknowledge and a new alarm at once:** if a sensor triggered right after acknowledging, the end of the old alarm could switch off the siren of the new one, or disarming afterwards left the siren on. The devices of the new alarm are now handed over: the siren stays on, and disarming returns everything to the state before the first alarm.
- **Pre-alarm and alarm sound on the same speaker:** with a slow speaker, putting the speaker back after the pre-alarm of the entry delay could arrive after the alarm sound had started (alarm sound stopped or at the volume from before). The speaker is now handed over to the alarm.
- **Closed, unreachable, open again:** a sensor that was closed, dropped out while it was watched and came back open (radio interference, tampering) was never counted. It now counts as opened after 2 seconds; open only for a moment when it reconnects does not count. A sensor that dropped out before arming and comes back open is recorded in the log.
- **A sensor that opened while saving was lost:** every save in the panel reloads the alarm system; a sensor that opened, closed or dropped out in that moment is now evaluated right after the reload.
- **Sound "until disarmed" after a restart:** after a restart of Home Assistant in the middle of an alarm, a sound that runs until disarming did not start again if the flow was already further. It now starts again, exactly once.
- **Delays after a restart:** a remaining entry or exit delay could be longer than set if the clock was wrong at the start (a computer without a real-time clock after a power loss). It is now limited to the set delay.
- **"Ready to arm" followed only open sensors:** a sensor that became unreachable did not change the entity until it opened or closed.

### Security

- Lockout after wrong codes grows up to 15 minutes, survives saving and restarting, and every wrong code is logged; a lockout is reported by push.
- Switching the mode while armed needs the code.
- The diagnostics never contain codes, hashes or salts (covered by the test that checks every answer and store of the integration for secrets).

## [1.86.2] - 2026-11-23

### Fixed

- **Marks of the self-test never sit on the wrong card:** the marks on the cards of the actions rely on the position of the step. If you moved, duplicated, deleted or reordered actions in the draft, a mark could sit on another card until the next check. Now the marks of a list are hidden as soon as its order differs from the saved state, and come back after saving and the check that follows (or when the order matches again). Other lists keep their marks.

## [1.86.1] - 2026-11-23

### Fixed

- **Marks of the self-test disappear right after saving:** after you fixed a finding and saved the actions, the exclamation mark stayed on the card until the next query of the page (up to a minute), and the status tile of the overview still said "1 problem" and "failure reported". Now the check runs at once when you save the actions (or the rules of the monitoring), in parallel to reloading the system. Until the result is there, the marked cards show "Checking …" (turning ring); a mark disappears only if the check really no longer finds the finding. The marks, the self-test window and the status tile follow the new state, and a moment later the tile is updated once more (the life sign after a fixed finding goes out in the background).

## [1.86.0] - 2026-11-23

### Added

- **Self-test findings on the actions:** if the self-test finds a problem with an action (an entity is missing or not reachable, a service, speaker or recipient is gone), the card of the action now carries a **big red exclamation mark** at its corner, a red frame and a line with the finding; a tap on the line opens exactly that finding in the self-test window. Findings outside the alarm flow are orange. A group shows the number of findings of its actions and marks the cards inside; the tab of a mode with findings carries an exclamation mark as well. After "Check now" or the next check the marks follow the new state. This makes it much faster to fix a problem: you see at once where the missing or unreachable entity is used.

## [1.85.0] - 2026-11-23

### Added

- **Move or copy an action:** every action has a new round button (sheet with arrow) between "Duplicate" and "Delete"; "Duplicate" stays. It opens a window with the tabs of the modes (with "Settings per mode") and a tree of all phases of the flow; the chosen phase unfolds and shows its actions with insertion points, so you choose the **exact place**. Only places where the action is allowed are shown (like when dragging), also inside a group. **Move** takes the action away from its place, **Copy** leaves it there; both only change the draft. Afterwards the page **jumps to the action** (also in another mode), highlights it briefly, and a message names the target and offers **Undo** while nothing else has been changed. The message now stands above the footer of the page, so it no longer hides the buttons there.

## [1.84.0] - 2026-11-23

### Changed

- **Colour stripe at the frame, not at each card:** under Configuration › Notifications the coloured stripe (fault messages red, maintenance messages orange) now sits at the left edge of the frame around the cards, no longer at each single message.

## [1.83.0] - 2026-11-23

### Fixed

- **The wand animation is no longer cut off by a change of tab:** switching tabs rebuilds the page, and the running wand (and the red alarm circle) stopped. Now it carries on at the point where it was, with the comets still running at the same time.
- **Text in the state pills of the routine preview stays inside the pill:** a long name ("Entry delay", "Exit delay") ran over the edge of its pill. The pills are now as wide as their text.
- **"Don't show again" in the setup wizard now removes the wand:** the button with the wand in the header stayed after "Don't show again". It is gone now, like after "Finish"; you can still start the wizard by hand under Configuration › Alarm system › Setup wizard. "Show again tomorrow" keeps the button as before.

### Changed

- **"Report to HealthCheck" is always visible in the action selection:** without a HealthCheck service it stands there greyed out and cannot be chosen, with a short orange note ("No service set up: Configuration › Alarm system › HealthCheck"), so you can see that the action exists. As soon as a service is set up it is chosen like before.
- **Maintenance messages in a frame:** under Configuration › Notifications the maintenance messages stand in the same frame as the fault messages.
- **Window "Accent colour" is as wide as the list windows** (services, sounds, backups) on the computer.
- **Symbol on "Start over":** under Configuration › Alarm system › Setup wizard the button "Start over" now carries a symbol like "Continue".

## [1.82.0] - 2026-11-22

Includes the changes from 1.81.0, 1.80.0 and 1.79.1.

### Added

- **Red circle after an alarm:** after a real alarm (one that the log records) a red circle with an alarm sign appears in the header, next to the pencil, around it the same comet with the same flash as the wizard wand (red, without wand). With the wizard button both are visible and the comets start and flash at exactly the same moment. The circle belongs to the whole alarm system (saved on the server) and stays until someone taps it (log › Alarms opens with that alarm unfolded) or opens the alarm in the log by hand. It appears at once when an alarm starts. Alarms from earlier versions count as seen.
- **Mark an alarm as read or unread:** in the opened alarm of the log a button next to "Delete alarm" switches between "Mark as unread" and "Mark as read" (label and icon change). An alarm marked unread brings the red circle back as a reminder; unread alarms carry a fat, slowly pulsing red dot before their title.
- **Clean-up when an alarm system is deleted:** every system now also takes the remembered last changes of its sensors with it (only those no other system uses). With the last system the shared histories go too: the log of the HealthCheck services, the maintenance state, the sensor statistics and the reception history. Backups, settings and your own sounds stay, so nothing is lost after a reinstall. **Leftovers of systems deleted elsewhere:** 5 minutes after every start of Home Assistant and then daily, the integration also cleans up what a deleted system left behind (its stores and remembered sensor changes), also if the system was removed in Home Assistant itself and not in the panel. Every system that still exists counts, even a disabled one; backups, settings and your own sounds are never touched.
- **Filter "Phase" in the actions:** in the footer of the page Configuration › Actions, next to "Copy actions from …", a second selection shows only one phase of the flow (Arming begins, Alarm system armed, Silent alarm, Entry delay running, Alarm starts, Alarm ends, Alarm system disarmed), in the order of the flow; by default it shows all phases. Only the view: the draft, saving and copying always concern the whole flow. Phases that do not exist in a tab (for example arming in "Always active") are not offered.
- **"Report to HealthCheck": repeat and pause life signs (in the alarm flow only):** under "Until the alarm ends" the action has two switches, both **on** for a new action. **"Repeat the report"** sends the report again until the alarm ends, **in the same interval as the life signs of the chosen service**: the interval is shown in the text and cannot be changed here, so nothing has to be adjusted at the provider. **"Pause life signs"** holds back the normal life signs of this service until the alarm ends, so they do not overwrite the report (the failure message of the self-test still goes out). Both end with disarming or acknowledging; the life signs then continue at once. They never run in a test, never in the lists beside the alarm, and never hold up a step or the alarm. After a restart in the middle of an alarm they carry on (one report goes out at once). Actions saved before this version have no switches and behave as before (switches off); the log of the service shows the repeats as "Repeated report".

### Changed

- **"Report to HealthCheck" at the bottom of the list:** in the selection of a new action the step now stands last, after the group, in every list.
- **"Call" in the action "Report to HealthCheck" is plain display:** it no longer looks like a text field (no input surface), the address stands as readable text, and a copy button next to it puts the whole address on the clipboard.

### Removed

- **Button "Open integration in HA"** in the header of the panel.

## [1.81.0] - 2026-11-22

Not released; included in 1.82.0.

## [1.80.0] - 2026-11-22

Not released; included in 1.82.0.

## [1.79.1] - 2026-11-22

Not released; included in 1.82.0.

## [1.79.0] - 2026-11-22

### Removed

- **Setting "Disarming during an alarm" (from 1.78.0):** the vertical slider and its warning are gone again. "Disarm" always ends the alarm and switches the system off, as in Home Assistant and HomeKit. A value saved by 1.78.0 is dropped when the alarm system loads; backups made with 1.78.0 still import (the value is ignored). Nothing else changed compared with 1.77.0.

## [1.78.0] - 2026-11-22

### Added

- **Disarming during an alarm (setting per alarm system):** under Configuration › Alarm system › Times and behaviour a vertical slider (the tab bar with its sliding capsule, upright) chooses what "Disarm" does while an alarm is running. **"Disarming ends the alarm"** (default, as before and as in Home Assistant and HomeKit): the alarm stops and the system switches off. **"Disarming only acknowledges":** the alarm ends, the system stays armed in the same mode, the actions "After acknowledging" run, "When disarming" only on the second disarm; a code is still asked for. The setting applies to the whole alarm system, not per mode, is saved with "Save", and is part of the backup. Existing systems keep the default. An alarm triggered by hand while disarmed always ends disarmed. Whenever "Disarming only acknowledges" is chosen (a deviation from the default), a warning under the slider says that HomeKit and other apps keep showing "Armed" and that a second disarm is needed.

## [1.77.0] - 2026-11-22

### Added

- **Action "Report to HealthCheck":** reporting an alarm to a HealthCheck service is now an action, so it fits the concept of the alarm actions and can be used wherever it makes sense (alarm, after acknowledging, when arming, during the delays, when disarming, silent alarm, also in a group; not in monitoring). It is only offered once a service is set up. You choose a service from a drop-down of the services you set up, and the only part you edit is the **suffix**; for a known service the suggestion is filled in, and "Use suggestion" stands next to it as soon as you change it. A read-only field below shows the whole call (the address of the service with your suffix). A link "Open HealthCheck services" leads to the services without leaving the action. The play button of the card sends the report once (as a test, shown as such in the log of the service, and the self-test reads only). Every action has its own suffix, so you can report something different per alarm type. The call is its own task: it never waits and never holds up the alarm. If the service is deleted later, the card says "Service missing" and the self-test reports it.

### Changed

- **Services no longer have an alarm suffix:** the chapter "On alarm" disappears from the form of a service, and so do the automatic alarm call (a service was called as soon as an alarm system triggered) and the button "Send alarm" in the list and in the head of the log; only "Send failure" and "Send life sign" remain. **An alarm suffix you have set up (1.73.0 to 1.76.x) is dropped: set up an action "Report to HealthCheck" instead.** The text "What are HealthCheck services?" mentions that services can be used in the alarm actions.
- **Preview of a routine (editor and eye):** the states in which the routine does not run now carry a red cross where the executed state has its tick. Button and text stay grey.
- **"Use suggestion":** the button next to a suggestion (failure suffix, dashboard link, action) is now called "Use suggestion", so it is not mistaken for saving.
- **Names without "(optional)":** the name field of an action group and of a backup no longer says "(optional)" or "(freiwillig)"; it is still not required.

## [1.76.2] - 2026-11-22

Not released; included in 1.77.0.

## [1.76.1] - 2026-11-22

### Changed

- **Traffic light in the HealthCheck row:** under Configuration › Alarm system the row of the services now says it positively: a small green dot and "All in order" when no life sign failed, a small red dot and "1 service: last life sign failed" when one did. The text stays plain like the other rows.

### Fixed

- **Long dashboard link in the details of a service:** a long link ran out of the row and under the copy button on the phone. It now wraps inside the row like the other long values.

## [1.76.0] - 2026-11-22

### Added

- **Link to the dashboard of a HealthCheck service (optional):** when you add or edit a service, a new chapter "Dashboard" at the bottom of the form takes a link to the sign-in page or the dashboard of the service. For services Alarmageddon knows, it suggests one (Healthchecks.io, Better Stack and Cronitor: their sign-in page; Uptime Kuma and a self-hosted Healthchecks: the address of your own server), fills it in as long as you have not touched the field, and offers "Use" afterwards; you can replace it with the link straight to your own dashboard or leave it empty. Only when a link is set, the details of the service show a row "Dashboard" with the link (opens in a new window) and a button that copies it. Only http and https links are accepted; the link is part of the backup.

### Changed

- **HealthCheck log: 7 days as a large grid, no dropdown for a single service:** the 7-day chart is now the grid of days and hours of the 30-day chart, only larger (one row per day with its label, square cells, the worst result of each hour); the time line per day is gone. With only one service the name in the head of the details stands without an arrow and without a menu, as there is nothing to switch to.
- **Self-test and HealthCheck are two chapters:** under Configuration › Alarm system the chapter "HealthCheck" is split. "Self-test" (last check, "Check now", "Show problems", the two intervals) and "HealthCheck" (the life signs to external services, "Add service", "Show services") each have their own chapter marker and their own card with their own symbol, built like the others.

## [1.75.3] - 2026-11-22

### Changed

- **Accent colour: only the dot in the row, a slider you can move in the window:** the row under Configuration › Alarm system shows only the chosen colour as a dot with its name (the small preview of switch, button and bar is gone, since it looked like real controls). In the window the bar of the preview is now a slider you can drag or tap; it fills in the chosen colour. Like the rest of the preview it changes nothing and saves nothing. On the phone the button "Change accent colour" is no longer stretched over the whole width: it sits on the left, as large as "Start assistant".

## [1.75.2] - 2026-11-22

### Changed

- **Accent colour: preview in the row and a working preview in the window:** the row under Configuration › Alarm system now shows the chosen colour as a dot (like the logo) with its name and a small preview (switch, button, bar). In the window the preview is a small simulation: tab, switch, tick, mark and button can be tapped and react in the chosen colour; nothing is changed or saved by it.

## [1.75.1] - 2026-11-22

### Changed

- **Accent colour in its own window:** under Configuration › Alarm system the accent colour is now a row like Your own sounds, Codes per person and Backups: an own symbol (a palette, in orange) and the button "Change accent colour". The window shows the ten colours and, below them, a small preview of how the panel will look with the chosen colour (tab, button, switch, round arrow, tick, mark, link and bar); the colour also shows at once in the whole panel behind the window. "Apply" takes the colour into the page, "Cancel" (or the cross) puts the old colour back. Nothing is saved until you save the page: the row carries "Not saved yet" with the orange dot until then.

## [1.75.0] - 2026-11-21

### Added

- **Accent colour per alarm system:** under Configuration › Alarm system, above the setup assistant, you choose the colour of buttons, switches, arrows and marks for this alarm system, from the same ten colours as in Device Panel (Home Assistant, sky blue, ocean blue, turquoise, indigo, pink, orange, red, fir green, graphite). "Home Assistant" follows the colour of your theme. The colour shows at once as a preview and is saved with "Save" of the page. When you add an alarm system you can choose the colour in the same window. It applies everywhere the panel used its blue, and it is part of the backup.

### Changed

- **HealthCheck services, "Log" button:** the button in the list of services has a new symbol, a chart in a box (it used to be a clock with an arrow).
- **HealthCheck services, "Sort by" on the phone:** next to the count there is a selection (Service, Last, Interval, Status) and a button for the direction, like in Device Panel. The row sticks below the title and the search; the sortable column heads of the table remain on the computer.

## [1.74.7] - 2026-11-21

Not released; included in 1.75.0.

## [1.74.6] - 2026-11-21

### Fixed

- **Setup assistant wand, tail and dot:** the tail now really comes out of the dot. The dot is the carrier of the shooting star (it turns around the middle of the button and the tail is part of it), so the tail can no longer run ahead of the dot or lag behind it. The dark edge around the dot is thinner and softer, the dot stays smaller while it travels, and the burst at the end is a thin ring in the colour of the dot.

## [1.74.5] - 2026-11-21

### Added

- **Setup assistant, welcome page:** a logo at the top left, a round badge in a blue-to-violet gradient with the white magic wand (the same wand as the button in the header), so the assistant is recognised again later.

### Changed

- **Setup assistant wand:** the dot now stays visible the whole time: after it has sucked in the stars it travels around the button itself as the head of the shooting star, with the tail behind it (it used to disappear and reappear at the end). The lap takes 1.3 seconds instead of 1 second; a wave takes 3.9 seconds.

## [1.74.4] - 2026-11-21

### Changed

- **Setup assistant wand, comic-style sequence:** everything is set off by the wand, without pauses. The wand swings in a small circle and flicks towards the dot; with the flick the stars glide to the dot and are sucked in, and the dot swells with each star. As soon as the last one is in, the dot races off as a shooting star, goes once around the button, lights up on arrival and bursts in a ring, and at that moment the stars fade back in at their places. A wave takes 3.6 seconds.

## [1.74.3] - 2026-11-21

### Changed

- **Setup assistant wand, new sequence:** first only the wand moves (1.4 s). With its last movement the stars start to wiggle and, at the same moment, the shooting star starts to turn around the button (the dot leaves). The stars wind up and shoot one after another to the comet and merge into it, which glows briefly; the comet speeds up and whizzes once around the button. When it arrives the dot flashes and stays, and the stars reappear one after another, blinking. A wave takes 4.4 seconds.

## [1.74.2] - 2026-11-21

### Changed

- **Setup assistant wand:** wand, stars and shooting star start at the same moment, without a gap: while the wand swings the stars wiggle and the shooting star sets off from the dot, slowly at first and faster and faster (a short acceleration curve) once around the button; when the wand comes to rest the dot flashes briefly and stays.

## [1.74.1] - 2026-11-21

### Changed

- **HealthCheck form:** the title "On alarm (optional)" is now "On alarm"; both suffixes are optional. For a service Alarmageddon recognizes, both are filled in for you (as long as you have not touched them); you can empty them or save without them. Without a failure or alarm suffix the matching test button ("Send failure", "Send alarm") is not shown, in the list and in the head of the log.
- **Setup assistant wand:** as soon as the wand stops moving, the stars start to wiggle and at the same time the shooting star sets off from the dot, slowly at first and faster and faster (a short acceleration curve) once around the button; at the end the dot flashes briefly and stays.

### Fixed

- **Setup assistant, "More features":** after jumping to a window in the configuration and closing it, the last step now stays where you left it (it used to jump back to the top). On the phone "Start assistant" (Configuration › Alarm system) is left-aligned and as wide as "Delete alarm system" below it, not across the whole width.
- **New routine:** the field "Name" was red and an error about the number of characters was shown as soon as the window opened, as if saving had already been tried. The form now starts quiet: the name turns red only after you have touched it, the message appears after the first change in the form, and "Save" stays disabled as long as something is missing. The focus and the position of the window stay as they were.

## [1.74.0] - 2026-11-21

Includes the changes from 1.72.0 and 1.73.0 (neither was released as such).

### Fixed

- **Update from the build published as "1.73.0":** a release under the tag `1.73.0` (without "v") was published by mistake on an intermediate state of that day. The version number was already in use, so Home Assistant did not offer the finished state as an update. 1.74.0 carries the finished state of 1.73.0 under a new number.

## [1.73.0] - 2026-11-21

Not released; included in 1.74.0.

### Added

- **Alarm call for HealthCheck services:** besides the failure suffix (self-test has problems) a service can have an **alarm suffix** (optional). When an alarm system is triggered, Alarmageddon calls the service with it at once (seen within 10 seconds, never held up by the minimum gap), so the service reports "Alarm triggered" instead of "Self-test failed". When the alarm ends, the normal life sign goes out. An alarm has precedence over a self-test failure. Services without an alarm suffix behave as before. A hanging service never holds up an alarm.
- **Second button "Send alarm"** in the list of services and in the head of the log, only for a service with an alarm suffix; the log records the call as its own kind of event.
- **Suggestions with a message in English:** for Cronitor (`?state=fail&message=…`) and Uptime Kuma (`?status=down&msg=…`) the failure suffix and the alarm suffix carry a short message; for Healthchecks.io and Better Stack (the message can only be sent with POST there) `/fail` and, for the alarm, `/2`. The alarm suffix is only suggested ("Use"), never filled in by itself.
- **Setup assistant wand:** it repeats after a pause of 30 seconds and ends with a shooting star around the button, like in Device Panel; the shooting star starts the moment the wand stops moving.

### Changed

- **HealthCheck form in chapters:** Service, On self-test failure, On alarm (optional), Interval, each with a title with a bar before it.
- **Log of HealthCheck services:** the 90-day chart is now a **6-month** chart (more filled in); 90 days is replaced.
- **Action buttons tinted:** "Send life sign" slightly green, "Send failure" slightly orange, "Send alarm" slightly red; pencil and log stay neutral. The cross and the round buttons in the head of the log are the same size and on one line on the iPad.
- **"Use" next to a suggestion** (failure and alarm suffix) is a bold button with a tinted background and a border instead of a faint link, so it is not overlooked.
- **Setup assistant, "More features":** a round arrow in each row jumps straight to the feature (Routines, Codes per person, Your own sounds, HealthCheck): Configuration › Alarm system opens with its window. Closing the window brings you back to the assistant on the same step; nothing is completed on the way. The dashboard card has no jump (it lives in the Home Assistant dashboard).
- **Time range of the sensor view and of the HealthCheck log** (3 hours to 1 year) is a tab bar with a gliding capsule like everywhere else; it used to be a static bar without a capsule, so nothing moved when switching.
- **Add code:** user, name and code are chapters (bold title with a bar before it, like "Add routine"); the setup assistant uses the same window. The focus goes straight into the field "Name" so you can start typing, but the window no longer scrolls down for it (on the iPhone the title used to disappear).
- **Small windows with a name field look the same everywhere:** "Create backup", "Add alarm system", rename and delete carry the field title as a chapter (bold title with a bar before it), like "Add code" and "Upload a sound". The delete window gets the chapter "Confirmation". The focus in these windows no longer scrolls the window.
- **Self-test intervals** (Configuration › Alarm system › HealthCheck): the symbols in front of "Not armed" and "Armed" are green and red, in the same tones as on the card of the alarm system; the text stays neutral.
- **Upload a sound** (window "Your own sounds" and the action step): "Name" and "File" are chapters like in "Add code", with the same font and size.

### Fixed

- **Table corners on the phone:** the sticky head row of the tables in the windows HealthCheck services and Backups covered the rounded corners of the card; the corners are round now. The six buttons of a service fit in the row on the phone.

## [1.72.0] - 2026-11-20

Not released; included in 1.74.0.

### Added

- **Status card with HealthCheck:** once HealthCheck services are set up, the status card on a dashboard shows them next to the self-test, like the status tile of the panel (all OK, failure reported, failed). The status entity carries the numbers as attributes (`healthcheck`, `healthcheck_ok`, `healthcheck_report`, `healthcheck_fail`), never an address.
- **Setup assistant, "More features":** "Your own sounds" is listed too.

### Changed

- **Filters for sensors** (Configuration › Sensors and "Add sensors"): a filter of its own for water sensors; with monitoring on, measurements are filtered by kind, temperature, humidity, brightness and air quality, instead of one filter "Measurements". "Other" holds everything that has no filter of its own (smoke, gas, heat, vibration, tamper, sound, glass break and the like, air pressure). Only the filters for which there are sensors appear.
- **Setup assistant, "More features":** the symbols have the colour of their chapter under Configuration › Alarm system.

## [1.71.0] - 2026-11-20

### Added

- **Button for the setup assistant in the header:** as long as the setup assistant of an alarm system is not finished ("Later", "Don't show again" or not yet started), a round button with a magic wand stands next to the pencil, in every tab. It continues exactly at the step where you stopped (the tooltip names it); with open changes it asks first. Once per loading of the panel, five seconds after it appears, the wand swings briefly. After "Finish" the button is gone; "Start over" stays under Configuration › Alarm system.
- **Setup assistant, two test messages:** the step "Notifications" and "Try it" at the end offer a test for the recipients of alarms and one for the recipients of maintenance notifications (they can differ). Each button is available as soon as its group has a recipient; open changes of the page are saved by themselves, as before.

### Changed

- **Setup assistant on the phone:** "Back" and "Next" share the width of the footer equally.
- **Setup assistant on wide screens:** "Later" at the top and "Next" at the bottom stand at the right edge of the content instead of at the edge of the window.

### Fixed

- **Lists in windows on the phone:** in "Add measurements" of the setup assistant, long names ran into the next row (the rows were squeezed to fit the height of the list). Every row now keeps the height of its content; the measurement rows also have more space and the areas stand out as headings. The same applies to the other lists of the same kind ("Add sensors", the choice of devices and sensors in rules and routines).

## [1.70.0] - 2026-11-20

### Changed

- **Setup assistant, step "Monitoring":** the measurements no longer appear all at once as buttons (with many sensors a very long list that pushed the rules far down). The list starts empty; "Add measurements" opens a window like "Add sensors" with a search and filters (temperature, humidity, brightness, air quality, other; only those that exist), where you tick the measurements you want. The chosen ones stand in a list of fixed height with their current value, a search, the same filters and a bin to remove one. Adding and removing apply at once, as before.
- **Setup assistant, "Done":** "If you want more" is now "More features", a list for information instead of tiles that looked clickable: routines, codes per person, HealthCheck and the dashboard card, each with where to find it. Below it "Open configuration" finishes the assistant like "Finish" and opens Configuration › Alarm system.
- **Setup assistant, test message in the step "Notifications":** the hint no longer says "(saves this step first)". The button saves open changes of the page by itself, as before, so nothing needs to be saved separately.

### Fixed

- **Setup assistant:** whoever chose "Later" at the step "Monitoring" landed at "Done" the next day instead of at "Monitoring", because the step was hidden while the measurements were still loading. It now continues exactly there.

## [1.69.0] - 2026-11-20

### Added

- **Setup assistant:** a new alarm system opens a setup assistant by itself, once, the first time the panel shows it (added in the panel or under Settings › Devices & services). It asks only for the essentials and explains on the way: **Modes** (Home, Away, Night, and smoke, water and gas always active), **Sensors** (all suitable sensors of Home Assistant with filters and search), **Assignment and entry** (the sensor table of Configuration › Sensors, filled in by sensor type: doors and windows in every mode, motion only when away, smoke, water and gas always; the entry door, the time to leave and the time to disarm), **Code** (optional; with your own user filled in), **Notifications** (recipients of alarm and of maintenance notifications, a switch per notification, a test message), **Alarm actions** (the editor of Configuration › Actions with "Siren 3 minutes" and "Alarm sound" to add quickly) and **Monitoring** (only when there are suitable measuring sensors). "Done" sums everything up with "Change" per step, a test of the alarm actions, a test message and "Ready to arm" per mode.
  - Every step is saved with "Next", through the same saving as the tabs of the configuration. On the computer a step list on the left shows what is done; on the phone a progress bar.
  - "Later" asks "Show again tomorrow" (the next day it opens exactly at the step where you stopped) or "Don't show again".
  - A new chapter "Setup assistant" under Configuration › Alarm system, just before "Delete alarm system", shows where it stands and starts it again, at that step or from the start, with everything that is set up preselected.
  - Alarm systems that existed before this update and alarm systems restored from a backup do not get it by themselves. Its state is not part of backups and is removed with the alarm system.

### Changed

- **Adding an alarm system in the panel** now opens the setup assistant of the new alarm system (before: Configuration › Sensors). "Later" leads there as before.
- **Configuration › Notifications, new design:** every notification under "Fault messages" and "Maintenance messages" is a card like the fixed notifications under Configuration › Actions: switch, symbol in the colour of its chapter (fault messages red, maintenance messages orange, switched off grey), title, a short summary (to whom, critical, the own settings such as "below 20 % · after 3 checks"), play (test message) and pencil. The pencil opens a window with all settings of the notification: "Send the message", recipients, delivery (critical with volume, "stays in Home Assistant") and the own settings of the notification. Numbers are uniform: label on the left, field and unit on the right in one line, the hint below. "Apply" takes the changes over to the page; saved is as before only with "Save" at the bottom. A changed card shows "Not saved yet" with the orange dot, as everywhere in the panel; "Cancel", X and Escape ask before discarding changes made in the window. On the computer the cards stand in two columns, on the phone in one. "Settings per mode" stays at the top of "Fault messages".
- **Messages of the HealthCheck services:** now one maintenance message "HealthCheck service not answering" under Configuration › Notifications › Maintenance messages, set up like "Self-test": switch, recipients (default: the maintenance recipients), critical with volume, "stays in Home Assistant", test message, plus "Message after … failed attempts" (1 to 10, default 2) and "Message when it answers again" (on by default; same recipients, never critical, replaces the message "not answering"). The texts are fixed; the chapter "HealthCheck services" with its own texts and tap target is gone. Settings from 1.68.0 are taken over (on/off, recipients, critical, volume, "stays in Home Assistant", the number and on/off of "answers again").
- **Log of the HealthCheck services:** the header shows the round buttons of the list instead of "Edit": "Send failure", "Send life sign" and the pencil, with the same symbols and in the same order. After sending, the log reloads with the new call.

## [1.68.0] - 2026-11-19

### Added

- **Log of the HealthCheck services:** a new round button "Log" as the first button in every row of the HealthCheck services opens the log of that service, built like the sensor view. At the top the name as a dropdown to switch between the services (each with the colour of its state and since when), the state and "Edit". Three tiles: **History**, **Response time** and **Service**; the period runs from 3 hours to 1 year.
  - **History:** up to 1 day a "heartbeat" with one bar per call or section (height: response time, colour: life sign, failure reported, failed, test; grey where there is no data because Home Assistant was off) and a band below that shows the state without a break. 7 days show a time line per day, 30 days a grid of days and hours like motion sensors, 90 days and 1 year a grid of months and days (one cell per day, grey for a gap of more than 30 minutes) with the number of days with a failure, a failure report or a gap. Figures: successful in percent, life signs, failed, failures reported, mean response time.
  - **Response time:** a line with the zones fast (up to 300 ms), slow and very slow (over 1 s) and a dashed red mark for every failed call; figures now, on average, slowest call, without answer.
  - **Service:** name, recognized service, the full ping URL, failure suffix, call on failure, interval, state, last call and since when the log records, each with a copy button.
  - **Lists "Events" and "All calls":** events are failed (consecutive failures as one event with their number), failure reported because of the self-test (with the number of problems), test, OK again and the first life sign after a start; all calls show result, response time and trigger. Both follow exactly the period chosen above, and the number on the tab is the number of the list. Single calls are kept for 24 hours; from 7 days on the list says that it shows the last 24 hours. Search and sorting by every column.
  - Kept: single calls 24 hours, hourly values 30 days, daily values and events one year (at most 1000 events per service); usually about 60 KB per service at a 5-minute interval, at most about 160 KB. Written at most 10 minutes after a call and when Home Assistant stops. The log never contains the URL, is not part of backups and is removed with the service. It starts with this update.
- **Status tile with the HealthCheck services:** once services are set up, the self-test row at the bottom of the status tile is split in the middle, without making the tile taller: on the left the self-test, on the right the services, each with a coloured symbol (green all OK, orange failure reported, red failed); a tap opens the self-test or the list of services. Without services the tile stays as before.
- **Messages of the HealthCheck services:** a new chapter "HealthCheck services" under Configuration › Notifications, always shown: "Message after … failed calls" (1 to 10 in a row, default 2; every automatic call counts (interval, after saving, change of the self-test), never the test button) and the messages "Service is not answering" (once per outage, also across a restart) and "Service answers again" (only after "not answering" went out). Each is set up like the fixed messages in the Actions tab: switch, test message, own title and text with {name}, {host}, {reason}, {count} and {since} (never the URL), recipients (default: the maintenance recipients), critical with volume, "stays in Home Assistant" and the target of a tap (default: the list of the services).

### Changed

- **Low battery only after several checks:** the message "Low battery" goes out only when the battery is below the threshold at several checks of the maintenance in a row ("Message after … checks", 1 to 10, default 3; maintenance checks every 15 minutes, so at least 30 minutes by default). A value above the threshold starts again. A single wrong value of a device, such as "Battery 1 %" for a battery at 61 %, no longer sends a message. The status entity and the overview still show the current value at once.
- **Self-test message:** a failed life sign of a HealthCheck service no longer goes out via the message "Self-test" (it has its own messages now); it stays a problem of the self-test and counts in the status tile.
- **Window of the HealthCheck services:** the column of the buttons is wider, so that all five round buttons keep their full size on the computer.
- **What is in a backup?** names the log of the HealthCheck services among what is not included.

### Fixed

- **Sensor view, battery and signal:** the column "Change" of the list showed decimals with a point in German ("+0.8 %"); it now uses the notation of the language ("+0,8 %").

## [1.67.0] - 2026-11-19

### Added

- **Self-test every few minutes:** "Self-test every" under Configuration › Alarm system › HealthCheck now takes minutes or hours for both intervals (not armed, armed), from 5 minutes to 24 hours, for example every 5 minutes while an alarm system is armed. The defaults stay 6 hours and 1 hour; intervals saved in hours are taken over. Alarmageddon now looks every minute whether a check is due (before every 5 minutes).
- **What are HealthCheck services?** The window of the services has an unfolding explanation below the list, like the self-test: what these services do, how the failure suffix works and how to set up a check, with Healthchecks.io, Cronitor, Better Stack and Uptime Kuma as examples.

### Changed

- **Window titles with the symbol of their chapter:** Routines, Your own sounds, Codes per person, HealthCheck services, Self-test, Checked and Backups, and their forms, show the same tinted symbol in the title as their row under Configuration › Alarm system, a little larger.
- **Self-test intervals one below the other:** "Not armed" and "Armed" stand below the text on the computer too, as on the phone, each with its field and unit.
- **Forms as wide as the other windows:** adding or editing a HealthCheck service or a code and creating or restoring a backup use the standard width of the windows on the computer (before narrower than the list behind them). Questions such as "Remove?" stay narrow; on the phone everything stays full screen.

### Fixed

- **Sensor view, "since" in the tile "History":** after a restart of Home Assistant it showed the time of the restart ("ok since 13:23", "clear since 13:23"), because Home Assistant resets the time of the last change then. Now it shows the last real change between open and closed (for motion the end of the last motion, for smoke, water and similar the end of the last alert), for all kinds of sensors. "Unavailable" and "unknown" in between (restart, lost connection) no longer count. If the sensor is unreachable, the time is the start of the outage, also across a restart. If no real change is known (a smoke detector that never went off), only the state is shown, without a time.

## [1.66.1] - 2026-11-19

### Changed

- **The same buttons in every list window:** Codes per person, Your own sounds and Backups now have round buttons per row like routines and the HealthCheck services; on the phone the buttons of the backups get a row of their own below name and date. The "Close" button of the backups window is white like in every other window.
- **Codes per person:** the column "Code" is gone. It only showed "••••••"; a code is stored as a hash and can never be shown.
- **Sensor table (Configuration › Sensors):** a round pencil at the end of each row opens the settings of the sensor (before: an arrow), on the computer the round bin next to it removes the sensor. On the phone only the pencil is shown, as before without the bin.

### Fixed

- **Sensor view, number of events:** the number on the tab "Events" always counts the events of the period chosen above, the same as the list. With more than 300 events in the period it showed 300 (the length of the list); now it shows the real number, and the note below the list says "The newest 300 of N events in this period are shown".

## [1.66.0] - 2026-11-19

### Added

- **Self-test: shorter interval while armed.** Besides the interval for "not armed" (default every 6 hours), the self-test has a second one that applies as long as an alarm system is not disarmed (exit delay, armed, entry delay, alarm): default every hour. Both can be set from 1 to 24 hours under Configuration › Alarm system › HealthCheck. The window of the self-test names the interval that applies. If the self-test finds a problem, the HealthCheck services get the failure call at once, so they keep one interval.
- **Self-test: list of everything checked.** A round arrow in the self-test window (in "No problems found", or below the problems) opens a list of everything the last check looked at: every entity with its name (sensors of the alarm systems and of the monitoring, devices in the actions, speakers, devices that trigger routines), every action and every recipient, grouped, green when in order, with search. "Close" closes only the list.
- **Backup: "What is in a backup?"** An info row above the backup card opens a list of what a backup contains and what it does not: codes, the log (alarms, events, alarm recordings), sensor history, states and results are not included; the backup of Home Assistant itself saves everything.
- **HealthCheck: a name for every service.** Each service now has a name (required, up to 60 characters), shown first in the list with the URL shortened below it (in full in the tooltip and the form). Services from 1.65.0 are named after the host of their URL until you change the name.

### Changed

- **HealthCheck list:** round buttons as in routines and sounds; on the phone they get a row of their own below the entry. "Close" stands next to "Add service" on the right, as in all windows with a list. The list is sorted by name.
- **Self-test window:** "Close" and "Check now" stand next to each other on the right, as in all windows.
- **Chapters under Configuration › Alarm system:** the icons of Routines, Codes per person, Your own sounds, the HealthCheck services and Backup each have their own light colour, so the chapters stand apart. Only the icon changes; an empty chapter stays grey, and the self-test keeps its colour by result.
- **Notification of a failed life sign:** names the service by its name and host (never the URL).
- **Timing of the life signs:** a life sign goes out at most 10 seconds after its interval has passed. A life sign postponed after a change of the self-test is dropped when the regular one goes out first, so there are never two calls in a row.

### Fixed

- **Battery forecast in the sensor list.** Some sensors showed "–" in the column "Forecast" although the sensor view showed a forecast (for example "~16 months" with "1 year"). Two causes: the forecast only covered the sensors of the zones and "always active", so measured values of the monitoring and sensors only in the list never got one; and it only used the history of the recorder, which Home Assistant keeps for 10 days by default, so a battery that had not changed for weeks or rose slightly at the end got no forecast. The list now covers all its sensors and calculates like the sensor view with "1 year", from the long-term statistics since the last battery change.

## [1.65.0] - 2026-11-18

Includes the changes from 1.64.0.

### Added

- **Self-test.** Alarmageddon now checks itself regularly: are all devices, speakers, actions (services), recipients and custom sounds that the actions, the monitoring rules, the routines and the notifications use still there and reachable, do the sensors of the alarm systems still exist, and is there an address for the speakers? During operation it also records steps that failed or did not answer, notifications that did not go out, parts that did not start, a failed automatic backup and life signs to the HealthCheck services that did not go out. A device that a step switches (siren, switch, speaker) counts as soon as it has been unreachable for five minutes; unreachable sensors are still reported by the maintenance messages (no double message). The self-test only reads: it never switches anything, plays no sound and sends no test message, and it never holds up an alarm.
  - **When:** a few minutes after Home Assistant starts, shortly after every save, every 6 hours (adjustable from 1 to 24 hours under Configuration › Alarm system › HealthCheck) and with "Check now".
  - **Where:** the status tile of the overview always shows a row with the last check; problems count towards "N need attention". A click opens a window with every problem, grouped by alarm system: what is wrong, where (with "Open", which jumps there), what it means, possible causes and how to fix it. Each alarm system gets a new entity "Self-test" (problem, diagnostic), the status entity and the dashboard card count the problems, and Home Assistant shows them under Repairs (one message per alarm system and one for all of them).
  - **Notification:** new maintenance message "Self-test", switchable and adjustable like the others (recipients, critical, in Home Assistant); each problem is reported once, again only when it comes back after it was fixed.
  - **Clearing:** a setup problem disappears by itself once it is fixed. A problem during operation disappears as soon as the same call works again (in an alarm or a test), or with "Done" in the window.
- **HealthCheck: life signs to external services.** New chapter under Configuration › Alarm system, for all alarm systems: the self-test (last check, "Check now", "Show problems", interval) and up to five services such as Healthchecks.io, Cronitor, Better Stack or Uptime Kuma that Alarmageddon calls regularly. If Home Assistant fails or loses its internet connection, the life signs stop and the service alerts you, independently of Home Assistant.
  - **Generic:** each entry has a ping URL (http or https), an optional failure suffix and an interval from 1 minute to 24 hours (number and unit, or a quick choice). As long as the self-test has problems, Alarmageddon calls the URL with the failure suffix instead ("/…" extends the path, "?…" or "&…" sets parameters); without a suffix only the life sign goes out. A change of the self-test is reported at once, at most once a minute per service.
  - **Suggestions, never a choice made for you:** for well-known services (Healthchecks.io, Better Stack, Cronitor, Uptime Kuma) the form recognizes the URL and suggests the failure suffix. It is only filled in while you have not touched the field; otherwise the suggestion stands next to it with "Use". A preview shows the exact failure call.
  - **List in a window** like sounds, routines and codes: a table with search and sorting (URL, last, interval, status), per row "Send failure" and "Send life sign" as a test, edit and remove. The row in the chapter shows how many services are set up and whether a life sign failed.
  - **Security:** the ping URL is shown in full in the panel and stored in backups (it is your setting); the log, notifications and self-test problems only name the host. A life sign waits at most 10 seconds and never holds anything up. A life sign that does not go out becomes a self-test problem ("Open" leads to the list); it does not count as a failure for the next life sign.
- **Sensor view: tabs "Events" and "Rules" for every sensor of the monitoring.** Measured values and yes/no sensors that appear in a monitoring rule show two tabs below the chart. "Rules" lists the monitoring rules with this sensor (all alarm systems) with the condition in words and the state "Active", "Off" or "Outside". Both lists can be searched and sorted by every column. The arrow of a rule opens it under Configuration › Actions › Monitoring, unfolded and briefly marked; unsaved changes in another alarm system are asked about first.

### Changed

- **Every limit is visible in the chart.** Until now a limit far from the values was left out without notice (a fridge at 5 °C showed no line for a limit of 14 °C); now the chart always reaches up to it.

### Fixed

- **Hint of the chapter "Maintenance messages".** It still named updates, which Alarmageddon has no longer checked since 0.27.0; it now names the self-test.

## [1.64.0] - 2026-11-18

Not released; included in 1.65.0.

### Added

- **Codes per person: "Add code" directly on the page.** Like routines and your own sounds, the row shows "Add code" on the left and "Show codes" on the right. It opens the same window as "Add code" in the list; with 20 codes it is disabled.
- **Add alarm system: copy the entity ID.** A button right next to the alarm entity (for example `alarm_control_panel.garage`) copies it to the clipboard, with a check mark as feedback. It is the same button as in the sensor view, where values could already be copied.

### Changed

- **Every "Show …" button has its own icon.** Routines keep the list, your own sounds the speaker, codes get a key and backups an archive box; until now routines, codes and backups had the same list icon. The plus of "Add …" stays the same everywhere.
- **The rows "Routines", "Your own sounds" and "Codes per person" are built the same.** On the phone both buttons of a row are equally wide when they fit next to each other.
- **Chapter "Backup" like the others.** At the top "Last backup" with "Create backup" and "Show backups" next to each other in one row, below it the automatic backup; the hint stands above the card. Until now the two buttons were in two rows.
- **German says "Backup" throughout.** The German panel mixed "Sicherung" and "Backup" until now; it now says "Backup" everywhere, also in the windows, hints, error messages and when deleting an alarm system. English is unchanged.
- **The mode tabs look the same everywhere.** In the Sensors, Notifications and Alarm system tabs, and in the Actions tab without monitoring, the tabs of the modes now look like those of the Actions tab with monitoring: icons in the dark red of the alarm zone ("Monitoring" orange), the selected tab with a red border, the text neutral instead of blue.

### Fixed

- **Sensor view: the value of a monitoring event in the format of the language.** German showed "9.2 °C" instead of "9,2 °C".

## [1.63.0] - 2026-11-17

### Added

- **Play button on every fixed message.** The cards "Armed", "Silent alarm", "Entry delay", "Disarmed" and the closing message have a play button before the pencil: it sends a test message with the values of the card, unsaved ones too. When the message is switched off, it is disabled.
- **The closing message can be switched off.** Its switch now sits on the card like with the other fixed messages; in the window it is called "Send the message". Off: when the alarm ends, no message goes out, and the alarm message stays on the phone. Until now "Alarm ended" always went out.
- **Codes per person: edit a code.** The pencil opens the same window as "Add code", with name and user filled in. Left empty, the code fields keep the current code; a new code replaces it. The same rules apply as when adding (no code, name or user of another person).
- **Codes per person: an eye in the code fields** shows the code you are typing and hides it again. Saved codes cannot be shown: only a hash is stored.
- **Codes per person: a warning for codes that are easy to guess.** Red and bold with a warning sign below the code fields: sequences (1234, 2468), only one digit (0000), repeated patterns (1212, 1122), three equal digits in a row, mirrored numbers (1221), lines on the keypad (2580), years (1987) and dates (24121990); while typing fewer than 4 digits "Too short". Saving stays possible; codes with fewer than 4 or more than 8 digits are refused as before.

### Changed

- **Every play button behaves the same.** When pressed it turns red and becomes a stop button, everywhere in the panel: test a step, "Test" at the bottom, fixed messages, test in the window of a message, sound preview, your own sounds, monitoring step, test message in the Notifications tab. Until now the sound preview turned blue, the monitoring test stayed a play button, and the test messages showed nothing at all. A test message is already on its way once sent: its button stays red until the server has answered, at least 1.5 seconds; there, stop only ends the display.
- **The closing message is built like the other fixed messages.** "Message: closing message", below it the recipients, critical and "own text", the same bell icon. The window no longer has a second switch "own message": title and text are shown right away, left empty the standard text applies. Existing settings stay as they are.
- **"Messages" is now called "Fault messages".** Since 1.62.0 the chapter in the Notifications tab only holds "Arming not possible" and "Sensor unreachable while armed"; "Maintenance messages" follows below.
- **Your own sounds: a button "Upload" for the file.** Instead of the browser's field ("Choose File", on the iPhone with an empty square before the name) there is a button in the panel's style with an upload icon, the file name next to it. The button at the bottom is called "Save".
- **Windows "Routines", "Your own sounds", "Backups" and "Codes per person": title and search field stay at the top while scrolling.** The list runs underneath, the distance from the search field to the list always stays the same. Until now the search field scrolled away and was cut in half at the top edge on the phone.
- **Codes per person in a window.** The page keeps the summary with "Show codes", the main code and "Acknowledging asks for the code". The window (full screen on the phone) shows a table with name, user and code, sortable by name and user, with a search field that stays at the top; the code appears only as "••••••". "Add code" sits in the footer, pencil and bin in every row. Below 360 pixels width the code column is left out.
- **"Monitoring" tab: the switch "Settings per mode" is shown here too.** Until now an empty space kept its place. The tab row sits at the same place in every tab; switching it in the "Monitoring" tab keeps you there.
- **Action group: "Repeat until disarmed" stands out more.** How the group repeats is shown in its header slightly larger and bold.
- **Adding an alarm system in Home Assistant: a name that is taken is refused like in the panel.** Upper and lower case and double spaces no longer make a different name ("haus" next to "Haus" was possible); the dialog shows the error at the name instead of ending.
- **The main code can no longer be the same as a person's code.** In the options of the integration a new main code that belongs to a person is refused; "changed by" would otherwise stay empty. Adding a person's code already refused the main code.
- **Saving the zones keeps the zone of a mode that is missing in the request.** The panel always sends all modes; only other callers were affected.
- **Dashboard card: less work on every state change in the house.** The card looks up the entities of its alarm system only when the entity registry changes.
- **A button that sends something takes no second press until the answer has arrived.** "Save" when adding or editing a code, "Save" for a backup, "Restore" and renaming your own sound. A double click sent everything twice until now (two identical backups, a second import).
- **Fewer requests after a lost connection.** The panel tries again every 5 seconds, with one request. Until now every failed request planned its own retry: after an hour without connection around 120 ran side by side, and they all reached Home Assistant at the same moment when the connection returned.
- **Error messages of number fields name the right unit.** Reminder of a monitoring rule in hours, the "Wait" step of monitoring in minutes or seconds (up to 60 minutes or 3600 seconds), the number of automatic backups as a number. Until now every message said "seconds", for the wait step "from 0 to 60".
- **The device selection of routines and monitoring loads with the three dots** like everywhere else in the panel, instead of the text "Loading devices ...".
- **Screen readers name the number fields in the Alarm system tab by their title** ("Exit delay") instead of the internal key ("exit_delay").

### Fixed

- **Phone: rows "Routines" and "Your own sounds" in the Alarm system tab.** The buttons squeezed the summary to zero width, the text ran word by word under the buttons ("3 Ro…", also with "Changes not saved yet"). On the phone the buttons now sit below the text.
- **Phone: play and pencil of the fixed messages** sit below the text like with the steps; next to it there was too little room for "Message: closing message".
- **Notifications tab: the note about the new place of the messages stuck** to the card above and to the next chapter. It now has room.
- **A damaged routine no longer stops the alarm system from loading.** Until now only some errors were caught; a trigger that was not readable left the whole alarm system unloaded. The other routines run.
- **A damaged history of the reception or of the sensor statistics no longer stops the recording.** Until now nothing was recorded until Home Assistant restarted, and the sensor view showed an error for every sensor.
- **Restoring a backup into a new alarm system whose setup failed** no longer stops with an error halfway.
- **Backups created or deleted at the same time no longer lose a change** (automatic backup and the panel).
- **Two sounds uploaded at the same time** can no longer get the same name or exceed the limit.
- **Double click on "Save" when adding a code created the code twice** (the same person with the same code twice). Adding, editing and removing codes now run one after another for each alarm system; editing and removing at the same time no longer bring back a removed code.
- **Sensor view, "Device" tab: "Always active" only where it applies.** It was shown for every alarm system whose sensor type has "Always active" as preset, also when the sensor did not belong to that alarm system or "Always active" was switched off there. The view now counts like the list of the overview.
- **Keyboard after dragging over the boxes in the Sensors tab:** the first Space or Enter on a box did nothing.

## [1.62.0] - 2026-11-17

### Added

- **Fixed messages in the Actions tab.** "Armed", "Disarmed", "Entry delay" and "Silent alarm" now sit as a fixed element at their point in the flow, like the closing message under "Alarm ends": always there, with a switch to turn them on and off and a pencil for the settings. They apply per alarm system and, with "Settings per mode", per mode; the "Always active" tab only has "Silent alarm". The standard recipients from the notifications are preselected, and each message can have its own recipients.
- **Own title and text for these messages.** In the window of the message: title and text with placeholders, among them the new {person} (who armed or disarmed) and {delay} (the time of the entry delay), with a preview. Left empty, the previous standard text applies. As before, critical with volume and "keep in Home Assistant"; new are the tap target and a test message with the values from the window.
- **New chapter "On a silent alarm" with its own actions.** Before the chapter "On an alarm". When a sensor with the option "Silent alarm" responds, the message goes out and the actions below it run: arming tone, switch a device, wait, scene, custom action, also in a group. There is never an alarm, so there is no siren and no alarm message either. They run at most once per sensor and minute, for the mode the alarm system is armed in; for always-active sensors the list in the "Always active" tab applies. An alarm, a test and a running entry or exit delay have priority; an alarm or disarming ends them at once. Devices are not restored.
- **Preview of a routine.** In the "Routines" window every row has an eye. It shows the routine the way the editor shows it at the very bottom (trigger, check of the state, action), read-only, in the same window and full screen on the phone. "Close" leads back to the list (the search stays), "Edit" opens the editor.
- **A group shows that it repeats.** To the left of the actions of a group, a thin dashed arc leads from the last step back to the first.

### Changed

- **The four messages are no longer in the Notifications tab.** A note there names the new place. Your previous settings still apply: as long as an alarm system has not saved anything of its own for a mode, it sends these messages exactly as before the update (on/off, critical, volume, own recipients, also the values per mode). The Actions tab shows this state. Only what you save there applies to this alarm system and this mode.
- **"Recipients" is now called "Standard recipients".** The chapter in the Notifications tab; the messages in the Actions tab use the same name.
- **"Copy actions from …" takes the fixed messages and the actions on a silent alarm along.** From a mode to "Always active" and back only the message "Silent alarm".
- **The backup contains the fixed messages and the actions on a silent alarm.** An older backup can be restored as before; its alarm systems then send according to the shared settings.

### Fixed

- **Window of a message on the phone: the select field "Tap target" stuck out over the edge.** In German it was wider than its card (in the window of the closing message and of the alarm message). It now stays inside the card.

## [1.61.0] - 2026-11-17

### Changed

- **Times look the same everywhere.** From 60 seconds on a time is shown in minutes and seconds, from one hour with hours; parts that are zero are left out ("45 s", "1 min 30 s", "2 min", "1 h 5 min"). Before, the same time could read "120 s" on one card and "2 min" on the next, and an hour of group time read "60 min". It applies to the cards of the actions (wait, tone length, "undo after", group), the quick-pick buttons in the editor, the delays, the summary of the monitoring rules (hold time, reminder, formerly "30 Min." and "2 Std." in German), the routines, the length of an uploaded sound, the timeline of an alarm and the push message "Alarm in 2 min" during the entry delay. Input fields keep counting in seconds.

## [1.60.0] - 2026-11-17

### Added

- **"Undo after a time" in an action group as well.** The option of "Switch device" (for example a socket with a siren: on, off after 2 minutes) did not exist in a group. Now it exists there as everywhere. In a group only one pending switch-back counts per device, and every round starts the time anew: if the round is longer than the time, the device switches back after the time in every round. If it is shorter, the device only switches back once no round switches it any more, so after the last round. Disarming, acknowledging and "Silence alarm sound" switch back at once as before. The window of the step says so inside a group.
- **Search field in the windows "Routines", "Your own sounds" and "Backups".** A search field stands above each list. It finds everything the row shows (name, trigger and effect in words, tags such as "Bypasses the code", length and size of a sound, date and alarm systems of a backup), for routines also the entity IDs of the devices, for example "lock.haustuer". Several words must all occur, upper and lower case do not matter. The buttons of a found row work as usual.
- **Filter "Automatic only" for the backups.** Next to the search field; it shows only the automatic backups and can be combined with the search.

### Changed

- **The overview no longer stops Home Assistant.** On newer versions of Home Assistant (measured on 2026.10.4 and 2026.11.1) all of Home Assistant stood still on every request of the overview: about 1.4 seconds on a real installation with 151 sensors, when the panel opens and every 30 seconds after that. Cause: Alarmageddon read a field of the device registry twice per sensor that Home Assistant only keeps there as a deprecated bridge, and every access to it costs several milliseconds. With monitoring switched on every temperature and humidity of the house counted as well, which is why it became noticeable with the measurements. Now the new field is read, and signal and hardware only once per device. In the test with 151 sensors the request drops from about 250 to about 6 milliseconds. The same hit the recording of the signal once a minute.
- **The response for the overview is smaller.** It only lists the sensors of the alarm systems. The list of all matching sensors of the house is fetched only when you open "Add sensors" (briefly with the loading indicator there). In a house with 400 devices that is about 14 kB instead of 475 kB, every time the overview opens and every 30 seconds after that.
- **Changing measurements no longer rebuild the list all the time.** Since 1.58.0 the panel takes over new states four times a second; every change of any matching sensor of the house then rebuilt the whole sensor list. Now only sensors that are shown count. States (door open, motion, alarm) still appear at once; measurements, battery and signal are collected and redrawn at most every 2 seconds. Measured with 20 measurements and 10 changes per second, the list is rebuilt 4 times instead of 40 times in 10 seconds.
- **Tested against a current version of Home Assistant.** The tests only ran against 2026.2.3 so far; the defects of this version could not be seen there. Now they also run against 2026.10.4, and a test fails as soon as Home Assistant reports a deprecated use by Alarmageddon.

### Fixed

- **The setting "Undo after a time" was lost when a step was dragged into a group.** It was dropped without any notice: the device would have stayed on until someone disarms. It is now kept.
- **Sensor view of a measurement: "Battery" and "Signal" only showed "The history could not be loaded".** The server rejected both tabs for every measurement sensor (for example a temperature sensor). They now show the history as for door and window sensors.
- **A backup with an unknown entry is rejected as a whole again on newer versions of Home Assistant.** There an unknown entry in the settings per mode or in the actions was silently left out and the rest was imported. Nothing of it was stored; the rule "a backup with an invalid value is rejected" now holds with every version again.
- **No deprecated interfaces of Home Assistant any more.** Renaming an alarm system and the preview of the entity ID used functions that Home Assistant removes in 2027 (a warning in the log so far).

## [1.59.0] - 2026-11-17

Includes the changes from 1.58.0.

### Added

- **Action group.** A new element under Configuration › Actions: a group repeats its actions in their order, for example "light on, wait 2 seconds, light off, wait 2 seconds" as a flashing light, or a siren in a rhythm. You choose for how long: a **number** of rounds (1 to 100), a **duration** (1 to 3600 seconds) or **until disarmed** (only in the flow of the alarm; ends with disarming, acknowledging or "Silence alarm sound"). The group is a frame with a header in the colour of its area (red for the alarm, light red when armed, orange for the delays, green after acknowledging and when disarming); inside, the actions are the same cards as everywhere. Actions get into the group with the plus or by dragging, and out again the same way; with the keyboard an action moves into a group, through it and out of it with the arrow keys. The group exists in all lists of the actions (not in the monitoring rules), each with the actions that are possible there; a group has at most 10 actions, which count towards the limit of 40 per list.
- **"Wait until the action has finished" for the group as well.** As for the other actions: off (default) the group runs alongside and the following actions start at once, on the flow waits for its end. A group "until disarmed" cannot be waited for.
- **A question when a group moves to another area.** When you drag a group, for example, from the alarm to arming, a window names the actions that do not exist there (such as push notification or alarm sound) and removes them only after you confirm; "until disarmed" becomes a number of rounds there. "Cancel" leaves the group where and as it is.
- **As safe as the other alarm actions.** Every action in the group is under the same limits (a device that does not answer is skipped after 10 seconds, a failure never stops the others). Every round takes at least 1 second, so that a group without "Wait" does not cause a flood of switching commands and notifications. With "duration" a round only starts if it still fits into the time completely: the group never runs longer than set and never ends in the middle of a round (the light does not stay on). After a restart of Home Assistant in the middle of an alarm a group "until disarmed" starts again; a group that is waited for goes on with the remaining rounds or the remaining time. A device with "Undo" returns to its previous state when disarming, also when disarming happens in the middle of a round.

### Changed

- **The recording of an alarm has a hard limit.** Actions and notifications used to be added to the timeline always. From 600 entries on only state changes and the end are added: a group that sends a notification every round until disarmed can no longer make the recording grow without end. The actions of a group appear on the timeline only for the first round.

## [1.58.0] - 2026-11-17

Not released; included in 1.59.0.

Result of a full code review (logic, stability, speed) and requests for the interface.

### Added

- **"Upload sound" directly on the page Alarm system.** The chapter "Your own sounds" has the button "Upload sound" next to "Show sounds" (a normal button, not blue); it opens the window with the form right away. When you upload a sound in the editor of a step, a subtle orange note below the selection says: "Uploaded and selected for this step. The step is not saved yet." The sound itself is stored at once; only the step is still open.
- **"Add routine" directly on the page Alarm system.** The chapter "Routines" has the button "Add routine" next to "Show routines" (not blue); it opens the editor right away. A new or changed routine carries the orange mark "Not saved yet" in the list, and the summary on the page says "Changes not saved yet" until you save the page.
- **Own storage for the state of the alarm system.** Every change (armed, delay, alarm, disarmed) is written at once. Home Assistant itself stores states only every 15 minutes and on a clean shutdown: after a crash or power loss the system used to come back with a state up to 15 minutes old (for example disarmed although it was armed). At startup the newer of the two states wins; the storage is removed together with the system.

### Changed

- **The overview loads faster.** The 15 files of the panel were fetched one after the other, each only after the previous one; now the browser loads all of them at once (measured with 120 ms delay per request: 2.7 s before, 1.0 s now until the overview is ready; on a local network 0.4 s before, 0.27 s now). The response with the data lists the measurement sensors of the house only when a system has monitoring switched on, and the first response after a restart waits at most 1.5 seconds for the history behind "Last change" (the rest follows).
- **States appear in the panel at once.** The panel took over the state of Home Assistant only every 5 seconds: an alarm or an open sensor showed up to 5 seconds late, and after arming the loading indicator kept spinning for up to 4 seconds. It now checks every 250 ms whether there is a new state.
- **New icon for "Show backups":** a list, as for "Show routines". The previous icon (arrow with an eye) read as "create a backup" or "restore".
- **The tab row under Configuration › Actions stays at the same height when switching to "Monitoring".** The place of the switch "Settings per mode" stays empty there instead of the row jumping up.
- **Restart in the middle of an alarm without a stored run:** the alarm actions start from the beginning instead of staying silent (when in doubt, sound the alarm). An alarm silenced with "Silence alarm sound" stays silent after a restart. A test or the actions after acknowledging are no longer resumed as an alarm run after a restart.
- **Less work per sensor event.** The check for "Always active" and the status entity searched all sensors and the registry on every event of a sensor; an alarm sound was built separately for every speaker. Both now happen once.

### Fixed

- **Alarm without siren after a restart.** When the entry delay ran out during a restart of Home Assistant, the system did change to "alarm", but alarm actions, push message, log and recording stayed out: they were not listening yet at that moment. The alarm now begins as soon as all parts are ready.
- **Damaged stored data made the system "unavailable".** An unreadable point in time or a wrong type in the stored state aborted loading. Every value is now checked on its own; what cannot be read is skipped and the state is kept.
- **The mode the system is armed in could be switched off.** In the dialog "Configure" of the integration and when restoring a backup: the system was disarmed afterwards without any message. Both are now refused, with the note to disarm first.
- **Sensor view over 7 and 30 days froze after the clock change in autumn.** On the day with 25 hours the calculation of the day rows ran forever ("Invalid string length") as long as that day was within the period, so for up to 30 days.
- **Adding or deleting a system got stuck in the panel** while a long task was running in Home Assistant (for example an automation with a delay): the command waited for all tasks of Home Assistant instead of only its own.
- **The message "Entry delay" named the time of the mode,** also when the triggering sensor has its own delay. It now names the time that is really running.
- **Monitoring: the step "Wait" ended its waiting time from a foreign thread.** That is not allowed in Home Assistant and could delay or lose the following steps.
- **Recording of an alarm: writing was postponed again and again during many events.** It is now written at the latest 2 seconds after the first event.

### Security

- **The lock after five wrong codes could be bypassed with simultaneous attempts.** Checking a code takes a moment; attempts arriving during that time were all checked before the counter rose. Codes are now checked strictly one after the other.

## [1.57.0] - 2026-11-17

### Added

- **Test button on every step of a monitoring rule.** Each step card of a rule ("Outside the limits" and "Back to normal") has a play button in first place, like the alarm actions. It runs only this step once, also when the rule is not saved yet: a push message goes out with the title "Test: ..." and the current values of the rule in the placeholders, a device step switches the device. "Wait" has nothing to test and its button is locked. While a test runs the buttons are locked; afterwards a message says "Step tested." or why the test failed (for example a device that does not answer, after at most 10 seconds). A test never triggers the siren or the alarm, and only administrators can run it.

## [1.56.0] - 2026-11-16

Not released; included in 1.57.0.

### Changed

- **Your own sounds open in their own window.** On the Plant page, the chapter "Your own sounds" shows only a summary ("1 own sound") and a button "Show sounds". The list (play, rename, delete) and the upload form are in the window (full screen on the phone), like the routines. With no sound yet, a card with a centred button "Upload sound" invites you to add one, otherwise the button sits in the footer. Changes are still saved at once. On the phone the buttons of a sound stand under its name, so the name has room.
- **The upload form stays inside its card** in a narrow window (the fields no longer reach past the edge).

## [1.55.1] - 2026-11-16

Not released; included in 1.56.0.

### Changed

- **The button "Back up" is now "Create backup".** "Back up" suggested that it saves the settings of the page. The button, the window "Create backup" and the hints now say plainly that a backup copy is created (message: "Backup created.").
- **New icon for "Show backups".** The restore arrow now carries an eye in its centre, so the button reads as "look at the backups" and not as "restore".
- **"Export" and "Import" moved into the footer of the window "Show backups".** They no longer sit on the page next to "Create backup"; the hint on the page says where they are. The hint is shorter and separates your own backups (up to 10) from the automatic ones, which do not count towards that limit. "Create backup" is a plain button now (not blue, with a plus instead of a check mark), so it does not look like "Save". On the phone the three footer buttons (Export, Import, Close) stay in one row.

## [1.55.0] - 2026-11-16

### Changed

- **Routines and the backup list open in their own window.** On the Plant page, routines show only a summary ("3 routines · 3 active") and a button "Show routines"; backups show "Last backup: date, name" and a button "Show backups". The list and the editor of a new routine are in the window (full screen on the phone). The overview of the routines looks as before; a new routine is created in the window; with no routine yet, a card with a centred button invites you to add one, otherwise the button sits in the footer. Changes to routines stay a draft and are saved with "Save" of the page. The buttons for backup settings, "Back up now", "Export" and "Import" stay on the page. The scroll area of the backup list (from seven rows) now lives in the window.
- **Automatic backup is saved with the page.** Switch, number of backups and interval are part of the page draft like every other setting: orange dot, "1 change", "Cancel" discards them, an invalid number blocks "Save". Before, changing the number saved at once.
- **Same buttons for rules and routines.** The rule cards of the monitoring and the routine rows use the round 44 px buttons (edit, copy, delete) in the same order as the actions.
- **Key lines of a monitoring rule larger and bold.** "Triggers" and "Back to normal" stand out in the card.

## [1.54.0] - 2026-11-16

### Added

- **Measured sensors in the panel overview and in the sensor view.** With monitoring switched on, the temperature, humidity and CO2 sensors of the monitoring appear in the overview with their value and unit (instead of a state word). A tap opens the same view as for the other sensors: tab "History" with the course of the values as a clean chart (nice axis in the unit of the sensor, the limits of the rules as dashed lines, the current value as a dot), the key figures (current, average, lowest, highest), the periods 3 hours to 30 days, plus battery, signal and device with the same charts as for the other sensors. Below the chart there are only the events of the monitoring ("Outside the limits", "Back to normal", with value and rule), never the single values. A rule that is running marks the sensor yellow and counts under "Problems". There is a filter "Measurements" in the type selection.
- **Return margin explained with your values.** Below the field the rule editor shows, live while you type: at which values the rule triggers, from which value it is back to normal, the buffer zone in between (the rule keeps its state there) and the current value of the sensor, as bars in the colours of the monitoring. The card of the rule also names the value from which it is back to normal.

### Changed

- **Backups on the phone scroll from seven rows** (ten on the computer); all rows are equally high there.
- **Cursor at the end of the text.** When you tap a field that already has content, the cursor stands after the last character, not before it (text, numbers and text areas in the whole panel).

## [1.53.0] - 2026-11-16

### Changed

- **Routines: only "Disarmed" needs no confirmation.** The "Safety" card ("I understand this") now appears for every routine, above the states. Every state except "Disarmed" (arming, armed, entry delay, alarm) can only be switched on after the confirmation, for disarming and for arming alike, because a routine in these states could otherwise bypass a code (switching from Home to Away, interrupting an entry delay). A new routine starts with just "Disarmed". Turning the confirmation off drops the other states again. The server checks the same rule for new and changed routines. Routines and backups saved before keep working unchanged; the list shows "Confirmation missing" on them until they are saved again, and changing them needs the confirmation. The texts of the card, the states and the error message were adjusted.
- **Monitoring: the rule you edited stays open.** After tapping the pencil and coming back (also after "Cancel"), the card is expanded.

### Added

- **Monitoring: volume for critical notifications.** With "Critical notification" switched on, the push step shows a volume slider (default 100 %), like the alarm notifications.
- **Groundwork for measured sensors in the panel (server).** The sensor view command now also serves the value history of temperature, humidity and CO2 sensors that the monitoring lists, with the events of the monitoring and the limits of the rules; events of the monitoring carry value and unit. The panel uses it from 1.54.0.

## [1.52.1] - 2026-11-16

Not released; included in 1.53.0.

### Changed

- **The tab bar of the actions is no longer tinted; only the icons carry colour.** The track and text stay neutral. The icons of the tabs that can trigger an alarm (Home, Away, Night, Always active) are dark red, the same red as the "Alarm" zone of the flow; the icon of "Monitoring" is orange. Tabs you have not selected are slightly muted; the selected tab gets a fine border in the colour of its group and a full icon. On the phone with five tabs (Night on), "Monitoring" now spans the full width below the others instead of overflowing its cell.

## [1.52.0] - 2026-11-16

### Added

- **Monitoring rules are collapsed by default.** Open the ones you want; "Expand all" / "Collapse all" still opens or closes everything.
- **Filter the log by routine.** In Log › All events there is a new pill "Routines" (everything a routine did or skipped) and, always visible below the pills, a drop-down over the full width to pick one routine by its title; then only the events of that routine show. The drop-down lists all routines with the number of their events.

## [1.51.2] - 2026-11-16

Not released; included in 1.52.0.

### Changed

- **Monitoring rules: the arrow to collapse is at the top right**, away from the switch. The colour of a rule starts at the top left like a sunrise and fades out quickly, so an open rule is only coloured in its upper part.

## [1.51.1] - 2026-11-16

Not released; included in 1.52.0.

### Fixed

- **The tinted tab bar of the actions on the phone.** When the tabs wrap into two columns, only the cell of "Monitoring" is orange and the rest red, instead of an orange gradient running across the other tabs.

## [1.51.0] - 2026-11-16

### Changed

- **The tab bar of the actions is tinted.** The tabs that can trigger an alarm (Home, Away, Night, Always active) sit on a light red track, "Monitoring" on a light orange one, with a soft transition only near the end of "Always active". You see the difference before you choose a tab.

## [1.50.0] - 2026-11-16

Not released; included in 1.51.0.

### Added

- **Monitoring rules can be collapsed and searched.** A round arrow at every rule collapses it to its header (the view only, nothing is saved), "Collapse all / Expand all" does it for all. The search field above filters by the name of the rule and by name and entity ID of the sensors and devices used in it.
- **Preview of the message.** The window of a push step shows the notification as it arrives on the phone, with the placeholders resolved by the current values of the rule's first sensor; it follows every keystroke and shows the default text when yours is empty.
- **A colour for every monitoring rule.** In the rule window, chapter "Appearance": one of ten colours or none; the card of the rule then takes the colour as a soft gradient. Only the look; the colour is part of the backup.
- **The list of backups fits the phone.** There the column "Alarm systems" is dropped and the systems stand under the name.
- **The list of backups is sortable and has its own date column.** Click a column header to sort by backup, date or alarm system; the default is by date, newest first. From ten rows on, the table scrolls on its own and the header stays visible.

## [1.49.0] - 2026-11-16

Not released; included in 1.50.0.

### Added

- **Choose how many automatic backups are kept.** A field next to "Weekly" in Configuration › Alarm system › Backup: 1 to 50, default 5. Your own backups (up to 10) are counted separately.

## [1.48.1] - 2026-11-16

### Added

- **Every rule sits in its own framed card** (header, "Outside the limits" and "Back to normal" together), so it is clear which flows belong together.
- **Placeholders are tappable pills.** Under the title and under the text of a push step each field has its own row of pills ({rule}, {sensor}, {value}, {unit}, {limit}, {since}, {name}); a tap inserts the placeholder at the cursor of that field.

### Changed

- **A rule can only choose measured values from the sensor list** (Configuration › Sensors › Add sensors, filter "Measurements"), not every sensor of Home Assistant.

## [1.48.0] - 2026-11-16

### Added

- **Monitoring: measured values and yes/no sensors, independent of the alarm.** A new area next to Home, Away, Night and Always active, with its own tab under Configuration › Actions › Monitoring. It is switched on under Configuration › Alarm system › Modes (**off by default**). Typical cases: a fridge above 8 °C for 30 minutes, or its door open for 5 minutes. Every rule is a chapter with its flow in the colours of the actions: "Outside the limits" (orange) and "Back to normal" (green). A rule has:
  - a **condition**: measured value above, below or outside limits, device state (door, switch, lock ...), time window, and "alarm system is armed" (in chosen modes), combined with And/Or and groups as in routines;
  - a **duration**: the condition must hold that long before the first flow runs;
  - a **return margin**: a value only counts as normal again this far inside the limit, so a value flapping around the limit does not report again and again;
  - **steps**: push notification (own title and text with `{rule}`, `{sensor}`, `{value}`, `{unit}`, `{limit}`, `{since}`, `{name}`, own recipients, optionally critical), switch device, wait;
  - an optional **reminder** every N hours while it lasts (repeats only the push steps).
- **Measured values in the sensor list.** With monitoring on, "Add sensors" also offers temperature, humidity, CO2 and other measured values (new filter "Measurements"). They stand in the table greyed out: no zone, never always active, no entry delay. The alarm never sees them; the maintenance check (battery, unreachable) covers them. They are part of the backup, like the rules.
- **Safe by design.** A sensor that does not respond never counts: it neither triggers a rule nor ends it, so a radio loss never reports "back to normal". A running rule does not report again after a restart, a reload or when the page is saved. Monitoring runs also while the alarm system is disarmed and never triggers the siren or the alarm; critical events like fire or water stay with "Always active". A device that hangs holds nothing back (each call waits at most 10 seconds), and a failing step never stops the others.

### Changed

- **The titles of the action cards are bold** (same size), so they stand out more.

## [1.47.0] - 2026-11-16

Not released; included in 1.48.0.

### Added

- **Automatic backup.** In Configuration › Alarm system › Backup a switch "Back up automatically" (on by default) and a choice "Daily / Weekly / Monthly" (weekly by default). The integration then stores the configuration of all alarm systems by itself, checked every night at 03:17 and shortly after Home Assistant starts (a missed backup is made up). The last 5 automatic backups are kept, in addition to your 10 own ones; in the list they carry the tag "Automatic". If nothing changed since the last automatic backup, no identical copy is stored, so the five show different states. Like every backup they never contain codes; the setting itself is not part of a backup. A failing automatic backup never disturbs the alarm systems.

### Changed

- **The preview of a routine says it in plain words.** "As soon as this happens" instead of "When the device newly matches", and "Only on a real change: not after a restart and not when a device comes back online".

## [1.46.1] - 2026-11-16

### Fixed

- **The orange dot on the Alarm system tab stayed after saving routines.** The server fills in defaults (for example the modes of "Armed") and orders the values differently, so the saved list no longer looked like the draft. Both sides are now brought into the same form before comparing, so saved routines (also old ones, copied or deleted ones) leave nothing open.
- **The device picker of a routine is no longer far too tall on the phone.** The search field had grown to fill the whole window; it has its normal height again.

### Changed

- **The states in the preview of a routine are tidier.** The pills have the same size and are no longer broken in the middle of a word ("Ausgangsverzö-gerung"); the chosen ones carry a tick. On the phone they stand one below the other and the tile grows downwards, on the computer they fill the row evenly.

## [1.46.0] - 2026-11-16

### Added

- **Armed in chosen modes only.** Under "Armed" the routine has one switch per mode of the alarm system: it then applies only when the alarm system is armed in one of the chosen modes (for example only "Away"). Otherwise it is skipped and the log says so.
- **Duplicate a routine.** A button next to the pencil copies a routine (switched off, with a free name "… (copy)"); the copy counts once you save the page.

### Changed

- **The preview of the flow is calmer and uses the colours of the actions.** Three steps on one line with numbered circles; the cards carry the zone colours of the actions with their gradient (arming light red, disarming dark green). The "No" branch is gone: a note says that in every other state the routine is skipped and the log says so.
- The name of a routine may have up to 45 characters (was 40).

## [1.45.0] - 2026-11-16

### Added

- **Buttons as triggers.** A routine by device can now use a button press: every button of a remote or dimmer (for example a Hue dimmer switch; they are the "event" entities of Home Assistant) with each kind of press (short, long, double ...). In the device picker use the filter "Buttons". A press counts only at the moment it happens, never a restored old one (after reloading an integration the old time comes back and never triggers), and it cannot be combined with "must hold for N seconds".
- **Preview of the flow.** At the end of the routine editor a graphic shows what happens: 1 trigger (with the and/or tree or the times), 2 check (the five alarm states, the chosen ones green), then YES to the action (red with the tag "Bypasses the code" when disarming) and NO to "Skipped, it is in the log". It follows the draft while you edit and is display only.

### Removed

- **The switch "Allow disarming by routine" is gone.** The confirmation "I understand this" in the routine is enough. A routine that disarms now always runs (it was skipped while the switch was off); check your routines that disarm. Stored values and backups of 1.44.0 stay usable.

### Changed

- In the routine editor the trash button of a group sits next to "all (and) / any of them (or)" and the notes below the condition tree have more space.

## [1.44.0] - 2026-11-16

### Added

- **Routines: by time or by device.** In Configuration › Alarm system the chapter "Schedule" becomes "Routines". A routine switches the alarm system (arm Home, Away or Night, or disarm) when its trigger fires. The trigger is a **schedule** (one or more times, each with its own weekdays) or a **device** of Home Assistant, for example a smart lock that locks. Device conditions are "device is state" (lock, switch, light, cover, door or motion sensor, person ...) and "time of day from–to" (also past midnight, with weekdays). They are combined with "all (and)" or "any of them (or)", with one level of groups, as with Magic Push in Device Panel (up to 10 conditions in up to 3 groups), and can be required to hold for N seconds. The device picker searches by name, area and entity ID (the entity ID is never shown) and filters by kind and area.
- **The states in which a routine applies.** Five switches per routine: exit delay, armed, entry delay, during the alarm, disarmed (only the last is on by default). The state of the alarm system at the moment of triggering decides; otherwise the routine is skipped and the log says so ("Routine … skipped: not allowed in this state: …").
- **"Allow disarming by routine"** in Configuration › Alarm system (off by default, like disarming by push action). A routine that disarms bypasses the code: it carries the tag "Bypasses the code", needs the confirmation "I understand this" in the routine, and in an entry delay or alarm it only applies if you choose these states explicitly (with a red warning).

### Changed

- **A routine runs only on a real change.** It runs when its conditions newly come true: not while they stay true, not after a restart of Home Assistant, and not on the return from "unavailable" or "unknown" (a radio outage never switches the alarm system). A routine never runs twice within 10 seconds and never triggers another routine (entities of Alarmageddon are not accepted as triggers). Arming never applies during an entry delay or an alarm.
- **Schedules became routines.** On the first start of this version every schedule is converted into a routine with the trigger "Schedule", the same target and the states exit delay, armed and disarmed (what a schedule did before: never in an entry delay or an alarm). If a schedule disarmed, "Allow disarming by routine" was turned on for that alarm system so it keeps running. Old backups are converted when restored.
- The log names the routine ("Routine: Leaving the house") as the origin of arming and disarming.

## [1.43.5] - 2026-11-15

### Fixed

- **The plus button and its lines in the actions look clean.** The lines are thinner (1.5 px like the ring), all in the blue of the button (the short piece above the closing marker was grey-green), and they meet the ring exactly in the middle at the top and at the bottom: the dashed ring now consists of 12 equal dashes, one of them lies right at the top and right at the bottom, so there is no gap where the line arrives.

## [1.43.4] - 2026-11-15

### Changed

- **The lines to the plus button have the colour of the button.** In the actions the short lines above and below a plus button are no longer coloured like the zone but have the blue of the button, and they meet it exactly in the middle at the top and at the bottom.

## [1.43.3] - 2026-11-15

### Changed

- **Tabs of the sensor window on the tablet and the computer: symbol above label and value.** The four tabs now look like on the phone (symbol on top, centred), with label and value in two lines below, so nothing gets lost where there is room. Only the phone keeps the short form.

## [1.43.2] - 2026-11-15

### Fixed

- **The chosen file is kept when the name of a new sound is taken.** The name is checked before uploading (capitals and extra spaces do not count). If it is taken, the form stays as it is, the file remains chosen ("Chosen: …") and you only change the name. The same holds after any other error of the upload.

### Changed

- **The fixed block "Closing message" is coloured like the actions after acknowledging.** It carries the same light green gradient and connecting line as the steps of its zone.
- **Tabs of the sensor window on the phone: symbol plus short text.** Each tab shows its symbol with a short text below: "History" and "Device" with the word, "Battery" and "Signal" with the value (for example "72 %" and "-58 dBm"). Nothing is cut off any more. On the computer and the tablet nothing changes.

## [1.43.1] - 2026-11-15

### Changed

- **All symbol tiles on the page "Alarm system" are equally big.** The symbols of the modes, of the main code, of the codes per person and of your own sounds (the sound-file symbol) are now the same size (36 px, the symbol inside 20 px), a little bigger than before, and the same on all pages with such tiles (for example the options of a sensor).

### Fixed

- **File choice for your own sounds on the iPhone, second attempt.** The file dialog still offered the photo library and video recording. The list of allowed files now consists of plain endings only (".wav", ".mp3", ".flac") and no longer names "audio/*", which the iPhone also treats as a request for media. M4A and OGG files are not named on purpose (the iPhone treats M4A as video); if the iPhone greys them out, choose "All files" in the file dialog or tell us.
- **The two tabs of the log are equally wide.** "Alarms" and "All events" share the bar exactly, also on the phone, instead of the right one being wider.

## [1.43.0] - 2026-11-15

### Changed

- **MP3, OGG, FLAC and M4A no longer need the program ffmpeg.** Alarmageddon now converts these formats with PyAV, which Home Assistant brings along for the integration "stream" (it contains the FFmpeg libraries). So uploading works on any installation with the default configuration, without installing anything. The conversion runs in a separate process with a fixed format, a time limit and the same limits as before (30 seconds, 8 MB), so a damaged file can at most stop that process, never Home Assistant. If PyAV cannot be used, the program ffmpeg is the fallback as before; only without both, the upload form offers WAV only.

## [1.42.0] - 2026-11-15

### Added

- **Signal strength of Thread devices.** Devices that talk over Thread (Matter) now show their signal strength like Bluetooth devices: a value in the list and the tab "Signal" with the history, nothing about routers or technology. Home Assistant shows this value nowhere; Alarmageddon reads it from the neighbour table of the device (the strongest neighbour counts, for an end device that is its parent), ignores invalid values, and shows no value (but keeps the tab) while Matter cannot reach the device. The history is recorded like the one of Bluetooth devices. Matter devices on Wi-Fi have no such table and stay with their signal sensor. If your Matter server does not provide the table, the signal stays empty as before.

## [1.41.0] - 2026-11-15

### Added

- **Signal strength of Bluetooth and ZHA devices.** Devices that report their signal only inside Home Assistant (Bluetooth devices, ZHA) now show a value and a history, even without a signal sensor. You see just the value (dBm or LQI) in the list and the tab "Signal" with the history, nothing about receivers or technology. With several Bluetooth adapters or proxies the **strongest** receiver counts; the value does not jump back and forth between two almost equally strong ones (the previous receiver stays unless another is more than 2 dB stronger; only receivers that heard the device recently count; invalid values such as 0 dBm are ignored). The value follows the median of the last minutes. The panel records the history itself (every minute for monitored devices that are alive: 5-minute blocks for a day, hours for 31 days), because Home Assistant does not store these values. A device that is not heard right now keeps the tab and shows "–". Devices with a signal sensor work as before.

### Changed

- **"Actions" instead of "steps" for your own sounds.** In Configuration › System › Your own sounds the usage reads "used in 1 action" or "used in 3 actions" (and the same in the question before deleting), with the correct singular and plural instead of "step(s)".

## [1.40.0] - 2026-11-15

### Added

- **Zone colours in the actions.** Each of the six zones has its own colour, so you see at a glance where a step belongs: exit delay light orange, entry delay dark orange, armed light red, alarm dark red, after acknowledging light green, on disarming dark green. The steps run from the zone colour to neutral, the connecting line carries the colour, and a small pill on every step names the zone in words (so it also works without telling colours apart). Light and dark theme, desktop and phone; the pill text keeps a contrast of at least 3:1.
- **A sound-file symbol for your own sounds.** Every sound in Configuration › System › Your own sounds has a small file symbol with a waveform in front. The waveform is derived from the sound, so every sound looks different, and the bars move while the sound plays.

### Changed

- **Play button of your own sounds** (Configuration › System › Your own sounds): while a sound plays, the button is red and pulses, exactly like the stop button of a tested step, and turns normal again when the sound ends or is stopped. The "Test" button at the bottom of the actions page already behaved this way; a test now covers it.

### Fixed

- **File choice for your own sounds on the iPhone.** The file dialog no longer offers the photo library and video recording, only files. The list of allowed endings no longer names ".m4a", ".aac" and ".ogg" (the iPhone treats them as video); "audio/*" still covers all audio files.
- **Clear error messages when uploading a sound.** Instead of "The upload failed" the panel now says what is actually wrong: "This is a picture, not a sound" (also for iPhone photos in HEIC), "a document", "a text file", "The file has no sound track", "could not be read as a sound (damaged, or not a supported audio format)", or, when the request does not arrive, "The file could not be sent" with the hint to check the connection and that the file is on the device and not only in the cloud. If Home Assistant answers unexpectedly, the message names the status code and points to the Home Assistant log, where the cause is now written. A file that cannot be read never ends as a server error.
- **Validation by Home Assistant (hassfest).** The integration declares ffmpeg as an optional dependency (`after_dependencies`); without it the validation of 1.39.0 failed. A new test checks every imported integration against the manifest, so this cannot happen again unnoticed.

## [1.39.0] - 2026-11-15

### Added

- **Your own sounds.** Wherever a sound is chosen (alarm tone, pre-alarm, arming tone, disarming tone) the list ends with "Upload your own sound …": give it a name, choose a file, done. The sound is then in the list of every step and every alarm system; a step only refers to it, copying a step never copies the file. In Configuration › System the new chapter "Your own sounds" lists them with play, rename and delete. Formats: WAV always; MP3, OGG, FLAC and M4A when ffmpeg is available in Home Assistant (otherwise the form says so). Limits: 20 sounds, 8 MB per file, 30 seconds, 12 MB in total. Only administrators upload. The format is detected from the content, never from the ending. Own sounds are part of the backup and come back with a restore.
- **A deleted sound never silences an alarm.** The window asks before deleting a sound that is in use and names the number of steps and the alarm systems. Afterwards these steps play the standard sound of their kind (alarm tone, pre-alarm, arming tone, disarming tone) and show "Own sound deleted (standard sound plays)".

### Changed

- **Preview note.** It now reads "Preview plays on this device, not on the real alarm system." instead of naming phone or computer.
- **Tabs of the sensor window** are always equally wide and fill the whole bar, also with only two tabs and on the phone. Text that does not fit is shortened with "…" instead of being cut off.
- **Title of the window "View"** is slightly larger than the chapter titles below it, not bold. The same goes for the titles of other windows.

## [1.38.0] - 2026-11-15

### Added

- **Copy button for every detail of a device.** In the window of a sensor, the tab "Device" shows a small button behind each detail (manufacturer, model, firmware, integration, area, entity). It copies the whole value, also the long entity name that the row cuts off, and shows a check mark. Where the browser does not allow the clipboard (companion app without HTTPS), a fallback is used.

### Changed

- **The tabs of the sensor window look like all other tabs.** "History", "Battery", "Signal" and "Device" at the top are one connected bar with a sliding capsule under the chosen tab, like everywhere else in the panel, instead of single tiles with a blue frame. Size and the two lines (label above, value below) stay.

## [1.37.0] - 2026-11-15

### Added

- **Reverse a device step after a time.** The step "Switch device" has a new optional setting "Reverse after a time": after the set time (1 second to 1 hour) the opposite is done, for example a socket with a siren: on, off after 2 minutes; also open and close, lock and unlock; "Toggle" toggles again. The card of the step shows it ("Turn off after 2 min"). The time is yours alone, it counts from the call and across a reload or a restart of Home Assistant (after a restart only the rest runs; if the time has passed meanwhile, it switches back at once). Disarming, acknowledging and the end of a test switch back at once, so a socket with a siren never stays on longer than the alarm. The opposite call is bounded like every call (10 seconds), a device that does not answer holds nothing up. Steps without an opposite (set position, set temperature, scene, your own service) do not offer it.

## [1.36.1] - 2026-11-15

### Changed

- **More room for the sensors on a tablet.** On a tablet (an iPad in landscape, with or without the sidebar of Home Assistant; panel narrower than 1200 pixels) the overview now scrolls like on the phone: the header and the cards of the alarm system and the status scroll away, only the search and the filters stay at the top, and the gaps stay the same while scrolling. From about 14 inches (panel 1200 pixels and wider) nothing changes: header, cards and filters stay in place.

## [1.36.0] - 2026-11-15

### Added

- **Duplicate a step.** Every step in the actions has a new button with two squares, between "Edit" and "Delete". It creates an identical copy right below the step, in the same list (during the delays, when arming, in the alarm, after acknowledging, when disarming). The copy is independent of the original. Like every change it is a draft until you save. A list holds at most 40 steps; at that number the button is switched off.

## [1.35.5] - 2026-11-15

### Fixed

- **Volume of a tone: the card and the window disagreed.** If a tone step had its own volume for each media player and all of them were the same (for example 80 %), the card in the list still showed the old common value (75 %) that is no longer visible in the window, and saving kept that old value. The card now shows the value that really plays, and when applying the window the equal values become the common volume. Steps saved before this fix show the right value at once.

## [1.35.4] - 2026-11-15

### Fixed

- **A test of a tone ends when the tone is over.** The stop button of a tested step stayed visible until the time window of a test (60 seconds) was over, even if a short tone had ended long before. A test that only plays tones now ends with the tone, and the panel asks every few seconds, so the button disappears by itself. A test with a device action (a light, a siren switch) still stays until the end of the window, so you can see the effect before everything is put back.

### Changed

- **The stop button of a running test is red and pulses,** on the step and at the bottom ("Stop test"). You see at a glance that something is running and where to stop it. With "reduce motion" set on the device, it does not pulse.

## [1.35.3] - 2026-11-14

### Changed

- **The "View" window is wider on the computer** (680 instead of 420 pixels): the choice "Group by" fits in one row and the columns have room. On the phone the window still fills the screen.

## [1.35.2] - 2026-11-14

### Fixed

- **Testing a tone "as long as the delay runs" plays the whole delay.** The test button of a step such as the arming tone (or the pre-alarm) beeped only for a few seconds, because no delay is running during a test. It now plays as long as the delay that is set for the mode (exit delay for the arming tone, entry delay for the pre-alarm), but at most as long as a test lasts (60 seconds). Stop ends it earlier. If no delay is set for the mode, the duration of the step counts, as before.

## [1.35.1] - 2026-11-14

### Changed

- **A clearer symbol for "View":** the button next to the search field (on the phone only the symbol is shown) is an eye with a cogwheel instead of three columns, so it is clear that it opens the settings of the view. The button also has a name for screen readers and a tooltip.

## [1.35.0] - 2026-11-14

### Changed

- **The panel starts on the overview again after 30 minutes away.** Until now it remembered where you were last (a configuration page, a mode of the actions) for ever. Now that only holds for 30 minutes: if you come back later, you land on the overview, with "Sensors" as the page of the configuration. This holds when you open the panel again and when the panel stayed open in the background (phone). Unsaved changes come first: if you were in the middle of editing, the panel stays there. The chosen alarm system, the view of the list and the log filters are kept as before.

## [1.34.4] - 2026-11-14

### Changed

- **"View" looks like the settings:** the sections of the dialog (Display, Group by, Sort by, Columns, Details on the cards, Names) now have the same bold title with the blue bar as the chapters of the configuration, in the same size, instead of small grey capital letters.

## [1.34.3] - 2026-11-14

### Fixed

- **"Deactivated since 08:26" no longer jumps at a restart of Home Assistant.** The time next to the state ("since …", also in the alarm band: "… at …") came from `last_changed` of the entity, and Home Assistant sets that to the time of the restart. The alarm system now keeps the time of its last change of state itself, stored with its state, and shows it in the panel and on the cards. New attribute `state_since` of the alarm entity. If the state changed during the restart (an entry delay ran out), the time of the restart counts, as it should. Stored states from before this version have no time: they show the one from Home Assistant until the next change.

## [1.34.2] - 2026-11-14

Texts no longer assume that everyone uses Apple Home or Sonos.

### Changed

- **Neutral wording:** the texts of the panel and the README name Apple Home only as an example of a connected system ("also in connected systems, for example Apple Home"), and no longer mention Sonos at all: sounds play on "media players", and players that can save their whole playback (source, title, group) use that. The section "Apple HomeKit" of the README stays, as a how-to for those who use it. Nothing changes in the behaviour.

## [1.34.1] - 2026-11-13

The dashboard cards look right in a dark theme, and the README says what to do when a card does not show up.

### Fixed

- **Dark theme on the cards:** the cards did not know that the dashboard is dark, so the alarm band was drawn in the light style. They now follow the theme of Home Assistant.

### Changed

- **README:** the section "Dashboard cards" lists what to do when the card does not appear in the card picker (restart Home Assistant, reload the page or reset the frontend cache of the app, test with YAML).

## [1.34.0] - 2026-11-13

Two dashboard cards: the control tile and the status tile of the side panel, for any dashboard and any user.

### Added

- **Card "Alarmageddon":** the control tile of the side panel as a dashboard card. It shows the state, the modes to arm, "Ready for" and, during an alarm, the alarm band with "Acknowledge" and "Disarm". It looks like the side panel (light and dark, English and German).
- **Card "Alarmageddon status":** the info tile as a card: alarm, sensors that are not reachable and weak batteries, with the names of the sensors.
- **Adding the cards:** both cards appear in the card picker ("Add card" › "Alarmageddon") and are registered by the integration itself, without a resource entry. The card editor offers the alarm system, a name and which parts are shown.
- **Service `alarmageddon.acknowledge`:** silences a running alarm for any user who can use the card, not only for administrators. Without a running alarm it is refused.
- **Setting "Acknowledging needs the code":** in Configuration › Alarm system (and in the Home Assistant options dialog). Off by default; when on, "Acknowledge" asks for a code. Needs a programmed code; it is reset when the code is removed.
- **Status entity per alarm system** (`sensor.<name>_status`): the number of open problems (alarm, unreachable sensors, weak batteries); the attributes name the sensors. The status card reads it.

### Changed

- **Codes on the card:** when a code is programmed, the card asks for it to disarm (and to arm if arming needs the code), exactly like the entity. The code is never kept in the page after the dialog closes.
- **The side panel stays for administrators only.** The cards can be given to any user; they only use the entities and services of Home Assistant.

## [1.33.1] - 2026-11-13

A full code review of everything built recently: one safety fix in the state machine, a more robust start and stop, and tidying that changes nothing for you.

### Removed

- **Leftovers without a function:** five unused constants and one unused method in the integration; unused style rules, three unused texts, a few unused variables and a click branch that nothing triggered in the panel. Nothing changes for you.

### Fixed

- **A pending timer could fire a second time (safety).** When a second sensor tripped during the entry delay, or smoke, water, gas or "Panic" went off during the entry or the exit delay, the alarm started at once, but the timer of the running delay was not cancelled, and "Disarm" did not find it. So after disarming, the old timer could trigger an alarm on a disarmed alarm system, and at the end of an exit delay an alarm that was already running turned silently into "armed". Every change of state now cancels the pending timer. If you acknowledge an alarm that began in the exit delay (the alarm system was never armed), the tile now also shows since when it is armed.
- **A fault in the statistics could have held up the alarm.** The hourly counters of the sensor view and the "last change" of the list were written before the alarm logic ran; if that failed, the alarm logic did not run. Now it always runs, and the fault is written to the log.
- **A failing extra part no longer takes the alarm system with it.** If loading the statistics, the event log or the alarm recordings, starting the alarm actions or starting the maintenance check fails (for example an unreadable file), the alarm system still starts, listens to its sensors and notifies; the fault is written to the log. When unloading, a failure while saving the event log, the recordings or the actions no longer leaves the alarm system without its entity until Home Assistant restarts.
- **Damaged code entries:** a main code without a salt, or a salt that is not hex text, no longer makes arming and disarming fail with every code. The entry is skipped and the other codes keep working.
- **Delete an alarm system:** the state is checked again after the backup was made. If the alarm system was armed or in an alarm in the meantime, it is not deleted.
- **Placeholders in texts:** `{name}`, `{sensor}` and the others are replaced in one pass. Before, a value that itself contained a placeholder (an alarm system named "House {sensor}") was replaced a second time, in the notification and in the preview of the panel.
- **Two alarm systems starting together** could lose a few hourly counters of the sensor view at startup: the second one worked with statistics that were not loaded yet.
- **Steps of the alarm actions** shared one empty default value for "data" and for the targets; every step now has its own (no known effect, changed as a precaution).
- **CSV export of the log:** cells that begin with a tab or a line break are quoted like cells that begin with a formula sign (recommendation of OWASP).
- **Testing an action:** the play button of an action could stay blocked for up to a minute after another test, even if its sound had long ended, because a test kept the alarm actions "running" until its time window ran out. Now a new test ends the running one and starts (the devices of the old test return), so only one test runs at a time and no play button stays blocked. A real alarm is never replaced: during an alarm nothing can be tested.
- **"Take over actions from …"** did nothing when the actions of the two modes were the same and only a detail inside a step differed (for example the volume of one speaker), or when only "When arming", the delays or "When disarming" differed. The comparison looked at the main list, "Alarm ends" and "After" only, and at the actions, not at the settings inside. Now everything is compared, including all lists and the details of every step.
- **Deleting the last alarm system** shows the empty page at once. Before, the panel waited up to 30 seconds with the loading indicator and the already deleted alarm system, as if it were reloading.
- **The alarm system selection in the header** (with several alarm systems) is no longer redrawn on every refresh, so an open dropdown does not fold shut every 30 seconds.
- **Recipients for alarms and maintenance** are checked like the lists per kind and per step: only valid names of notify services (`notify.` and letters, digits, underscore). Invalid entries drop out; there is no upper limit, so no recipient is ever lost silently.
- **Tests:** new tests for the pending timers (`tests/test_stale_timers.py`), the bookkeeping, the start and the stop, damaged codes, the delete race, the placeholders and the panel; the mutation check has new lines for each of these safeguards.

### Security

- **A typed code never stays in a closed dialog.** The code fields of "Add code" and of the dialog for arming and disarming are emptied as soon as the dialog closes, however it closes. Before, the typed code stayed in the hidden dialog of the page until the next time it opened.

## [1.33.0] - 2026-11-13

Restore a backup onto any alarm system, whatever its name.

### Changed

- **Restoring chooses the target for each alarm system of the backup; the name does not matter any more.** Until now a backup could only be applied to an alarm system with the same name. The settings have nothing to do with the name, so the restore window now shows one card for each alarm system in the backup, with a choice: **apply to an existing alarm system** (any one, also one with another name), **add as a new alarm system** (with a name you can change; it is created without a code and gets the saved settings) or **do not restore**. The proposal stays the old one: the alarm system with the same name, and a new alarm system where there is none. An alarm system you deleted can therefore come back straight from its backup. "Restore" stays blocked while two alarm systems of the backup have the same target, a new name is empty, already used or used twice. A switch decides whether the **shared settings** (presets per sensor type, messages, how names are shown) are restored too; it is on by default as before. Codes are still never part of a backup and stay as they are. The server checks the whole choice before it changes anything.
- **The warning when deleting an alarm system** no longer says that a backup cannot bring it back: with the backup you can restore its settings later, as a new alarm system or onto another one.

## [1.32.0] - 2026-11-13

Delete an alarm system in the panel.

### Added

- **Delete an alarm system.** At the very bottom of Configuration › Alarm system, below the backups, there is a new chapter "Delete alarm system" with a red text button. It opens a warning dialog that says what goes away (the device and all its entities, its sensors, actions, schedules and codes, its log and recordings) and what stays (the other alarm systems, the presets per sensor type, the recipients of the messages, backups), and reminds you that automations, scenes, dashboards and Apple Home that use the alarm entity have to be adjusted by yourself. "Delete for good" is only released once you have typed the exact name of the alarm system. A switch "Make a backup first" is on by default; it uses one of the 10 backup places. A backup does not bring a deleted alarm system back by itself, but if you add an alarm system with the same name and restore the backup, its settings return.
- **Only when disarmed.** An armed alarm system, one in the exit or entry delay and one in an alarm cannot be deleted; the button is blocked and says so, and the server refuses it too (it never disappears silently while it protects the house). Codes are not asked for.
- **New command for administrators:** `delete_system`. Anyone without administrator rights cannot delete an alarm system. It checks the state and the typed name on the server, not only in the panel, and makes the backup only if both are right.

## [1.31.0] - 2026-11-13

Add an alarm system in the panel.

### Added

- **The button "Add alarm system" is back in the header, and it now opens a dialog of its own in the panel** instead of Home Assistant. On the desktop it reads "+ Add alarm system" next to "Open integration in HA"; on the phone it is only a small round plus, the same size and shape as the button to Home Assistant. The dialog has a short explanation, a field for the name and a **preview of the identity**: the name of the device and the entity ID that Home Assistant will give the alarm entity (for example `alarm_control_panel.garage_nord`, with umlauts and taken IDs worked out by the server). An empty name and a name that is already used (capitals do not matter) are refused before you press "Add". Afterwards the panel jumps to the new alarm system, to Configuration › Sensors, so you can choose its sensors right away; unsaved changes on the current alarm system are asked about first. Modes, actions and the code you set up afterwards in the configuration; the code is never entered in this dialog. The empty page without any alarm system uses the same dialog. Adding an alarm system in Home Assistant still works as before.
- **Two new commands for administrators:** `create_system` and `preview_system`. Anyone without administrator rights can neither add an alarm system nor ask for the preview.

## [1.30.0] - 2026-11-13

No more "+ Alarm system" button in the header.

### Removed

- **The button "+ Alarm system" at the top right of the overview on the desktop is gone.** It led to the same place as the button "Open integration in HA" next to it: Home Assistant's page of the integration, where you add an alarm system. The button "Open integration in HA" stays. On the phone the button was already absent. Only without any alarm system does the empty page still offer the button to set one up.

## [1.29.0] - 2026-11-13

All sensor cards are the same height.

### Changed

- **Sensor cards in the overview are always the same height,** in the grid on the desktop and one below the other on the phone, whatever the sensor. Until now a card was as tall as its content: a long name, a mains-powered device without a battery or a missing value made the cards uneven. Now every card has room for **three lines of name**; a longer name is cut with "…" (the full name is in the tooltip and in the options of the sensor). The row with battery, forecast, signal and firmware has a fixed height (two lines from three entries on), and every entry you switch on in "View" (model, integration, last change) is always there, with "–" where there is no value. If you switch entries off in "View", all cards become equally lower.

## [1.28.0] - 2026-11-13

Push messages that name what happened: new placeholders and fitting default texts.

### Added

- **Three new placeholders for your own push text:** `{type}` (the kind of sensor in words, for example "Smoke detector" or "Window"), `{area}` (the room or area of the sensor) and `{alarm}` (the kind of alarm: "Fire alarm", "Water alarm", "Gas alarm", "Heat alarm", "Intrusion alarm", otherwise "Alarm"). They work in the same fields as `{name}`, `{sensor}`, `{time}` and `{mode}`: in the push step of the alarm actions and in the own message of "Alarm ends". The panel shows them as buttons and fills the preview with the first sensor of the mode. For a manual alarm there is no sensor, so `{type}` and `{area}` stay empty and `{alarm}` reads "Alarm".
- **Fitting default text for smoke, water, gas and heat.** Without your own text, a smoke detector now sends "🔥 Fire alarm: …" with "… detected smoke at …", a water sensor "💧 Water alarm", a gas or CO sensor "⚠️ Gas alarm" and a heat detector "🌡️ Heat alarm". Doors, windows and motion detectors keep the default text as before. A text you write always wins.

### Fixed

- **"Alarm ends" now knows the sensor that triggered the alarm.** The placeholder `{sensor}` in the own message of "Alarm ends" was empty when the alarm was ended by disarming or acknowledging, because the alarm system had already forgotten the sensor. The notifier now remembers it for the running alarm (also across a restart of Home Assistant).

## [1.27.0] - 2026-11-12

Actions when disarming, with a disarming tone.

### Added

- **New chapter "When disarming" at the very bottom of the actions page.** Under the fixed point "Alarm system disarmed" there is a list of its own with a plus, like for arming. Whatever you put there **always runs when the alarm system is disarmed**: from an armed system, in the middle of the exit delay or the entry delay, and during an alarm (then after the actions after acknowledging). It is set per mode, for the mode that was armed; "Always active" has none. You can add a disarming tone, a device, a wait, a scene or your own action. Arming again or an alarm ends it at once, and the alarm never waits for it (also a hanging speaker holds up nothing).
- **New kind of tone: the disarming tone,** the counterpart to the arming tone. It is short, has a duration you choose, never runs endlessly and puts the speaker back afterwards (on by default, switchable per step). It has **five sounds of its own** that match the arming tones, but fall instead of rise: "Triad falling", "Closing, two tones", "Deep bell", "Soft, fading" and "Double beep, falling". You can preview each one in the panel.
- **In the backup and "Copy actions from".** The list belongs to the settings that are saved and restored, and it is copied with the other lists.

### Changed

- **Drag and drop knows the new list.** A step moves into "When disarming" like into the other lists, but only what belongs there (device, wait, scene, own action, disarming tone); the disarming tone does not go into other lists.

## [1.26.0] - 2026-11-12

Not released; included in 1.27.0.

Every tone puts the speaker back afterwards.

### Added

- **"Put the speaker back afterwards" for every kind of tone.** Arming tone, pre-alarm and the alarm sound in the lists outside the alarm flow (when arming, during the delays, after acknowledging) remember before they start how the speaker was: on or off, volume, mute, and for Sonos the whole playback with source and group. They play at the chosen volume and afterwards put the speaker back, also switch it off again if it was off. **On by default**, and every step can switch it off (switch in the step). Steps saved before 1.26.0 without the setting also put the speaker back.
- **Also when someone disarms in the middle of the tone**, and for a pre-alarm in the alarm flow, which now also returns with the other devices when disarming.

### Changed

- **A speaker that was off is switched off again** when the alarm sound is put back on disarm (before, it stayed on after the sound).
- **Safe as before.** Remembering and putting back are never an obstacle: if a speaker does not answer, the tone, the flow and the siren go on after the time limits (tests with hanging and failing speakers, and in the mutation check).
- **Actions: no hint box in an empty flow any more.** Under "Alarm starts" the plus is enough; the box "No actions yet. Add a first step…" with its own button is gone and takes no space.
- **Actions: the field under "Alarm ends" is just called "Closing message".** The long description is gone; only if you have not written an own message it says "Standard: "Alarm ended"".
- **Actions: the preview of a tone is one button, like the test buttons.** It starts as a play symbol and turns into a stop symbol while the tone plays; the separate pause button is gone. The yellow frame stays, because it points to the note that the preview plays on this phone or computer, not on the real system.
- **Notifications: the recipient group of a message can be removed first.** On every kind of message (and per mode) you can now remove the last recipient, as with the recipients of alarms at the top. A warning appears. When you save without a recipient, the switch of that message is switched off automatically and its own list goes back to the default, so nothing looks active that is not. Before, the last recipient could not be removed, so you had to add the new one first.
- **Tablet (iPad in landscape): the options of a sensor open as a window and scroll.** Under 1300 px width the sheet no longer lies over the sensor table (the table header covered its title). It opens like on the phone as a window in the middle with its own scrolling and the button "Done". On wide screens the sheet stays next to the table, but is never taller than the visible area: the header stays, the options scroll inside.
- **The tile "Settings per mode" is only as wide as needed**.
- Alarm sounds in the lists outside the alarm flow that were saved before with "undo" off keep that value; switch it on in the step if you want it.

## [1.25.1] - 2026-11-12

Not released; included in 1.27.0.

Same naming for the actions of the push notification.

### Changed

- **Notifications › "Arming not possible": the two buttons are named like the other actions of the push notification.** "Button "Try again"" and "Button "Arm anyway"" are now "Action "Try again"" and "Action "Arm anyway"", and their descriptions start with "Button under the message:", as for "Open", "Acknowledge" and "Disarm".

## [1.25.0] - 2026-11-12

The badge of the easter egg is a solid 3D body.

### Changed

- **Easter egg: the badge is thick, like a real badge.** The shield is built from many layers in depth, so it has a visible thickness when it turns and no longer looks like paper. Front and back have a rounded ridge with a highlight, the side wall is a darker shade of the same colours, and a soft shadow lies on the floor. The light comes from the top left: the brightness of every surface follows the rotation, and a glint runs over the front. The colours stay as they were.

## [1.24.0] - 2026-11-12

Not released; included in 1.25.0.

Dragging steps: the page scrolls along.

### Added

- **The page scrolls along while you drag.** If you hold a step near the upper or lower edge of the visible area (below the fixed tabs, above the bar with "Save"), the page scrolls by itself, faster the closer you are to the edge. So you can also reach a far away list in a long flow. Before, the scrolling at the edge did not work in the panel.
- **A list takes the step also if you only drag it onto one of its actions** or just next to it (up to 48 px), not only onto the plus. An empty list counts with its plus.
- **A list that does not take the step lights up red.** For example the siren over "Entry delay running": nothing is moved, and you see why.

## [1.23.0] - 2026-11-12

Symbols in all selection buttons of the view.

### Changed

- **"View": every selection button has a symbol.** In the window "View" of the sensor list, "List" and "Cards" carry the same symbols as the switch in the toolbar, "Area", "Sensor type", "Alarm system" and "None" (grouping) and "Ascending" and "Descending" each have their own. On wide screens the four grouping buttons now sit in two rows, as on the phone, so that nothing is cut off.

## [1.22.0] - 2026-11-12

Not released; included in 1.23.0.

Move steps between the lists by dragging.

### Added

- **Drag a step into another list.** On the actions page you can now drag a step by its handle onto another list, also onto an empty one (onto its plus or its area). The list lights up with a dashed frame, and when you let go the step jumps there. This works between "Arming begins", "Alarm system armed", "Entry delay running", "Alarm starts" and "After acknowledging", but only into lists that take this kind of step: the siren (alarm tone) does not go into a delay, a pre-alarm not into "Arming begins", a notification only into the alarm flow.
- **The step is converted for the new list.** An arming tone or pre-alarm that you move into a delay follows that delay (switch on, like a new step there); moved out again, it has its fixed duration. After acknowledging nothing is restored any more, as before.
- **Keyboard instead of dragging.** Arrow up on the first step or arrow down on the last step of a list moves it into the next list that takes it; the focus follows.
## [1.21.0] - 2026-11-12

Not released; included in 1.22.0.

The loading animation ignores "Reduce motion".

### Changed

- **Loading animation of the charts: "Reduce motion" no longer applies.** The three circling dots now move even if the system setting "Reduce motion" is on (the user's request). Before, they only pulsed softly in that case.

## [1.20.0] - 2026-11-12

A small surprise in the header.

### Added

- **Easter egg: triple tap on the logo.** Tap the logo at the top left three times in quick succession and it zooms into the middle of the screen and becomes a pop-up: the shield turns around its axis, a beam of light circles like a siren lamp and the "A" pulses. Below it you see the installed version. A tap anywhere or Escape closes it. On the phone it fills the whole screen. The animation also runs if the system setting "Reduce motion" is on (the user's request).

## [1.19.0] - 2026-11-12

Actions during the exit delay and during the entry delay.

### Added

- **Actions while the exit delay runs.** The actions page has a new fixed point "Arming begins" before "Alarm system armed". What you put there starts as soon as someone arms the system, for example an arming tone that tells everyone to leave. When the system is armed the actions end, a running tone falls silent, and the steps of "Alarm system armed" follow. Disarming stops them at once.
- **Actions while the entry delay runs.** A new fixed point "Entry delay running" before "Alarm starts": steps that run while the time to disarm is running, for example a pre-alarm. They end when the alarm begins (the alarm actions take over) or when the system is disarmed.
- **A tone that follows the delay.** For arming tone and pre-alarm in these two lists there is a switch "As long as the exit delay runs" (resp. "entry delay"), on for new steps. The tone then lasts exactly as long as the delay that is running: the value of the mode, or, if the sensor that started it has its own entry delay, its value. It follows the setting of the alarm system; the fixed duration only applies if the switch is off. The card of the step shows a blue pill instead of the seconds.
- **Two chapters.** The page is divided into "When arming" and "On an alarm", the points in the order of time: arming begins, armed, entry delay running, alarm begins, alarm ends. In the tab "Always active" there is neither.
- **Only where the delay exists.** "Arming begins" only shows in a mode whose exit delay is above 0, and "Entry delay running" only where an entry delay can run (an entry sensor in the zone, with a delay above 0). Saved steps are kept.
- **Also in "Copy actions from" and in the backup.**

### Changed

- **The alarm never waits for these actions.** A device that hangs or fails during a delay holds up nothing: the alarm actions start at the moment the alarm begins, the end of the actions of the delay is awaited for 3 seconds at most. A reload or a restart in the middle of a delay continues only the tones for the remaining time; a device is not switched a second time.

## [1.18.1] - 2026-11-12

Test button of a step becomes a stop button.

### Changed

- **Actions: the test of a step is stopped at the step.** When you test a single step, its play button turns into a stop button, and you stop the test right there. The button in the footer stays locked during such a test: it is only for the test of the whole flow, and during that test it is the stop button.

## [1.18.0] - 2026-11-12

"Arming not possible" with buttons: try again, or arm anyway.

### Added

- **Buttons in the message "Arming not possible".** If an open sensor keeps the alarm system from arming, the push notification now carries two buttons. "Try again" arms the same mode once more, for example after you closed the window; if it is still open, the message comes again. "Arm anyway" arms although sensors are open: they are bypassed until you disarm and do not raise an alarm (shown as bypassed like with the option "Bypass when arming"); all other sensors are watched.
- **Safe by design.** The buttons work for one hour and only while the alarm system is disarmed; once it has been armed (by whatever means) an older message is used up. Only the phone of a recipient of this message can press them. The mode is the one that failed, with its exit delay. No code is needed, also if the alarm system asks for one when arming.
- **Each button can be switched off** under Configuration › Notifications › "Arming not possible". Both are on by default.

## [1.17.12] - 2026-11-12

The orange dot goes away after saving, and the modes are switches.

### Changed

- **System: one switch for each mode.** Under Configuration › System the modes Home, Away, Night and "Always active" are no longer pills but rows like the other settings: switch on the left, symbol, name and a short description.

### Fixed

- **System: "1 change" and the orange dot stayed after saving.** Whoever changed the exit delay or the entry delay while a mode was switched off (for example Night) saw "1 change" again right after saving, and saving again did not help. The panel saves the times of all modes, also of a mode that is switched off (it keeps its values), but the server did not report the values of such a mode back; the panel took the saved state for changed. The server now reports the times of all modes. The other tabs save and read back identically (checked with tests).

## [1.17.11] - 2026-11-11

The charts for signal and battery no longer stay empty.

### Fixed

- **Sensor view: "No values in this period yet" although there was a value.** The history of Home Assistant only knows changes. If the signal (or the battery level) did not change in the chosen period, there was only the level at the beginning, a single point, and instead of the chart the note appeared, although current value, mean and weakest value were shown right above it. The line now runs up to now and ends with the current value; a value that stays the same is a level line. If the statistics of Home Assistant deliver fewer than two values, the history is asked as well.

## [1.17.10] - 2026-11-11

Windows open without the search field jumping in.

### Fixed

- **Actions: the search field no longer opens by itself.** When you opened a step, the browser put the cursor into the first field of the window. For "Switch device", alarm sound, pre-alarm and arming tone that is the search for devices or media players: the list of suggestions dropped down and the keyboard came up on the phone, although you only wanted to look at the step. A window now opens calmly; the list appears as soon as you tap into the search field. This also applies to "Add sensors" and to the step "Wait". Windows that are meant to start in their field (rename, code) still do.

## [1.17.9] - 2026-11-11

The log opens with all alarms collapsed.

### Changed

- **Log: the latest alarm is collapsed too.** Until now the newest alarm was always open when you opened the log, and the list began with its long timeline. Now every finished alarm is collapsed and a tap opens it. Two cases stay open by themselves: an alarm that is still running, and the newest alarm after a tap on the alarm notification.

## [1.17.8] - 2026-11-11

Every switch on the left, its text right next to it, in the whole panel.

### Changed

- **Switches stand on the left everywhere.** What 1.17.7 did for the notifications now applies to the whole panel: in the sensor sheet, in the step editor of the actions ("Set volume", "Until the alarm system is disarmed", "Undo", "Wait until the action has finished", the buttons of the push notification), in "Alarm ends", in the defaults, in the window "View" and when renaming, every switch stands on the left and its text right next to it, growing to the right. Until now the switches stood at the right edge, far from their text on a wide screen.
- **Schedule:** the switch of a time stands at the front of its row. On the phone the row is tidier: switch, time and bin on the first line, the action in full width below, then the weekdays; the action is no longer cut off.
- **Step editor:** a row with a switch has more room to what stands above it and to its slider.

## [1.17.7] - 2026-11-11

Notifications: every switch on the left, its text to the right.

### Changed

- **Notifications: the switches stand on the left.** In Configuration › Notifications every switch (the kind of notification itself, "Critical", "Also keep as a notification in Home Assistant") now stands left of its text and the text grows to the right, on the computer and on the phone. Until now they stood at the right edge, far from the text on a wide screen and wrapped to odd places on the phone, so it was not clear which switch belonged to which option.

## [1.17.6] - 2026-11-11

"Settings per mode" no longer jumps back.

### Fixed

- **Actions: "Settings per mode" jumped back to off after 10 to 20 seconds.** If you switched it on and had not changed anything else yet, the panel took the draft for unchanged at its next regular refresh and threw it away; the switch fell back to "off". The switch now stays as you set it until you save, cancel or leave the page.

## [1.17.5] - 2026-11-11

The mode in the titles of the flow.

### Changed

- **Actions: the mode stands behind the fixed points.** With "Settings per mode" switched on, the three fixed points now say which flow you are looking at: "Alarm system armed (Home)", "Alarm starts (Home)" and "Alarm ends (acknowledged) (Home)", and likewise for Away, Night and Always active. So you still see it after scrolling down, where the tabs are out of sight. With the switch off the titles stay as they were.

## [1.17.4] - 2026-11-11

Easier to tap: the buttons of the alarm steps.

### Changed

- **Actions: larger buttons with a frame.** Test, edit and delete of a step are now real buttons with a frame, at least 44 pixels large and with more room between them (on the phone even more), so that they are easy to hit with a finger. Delete is shown in red.

## [1.17.3] - 2026-11-11

More room between the volume sliders of the media players.

### Changed

- **Volume for each media player: more room.** With "Separately for each media player" the sliders now have a clear gap to the switch above them, between each other and between the name of the speaker and its slider. Until now they sat tightly under one another.

## [1.17.2] - 2026-11-11

The tabs of the log without numbers.

### Changed

- **Log: no numbers in the tabs.** "Alarms" and "All events" no longer show the number of entries in the chosen period; the lists show them anyway.

## [1.17.1] - 2026-11-11

Badges at the top of the README; the 1.17.0 changes (not released separately) are included.

### Changed

- **README:** at the top there are now badges with the version, the state of the tests and of the HACS and hassfest checks, the number of downloads and the license.
- **README:** the note "Status: stable (1.0.0)" is removed.

## [1.17.0] - 2026-11-11

Tones play in one piece instead of choppy.

### Changed

- **A tone plays in one piece for its whole duration.** Until now the alarm system restarted the short sound file (1 to 4 seconds) on the speakers again and again. Every restart takes a moment on a media player and cuts off the running tone: it sounded choppy, as if the file were too short. Now the speaker gets one single file of the configured length and is started only once. This applies to all tones: alarm sound, pre-alarm and arming tone.
- **Soft start, soft end.** Every tone is briefly faded in at the start and faded out at the end instead of setting in hard and breaking off.
- **Continuous tones without a seam.** Siren, two-tone and yelp are now calculated so that one repetition joins the next without a jump and without a dip.
- **Very long tones** (more than 3 minutes and "until disarmed") consist of pieces of 3 minutes; the restart in between falls into the faded-out spot.

## [1.16.0] - 2026-11-11

Volume for each media player, and two bugs when saving the actions.

### Added

- **Volume for each media player.** For alarm sound, pre-alarm and arming tone there is, with more than one media player, the switch "Separately for each media player": then each speaker has its own slider, for example quieter in the bedroom. Without the switch one value applies to all as before. The card of the step then shows the range ("30–70 %").

### Fixed

- **Actions: "changes" after saving or testing although nothing was open.** Home Assistant stores a saved flow slightly differently from how the panel sends it (defaults added, fields in a different order). As soon as the panel loaded the data again, for example after saving or after a test, it took the flow for changed: the footer said "3 changes", and "Save" was active again. The panel now compares the content instead of the spelling.
- **The loading indicator kept spinning for up to 25 seconds after saving.** Whoever saved again in that state saved the same thing. Home Assistant then does not reload the alarm system, but the panel waited for that reload. The server now tells the panel whether the alarm system reloads; without a reload there is no loading indicator. This also applies to sensors and system.

## [1.15.0] - 2026-11-11

Three kinds of tones with their own sounds: alarm sound, pre-alarm and arming tone.

### Added

- **Pre-alarm.** A new step type in the flow of the alarm: a quiet warning tone on speakers before the alarm sound sets in. The default is 20 seconds at 30 % volume; the flow waits for it to end, then the next step follows (for example the alarm sound). Disarming stops it at once, and the alarm sound does not set in any more.
- **Own sounds for each kind.** Each kind offers its own tones, all with a preview:
  - **Alarm sound:** siren, alarm beep, klaxon and new two-tone high-low and yelp.
  - **Pre-alarm:** chime, warning (alarm sounds until now) and new slow beep, pulsing tone, rising tone.
  - **Arming tone:** beep, double beep, soft tone (subtle), bell, rising triad (friendly), confirmation (two notes), tick (very subtle).

### Changed

- **Consistent terms: alarm sound, pre-alarm, arming tone.** The step is called "Alarm sound" (until now "Play alarm sound"), and the button of the push notification is called "Silence alarm sound" (until now "Silence siren"): not everybody has a siren, and the button means the sound of the alarm. The setting for it and the entry in the log are named the same.
- **The arming tone plays whole repetitions only.** A tone of 1 second sounds three times in 3 seconds, a melody of 2 seconds once: it is never cut off halfway. Its selection shows only its own tones now.
- **Sounds chosen earlier stay valid.** An alarm sound with chime or warning keeps playing as before and stays selectable in the step as long as it is set.

## [1.14.0] - 2026-11-11

Actions when arming with an arming tone, and more readable texts on the phone.

### Added

- **Actions when arming.** At the very top of the alarm actions there is the new fixed point "Alarm system armed" with a plus. What you put there runs as soon as the system is armed (after the exit delay), per mode like the alarm actions; the tab "Always active" does not have this point. The steps do not run after an acknowledged alarm (the system was armed all along) and not when Home Assistant starts. Disarming stops them at once, an alarm has priority.
- **Arming tone.** A step type of its own next to the alarm sound: a short tone on speakers, by default a beep of 3 seconds; you set tone, volume and duration (up to 5 minutes), with a preview. It never runs "until disarmed" and restores nothing, so that it can be told apart from the siren. Available when arming and after acknowledging; the alarm keeps the alarm sound.

### Changed

- **The fixed points of the flow are larger.** "Alarm system armed", "Alarm starts" and "Alarm ends (acknowledged)" carry a larger symbol and bolder type: armed with a red shield, the alarm in full red, the end in green.
- **Phone: descriptions in a readable size.** Hints and descriptions are consistently larger on the phone (14.5 instead of about 12 pixels).

### Fixed

- **The type got larger when an alarm was opened.** On the iPhone the browser's automatic sizing enlarged single blocks of text as soon as the page got longer: the same hint in the log was small at one time and large at another. The automatic sizing is switched off, the size is always the same now.

## [1.13.3] - 2026-11-11

### Changed

- **The same structure in log and configuration.** At the top is the main choice (Overview, Log, Configuration), right below it, in the same place, the second row with the tabs of that area. In the log these are now "Alarms" and "All events" (until now below period and alarm system); period and alarm system follow below.
- **Symbols on every level.** The second row carries symbols too, on the computer and on the phone, to the left of the text: Sensors, Actions, Notifications, Alarm system, as well as Alarms and All events. On the phone the widths of these tabs follow their content, so that all four fit with their symbol.
- **README:** all screenshots regenerated (tabs with symbols, log with two tabs).

## [1.13.2] - 2026-11-11

### Changed

- **Loading indicator in sensor view and log.** Wherever a chart is loading there is now the same loading indicator as in the whole panel (three circling dots in the colour of the panel), in the middle of the chart area and a little smaller; the text line "Loading history …" is gone. When you change the period, key figures, chart and list stay dimmed until the new data has arrived: nothing jumps. The log shows it on its first load instead of an empty tab.

## [1.13.1] - 2026-11-11

### Changed

- **Main tabs with a symbol on the computer too.** "Overview", "Log" and "Configuration" carry the same symbol on the computer as on the phone, to the left of the text.

## [1.13.0] - 2026-11-11

The log with two tabs, one year of history and deleting single alarms.

### Added

- **Log with two tabs.** "Alarms" (selected) and "All events" are now side by side instead of one below the other, each with the number in the chosen period. Until now the events stood below the alarms and moved further down with every alarm. Period and alarm system apply to both tabs, the filters of the events are on the tab "All events". The tabs are in the fixed part at the top and always within reach while scrolling.
- **Delete an alarm.** An opened alarm has the button "Delete alarm" with a bin at the bottom. The recording is removed only after you confirm; the entries under "All events" stay. A running alarm cannot be deleted.
- **"Show more".** Long lists show 30 alarms or 200 events first and fetch the next ones with a button. Until now the list of events ended with a note pointing to the export.

### Changed

- **Kept for one year.** Alarms and events are now kept for one year and discarded after that. Until now the last 30 alarms and the last 1000 events per alarm system were kept, no matter how old: in a busy household 1000 events lasted only a few months. The number is only an upper limit now, so that the storage does not grow without bound (200 alarms and 5000 events per alarm system).

## [1.12.0] - 2026-11-11

You choose how your sensors are called: "Device - Sensor" or only the name of the sensor.

### Added

- **Sensor names of your choice.** The view of the overview has the switch "Device name before the sensor name". On (standard): the name is put together from device and sensor, separated by a hyphen, for example "Hue Motion Basement - Motion". This makes every sensor unambiguous, even if several are called the same by themselves. Off: only the name of the sensor ("Motion", or the name you gave the entity yourself). Unlike the rest of the view the choice applies wherever a sensor is named (lists, sensor view, log, push notifications) and on all devices; it is part of the backup too.

### Changed

- **A rule instead of a guess.** 1.11.0 used the entity's own name alone if you had given it to the entity yourself, and Home Assistant's display name otherwise. Your switch decides this now. If the name of the device is already part of the name of the sensor, it is not put in front once more; the main entity of a device is called like the device; sensors of older integrations that carry their full name themselves stay unchanged.

## [1.11.0] - 2026-11-11

The alarm in the red of the armed system, a tile that says who armed and what triggered, and a tidier log.

### Added

- **Attributes `armed_at` and `armed_by`** of the alarm system: since when it has been armed and who armed it. They stay during the entry delay and the alarm and after acknowledging (the system was armed all along) and survive a restart; disarming clears them.
- **README:** the strengths come first (no automations needed, push notifications come by themselves, everything is set up graphically), new sections with an image for the sensor view and the alarm, all screenshots regenerated.

### Changed

- **The alarm in the same red as "armed".** The alarm band was a flat area in the error colour and looked pale next to the other reds in dark mode. It now has the same gradient and the same red border as the armed tile. The tile of the alarm system stays red during an alarm (at its strongest); until now it lost its red exactly then. There is a gap between band and tile.
- **During an alarm the tile says what triggered and who armed.** Below "Alarm" it said "since 07:16 · Leo", as if Leo had triggered the alarm. Now it says "since 07:16" with the sensor that triggered, and on a line of its own "Armed away since 06:50 · Leo". The same applies during the entry delay.
- **Log: a running alarm updates every second.** Duration and bar now run up evenly instead of jumping every 5 seconds. Without a running alarm it stays at 5 seconds.
- **Log on the phone: "from" and "to" side by side.** With "Choose period" the selection is on the first line and the two date fields are below it, equally wide (until now one narrow next to the selection, the other wide below).

### Fixed

- **Log: the connection of the steps never runs through a symbol any more.** In the list of an alarm one continuous line ran behind the symbols and showed through their half-transparent area. Each row now draws one piece above and one below its symbol, both ending just before it (as in the alarm actions).
- **Sensor names: sensors you did not rename keep the name of their device.** Since 1.10.2 a sensor you had not named yourself was called only like its entity in the integration, for example every motion sensor "Motion": in the list, in the log and in the alarm notification ("Alarm: Motion") it was no longer clear which one was meant. The entity's own name now stands alone only if you gave it to the entity yourself ("Living room occupancy"); otherwise the name of the device stays in front ("Hue Motion Basement Motion").

## [1.10.2] - 2026-11-11

### Fixed

- **One name for every sensor, everywhere.** Home Assistant builds the display name of an entity from the name of its device and its own name. Whoever renamed the device got a long name such as "Aqara FP400 Presence sensor Living room Living room occupancy" in every list. The panel and all messages (alarm, entry delay, silent alarm, unreachable, battery, arming not possible) now use only the own name of the entity ("Living room occupancy"); the main entity of a device, which has no own name, is called like the device. Entities that carry their full name themselves keep it. The name of the device stays visible as before (sensor view, tile "Device"). One rule for server and panel (`devices.display_name`), so the name is the same in the list, the sheet, the log and the push message.

## [1.10.1] - 2026-11-10

### Fixed

- **The alarm system loads even if the panel cannot be registered.** If registering the side panel failed (for example "Cannot register a resource into frozen router" when the web server is already frozen), the whole alarm system failed to load. The panel is a convenience, the alarm system is not: the failure is now logged as an error and the system runs on, armed and alarming, without the panel.

## [1.10.0] - 2026-11-10

Actions after acknowledging, and steps that keep running by default.

### Added

- **Actions after acknowledging.** Below "Alarm ends (acknowledged)" and its message there is now another plus: steps that run as soon as the alarm is over, whether someone acknowledged it or disarmed the system, for example close the blinds again or switch off the light. They start only after the alarm actions have stopped and the devices have returned ("Undo"), each mode has its own list like the alarm actions, and "Copy actions from" takes them along. Possible are device, sound with a duration, wait, scene and custom action; there is no alarm message, no acknowledging and no "Undo" here, because nothing follows that could take anything back. A new alarm always has priority: it cancels them and starts its own actions at once.

### Changed

- **Steps keep running by default.** Until now a flow waited for each step to end unless "Do not wait" was switched on. This is now the other way round: every step that carries something out (device, sound, scene, custom action) starts the next one right away, so the actions run through one after the other as fast as possible; nobody has to wait for a siren to finish. If the next step should start only when this one is done, switch on "Wait until the action has finished" in the step; it then carries a pill with that text. "Wait" still waits, and a sound "until disarmed" cannot be waited for.
- **Existing flows behave as before.** Steps from earlier versions that waited keep waiting and now show the pill; steps that ran alongside keep doing so and no longer carry a mark. Change it in the step if you want.
- **All connections in the flow look the same.** The dashed blue line after a step that ran alongside is gone, and so is the switch on the card: the pill on the step says whether the flow waits.
- **"Alarm ends (acknowledged)".** The mark at the end of the flow now says what it means; the texts of its message name acknowledging and disarming.
- **Phone: the gap below the tab bar stays while scrolling.** Below the bar with Sensors, Actions, Notifications and System there is always the same gap as above it. Until now the table header moved up against the bar without a gap, as if the two were melting together.

## [1.9.0] - 2026-11-10

A sensor view: tap a sensor on the overview and see what it did, how its battery is doing and how good its signal is.

### Added

- **Sensor view.** A tap on a sensor of the overview (list or cards) opens its own window instead of the device in Home Assistant. It is a pure overview without settings; the button "Open in HA" in the header leads to the sensor in Home Assistant. On the computer the window is as wide as the defaults window, on the phone it fills the screen with an X at the top. The header, the tiles, the period, the key figures and the chart stay in place, only the list of events scrolls.
- **Tiles as tabs:** "History", "Battery", "Signal" and "Device". Each shows its current value; the chosen one decides chart, figures and list. A tile without data is left out (no "Battery" for a mains device).
- **A chart for each kind of sensor,** for 3 hours, 12 hours, 1 day, 7 days or 30 days. Doors and windows: a timeline with the open times, from 7 days on one row per day from 0 to 24 h. Motion: the number of motions per hour as bars, from 7 days on a grid of day and hour that shows habits and outliers. Smoke, water and the like: reachability with outages and triggers. Blue shows when the alarm system was armed, red an event that triggered an alarm.
- **List of events** with time, duration and the state of the alarm system at that moment, grouped by day, including "Unreachable". An event that triggered an alarm carries the mark "Alarm triggered"; a tap on it shows that alarm in the log.
- **Battery:** the level over 30 days, 90 days or a year with the warning threshold, a mark where the battery was replaced, the consumption per day and a forecast. **Signal:** the course with the zones good, medium and weak.
- **Device:** manufacturer, model, firmware, integration and area, and in which modes of which alarm system the sensor is monitored, with a link to its place in the configuration.
- **30 days of history for everyone.** Home Assistant keeps the history of states for 10 days by default. The integration now remembers small hourly values per sensor (number of triggers, time open) for 30 days and discards older ones, so chart and figures always reach back 30 days; after the update the hours before are filled once from the history of Home Assistant. The list of single events reaches as far as that history does, with a note when it is shorter than the chosen period.

### Changed

- **Phone: every window fills the screen.** Settings windows (view, defaults, step editor, add sensors, sensor sheet, codes and the new sensor view) no longer open as a sheet with a gap at the top. The X is always at the top right, and the bar with the buttons (Cancel, Done, Save) is always at the very bottom: it sits outside the scrolling content and does not move, also when you pull past the end. Only the short questions ("Discard?") stay a small sheet from below.
- **Armed is red, on every device and in dark mode.** Until now only the faint gradient of the tile showed it, hardly visible on the phone and in dark mode, while symbol, state and chosen mode were blue. Now the symbol, the state ("Armed away") and the chosen mode are red, the tile has a red frame, and the gradient is stronger in dark mode. Disarmed: "Off" is green. An alarm stands out from "armed" with a filled red symbol. On the phone the switch shows text only when there are four modes (Off, Home, Away, Night): with symbols the labels ran into each other.

## [1.8.0] - 2026-11-10

### Added

- **Overview, tile of the alarm system:** the tile gets a faint gradient from the bottom, like the cards of the sensors: red while the alarm system is armed (darker with the mode: light for Home, medium for Night, dark for Away), green while it is disarmed.

## [1.7.0] - 2026-11-10

One clear rule for sensors that are "Always active" and also in the zone of a mode, both flows of alarm actions side by side, consistent dots for unsaved changes, a flow drawing that can no longer go wrong, and the sensor cards on the overview grouped the way you choose.

### Added

- **Overview, sensors grouped the way you choose:** by area, by sensor type (doors, windows, motion, smoke and water, …), by alarm system or not at all. On the computer the choice sits in the toolbar next to "List / Cards", on the phone in "View"; it is remembered per device and applies to the list and to the cards. In the card view every group has a title with its number of sensors across the full width, so the cards no longer run together.

### Changed

- **"Always active" and a mode at the same time: one switch, clear by default.** For a sensor that is "Always active" and also in the zone of a mode, the sheet of the sensor has the switch "Armed in <mode>: only <mode> counts" (before: "Ignore Always active"). **On (new default):** while the alarm system is armed in that mode, only the settings and the actions of that mode apply to the sensor. **Off:** "Always active" applies as well: the sensor triggers at once and both flows of alarm actions run side by side, the one of the mode and the one of "Always active". When disarmed and in modes whose zone does not contain the sensor, "Always active" applies as before. Before this version the default was the other way round for the rule (the sensor triggered at once also in its mode), and only the actions of the mode ever ran while armed.
- **Which alarm actions run** now follows the sensor: disarmed, or armed in a mode that does not contain the sensor, the actions of "Always active" run (before, an armed alarm system always ran the actions of the mode, also for a smoke detector outside the zone). If "Always active" has no actions of its own, the actions of the armed mode run, so no alarm stays without actions. Without "Settings per mode" in the actions (one flow for everything) the flow never runs twice.
- **Sheet of the sensor:** the frame "These settings apply …" is always shown and says exactly when the settings take effect, for example "disarmed and armed in Home" with the note "Armed in Away, the settings and actions of that mode apply instead". The pills "Alarm modes" are gone from the sheet: which modes a sensor belongs to is set in the table (the boxes and the column "Always active").
- **Orange dot = unsaved, everywhere the same:** on the tab "Configuration", on the sub-tab and now also on the tab of the mode that has unsaved changes (sensors, actions, notifications, alarm system). The dots and the marked rows disappear at once when saving, not only after the alarm system has reloaded. Own values (overrides) are marked blue, never orange; the bar on a changed sensor row is orange.

### Fixed

- **Drawing of the action flow:** the connecting line was partly blue and partly grey, and could lie over a symbol. Every connection now draws its own line in the flow of the page (one piece above and one below the plus) instead of one line behind everything: it always ends at the plus and at the cards, has one colour per connection (dashed blue after a step that runs alongside, also on the piece to "Alarm ends"), and sits on one axis with the symbols at every width and in both designs.
- **Two flows under the same supervision:** the second flow has its own watchdog, its own set durations and its own place for a restart or reload, so a siren in either flow switches off after the time you set.
## [1.6.5] - 2026-11-10

### Changed

- **Dots:** orange dots now always mean "unsaved change" (on the tabs). The dot at a checkbox that marks an "own value" (differs from the default of the sensor type) is blue now, like the dot at the sensor name, and no longer orange.

## [1.6.4] - 2026-11-10

### Fixed

- **Sensor sheet on the phone:** below the bar with "Done", the content of the sheet showed through in a strip at the bottom of the screen (the safe area was counted twice). The bar now ends exactly at the bottom edge.

## [1.6.3] - 2026-11-10

### Fixed

- **Sensor sheet with "Settings per mode":** a sensor that is only "Always active" and in no zone of the chosen tab (for example "Home") showed the settings of that mode, which have no effect for it. The sheet now shows the area "Always active" ("in every state of the alarm system", blue frame) for such a sensor; once it is in the zone of the tab, the sheet shows the mode again.

## [1.6.2] - 2026-11-10

### Changed

- **Sensor options sheet:** the section "Zones" is now "Alarm modes" and shows "Always active" as a pill next to Home, Away and Night, so it is clear in which states a sensor applies (the separate row "Always active" in the list is gone). The switch "Ignore 'Always active'" sits right below, as soon as the sensor is "Always active" and in a zone; in a tab whose mode does not contain the sensor, a note says there is nothing to override.

## [1.6.1] - 2026-11-10

### Fixed

- **Overview:** the gap between the filters and the table header now stays when you scroll the list; before, it closed and rows showed through above the header.

## [1.6.0] - 2026-11-10

### Added

- **Switch "Always active" off:** in Configuration › System, next to the modes, "Always active" is a pill that can be switched off (default on). Off means no sensor is always active: smoke and water detectors then do not raise an alarm unless they are in the zone of an armed mode, and a yellow warning says so. The tab, the column and the option "Always active" disappear from the sensors and the tab from the actions; all values and actions are kept and come back when it is switched on again. Sensors that are only "Always active" are not listed in the overview while it is off. The setting is part of the backup.

### Fixed

- **Saving actions no longer drops the flow of a switched-off mode or of "Always active":** triggers that are not part of the saved message keep their stored flow and their "Alarm ends" settings; an empty flow in the message still deletes it.

## [1.5.0] - 2026-11-10

### Added

- **Recipients per message:** every message in Configuration › Notifications has a dropdown "Add recipient" with the recipients as pills. The recipients chosen at the top (alarms or maintenance) are preselected as the default; adding or removing one overrides them for that message, "Back to the default" undoes it. With "Settings per mode" on, the recipients can differ per mode as well (mode value, then message, then the group at the top). The last recipient cannot be removed, so nothing is left without a recipient. Test messages and the combined maintenance message follow the own recipients; battery and unreachable messages with different recipients go out separately. The values are part of the backup.

## [1.4.0] - 2026-11-10

Not released; included in 1.5.0.

### Added

- **Copy actions from another mode:** in Configuration › Actions, with "Settings per mode" on, the footer offers "Copy actions from …". It replaces all actions of the open tab (steps and "Alarm ends") with those of another mode or "Always active", after a confirmation if the tab has its own actions. Nothing is saved until you press "Save".
- **Switch "Ignore 'Always active'":** for a sensor that is "Always active" and also in the zone of a mode, a switch in the sensor options (per mode with "Settings per mode"; default off) lets only the rule of that mode apply while the alarm system is armed in it. It does nothing in modes whose zone does not contain the sensor, so a smoke detector stays active there.

### Changed

- **"Always active" is always active:** a sensor with this option triggers in every state of the alarm system, armed or disarmed, and at once. Its options (for example "Silent alarm") now always come from the tab "Always active", also while the alarm system is armed. Before, an armed alarm system read them from the tab of the active mode. If the sensor is also in the zone of the armed mode, both rules run and the stronger effect wins (an alarm beats a silent report).

### Fixed

- **Smoke and water detectors were not listened to or shown:** a sensor whose type is "always active" by default (smoke, water, gas) was only listened to when it was in a zone or had an own value "Always active". One that was merely in the list of the configuration did not trigger an alarm and did not appear in the overview. Now every sensor of the system for which "Always active" applies (own value or default of its type) is listened to and listed.
- **Dialog "View":** the field "Sort by" was squeezed thin; it now has the same height and rounding as the selection bars above it.
- **Flow graphic:** after a step that "runs alongside", the dashed line reached into the card above and ran on top of the solid line. It now sits exactly between the card and the plus button, and the solid line no longer shows through.

## [1.3.0] - 2026-11-10

### Added

- **Button "Acknowledge" in the panel:** the red alarm band in the overview has a button "Acknowledge" next to "Disarm". It ends the alarm and keeps the alarm system armed; it is only there while an alarm is running.

### Changed

- **Button "Acknowledge" in the push message is on by default** (it can be switched off per push step). It switches nothing off, so unlike "Disarm" it needs no opt-in; it still works only while the alarm is running and only from the phone of a configured alarm recipient.

## [1.2.0] - 2026-11-10

Not released; included in 1.3.0.

### Added

- **Acknowledge the alarm:** a new action "End alarm (acknowledge)" for the flow and a button "Acknowledge" in the push message. Acknowledging ends the alarm: the running steps stop, the devices return to their previous state ("Alarm ends" runs like when disarming), the log records who acknowledged. The alarm system **stays armed** in its mode, and the next trigger alarms again. The push message "Alarm ended" replaces the alarm message on the phone. Nothing to acknowledge during the entry delay or when armed without an alarm. The button works only while the alarm is running and only from the phone of a configured alarm recipient; the step does nothing in a test. Disarming still ends the alarm too and switches the system off.

## [1.1.0] - 2026-11-10

Not released; included in 1.2.0.

### Added

- **Entry delay per sensor:** every entry sensor can have its own entry delay in the sensor options sheet (0 to 3600 s). Without an own value the entry delay of the system for the current mode applies; the sheet shows where the value comes from and resets it. With "Settings per mode" on, the value can differ per mode. 0 triggers at once. The value is part of the backup. "Apply to all sensors" in the presets keeps it.
- **Own recipients per message:** the push message step and the push message of "Alarm ends" can have their own recipients instead of the alarm recipients from the configuration. The dialog shows the default recipients; a switch replaces them with a list of your own. An empty list means the default again. Push buttons are accepted from every recipient of the alarm, including those chosen in the steps.
- **Emoji in every default title:** 🚨 alarm, ⏳ entry delay, 🔒 armed, 🔓 disarmed, ✅ alarm ended, ⛔ arming not possible, 📡 sensor unreachable, 🔕 silent alarm, ⚠️ maintenance, 🧪 test. A test makes sure every default title starts with an emoji. Own titles stay as you write them.

### Changed

- **Sensor list:** cards and rows of sensors that are open or have detected motion get a faint colour gradient from the bottom, so they stand out at a glance.
- Version 1.0.1 was not released; its changes are included here.

### Fixed

- **Dialog "View":** a click on a switch, a column or the order no longer scrolls the dialog back to the top; it stays where it was.

## [1.0.1] - 2026-11-10

Not released; included in 1.1.0.

Small design corrections for the computer view.

### Changed

- **Header the same in every tab:** the name of the alarm system (a dropdown with several), the pencil and the button "Open integration in HA" are now at the top in the overview and in the log too, not only in the configuration.
- **Sensor options sheet and top right:** with a wide window the sheet of the sensor options ends on the same line as the buttons at the top right (before, it stopped short of the edge).
- **Sensors, mode tab:** the title of the column of the chosen mode (for example "Away") is bold as well.

### Fixed

- **Gap above the sensor table:** the gap between the tile "Settings per mode" and the table is now fixed and no longer disappears while scrolling.
- **Sorting by state** in the sensor list put "calm" and "closed" in no order; equal states now stand together.
- **Arrow of the selection fields** (dropdowns): drawn as an image, so it no longer shows a notch at some zoom levels.

## [1.0.0] - 2026-11-10

First stable release. No new function compared with 0.40.0: the version number and the status in the README change, because the whole integration was reviewed by an external code review (see 0.40.0) and is no longer a pre-release.

### Changed

- **Version 1.0.0, no longer a pre-release.** The README no longer calls Alarmageddon an early pre-release, and the install steps no longer ask for "Pre-release" in HACS. Everything from 0.24.0 to 0.40.0 is included; the sections below list it.

## [0.40.0] - 2026-11-09

Not released; included in 1.0.0.

Hardening after an external code review: race conditions in the state machine, a test that could swallow a real alarm, a stale "Disarm" button, buttons of the alarm notification only for the configured recipients, and the panel now mirrors the server when it shows what blocks arming.

### Added

- **Watchdog for the alarm actions.** The flow of the alarm actions is now supervised as a whole, whatever the reason for a delay: after the alarm triggers, the first step starts within 8 seconds at most (if the start hangs or fails, the watchdog starts the steps itself, without the snapshot of the devices); no step holds up the next one longer than its own limit (an action 12 seconds, a wait its time plus 2 seconds, a sound its duration plus the time the player may take to answer); and if the flow itself stops unexpectedly, it goes on with the next step. Every intervention is written to the Home Assistant log and shown in the timeline of the alarm ("Watchdog: …"). A hanging step is not cancelled (a script may finish) but no longer waited for; disarming ends it.

### Security

- **Buttons of the alarm notification only for configured recipients:** "Disarm" and "Silence siren" are accepted only from a phone whose Home Assistant user belongs to a configured alarm recipient: a `notify.mobile_app_<device>` service chosen directly, or a member of a chosen notify group (platform `group`, also nested). Before, every Companion App registered with Home Assistant could send the event behind the buttons, also the phone of a user who gets no alarm notifications. Home Assistant confirms only the user who registered the phone, not the single device: two phones of the same user cannot be told apart. An ignored attempt is written to the Home Assistant log. Recipients that are not Companion App services cannot use the buttons (they never could send them).

### Changed

- **A sound "until disarmed" always runs alongside.** It never ends by itself; saved as "wait for this step", the steps after it (for example the siren) never started. The flow shows it as "runs alongside" and the switch is fixed; existing flows behave like this without saving again.
- **"Disarm" and "Silence siren" in the alarm notification** work only while the alarm is running. A stale alarm notification left on the phone (the "Alarm ended" message never arrived) can no longer disarm an alarm system that was armed again later.
- **A real alarm during a test of the alarm actions:** the test ends at once and the real flow starts without waiting for anything; the devices return to their state from before the test when you disarm. Before, the flow and, with a push step in the flow, also the alarm notification were skipped while the test (up to 60 s) was running.
- **Notifications, settings per mode:** with the switch on, the kinds that do not depend on the mode ("Arming not possible", "Disarmed") are listed below the mode tabs under "For all modes"; they were not reachable at all while the switch was on. With the switch off nothing changes.
- **Sensor table, mode tab:** the small line under the sensor name shows the options that apply in the chosen mode (as the sheet does), not the values for all modes.

### Fixed

- **The duration you set counts from the first start.** How long a siren or sound runs is set in the alarm actions ("siren on, wait, siren off", or a sound with a duration). If settings were saved in the middle of an alarm (the alarm system reloads) or Home Assistant restarted, the waiting time or the sound started again in full, so a siren could run up to twice as long as set. Now only the rest runs; if the time is already over, the next step follows at once.
- **Nothing holds up the alarm actions any more.** A hanging device or push notification never did (10 seconds at most, a push not at all). Now the same holds for everything else that runs when the alarm triggers: if the event log, the alarm recording, the notification or the notification inside Home Assistant fails, the alarm actions still start and the other parts still run (before, one failing part stopped everything after it, the siren included). If the storage hangs or fails before the first step, the steps start anyway (after 3 seconds at most), and a failure while writing the timeline no longer stops the following steps.
- **Arming while the code is being checked:** the code check runs in a worker thread. If an entry sensor opened in that moment (entry delay running), arming in another mode silently cancelled the entry delay and the alarm system became armed instead of alarming. Arming is now refused ("Disarm first") and the entry delay runs on to the alarm.
- **Several alarm systems loading together at startup** created two copies of the global settings (defaults per sensor type, notifications) on the same file; a changed default could then skip reloading an alarm system. One copy, as for the panel.
- **"Alarm ends" after a restart of Home Assistant in the middle of an alarm** used the message of "always active" instead of the one of the mode the alarm ran in.
- **Overview, "Ready for" and open sensors:** the panel now applies the same rules as the alarm system: "bypass" and the values per mode (switch "Settings per mode") count. Before, a sensor that the alarm system would bypass was shown as blocking.
- **Sensor list on the overview:** sensors set to "always active" only in the tab "Always active" (settings per mode) were missing from the list.
- **Alarm recording:** an alarm that ended without disarming (old alarm duration restored from before 0.25.0) was never closed, and the next alarm was not recorded. Entries of a sensor that keeps failing and returning during the entry delay (including the notifications it causes) now count against the limit per alarm like sensor entries; state changes, steps and the alarm message are always kept.
- **Panel:** a failed arming showed its error in the wrong dialog in rare cases; the request timer of the data query is released; a removed panel stops its timers; the icons for the sensor classes heat, lock and moving; the summary of an alarm sound without volume had a missing space; the CSV export of the log quotes cells that start like a spreadsheet formula.
- **Options dialog of Home Assistant:** entry sensors are checked against the modes that are really switched on (home and away can be switched off in the panel); the entered code is not sent back to the form after an input error.
- **Configuration:** a personal code without a salt or a damaged code entry no longer breaks the code check or the panel.
- **Log tab:** the panel asks every 5 seconds while the tab is open; the server now answers "unchanged" until an event or an alarm entry was added, instead of sending up to 1000 events and 30 alarms per alarm system every time.
- **"Last change" of the sensors** is written to disk within 5 seconds also when sensors change all the time (before, every change postponed the write, so it happened only when Home Assistant stopped).
- **Saving defaults with "Apply to all sensors" and restoring a backup** reload every alarm system once instead of twice; saving unchanged defaults reloads nothing.
- **Code:** the remains of the removed update function (`http_limit.py`), the unused card view of the sensor table and 61 unused texts of the panel are gone; the own values per sensor are looked up once per options state instead of on every sensor event.
- **README:** rewritten and restructured: why to use it, a quick start, a tour with screenshots, the safety mechanisms with a diagram, the limits, and the details in a "Good to know" section that opens on a click. The images are created from the simulator (`tests/panel/readme-shots.mjs`).
- **Tests:** a systematic security test suite (every panel command only for administrators and only for its own alarm system, codes and hashes never leave the server, code lockout, state machine, hostile backups and inputs, paths without login) and a mutation check that removes each safeguard and requires a test to fail; both run on every push.

## [0.39.0] - 2026-11-09

Backups can have a name.

### Added

- **Name for a backup:** "Back up" asks for an optional name (for example "before the rebuild"). The list shows the name with the date below it; without a name it shows the date.

### Fixed

- **Overview on the phone:** search, filter pills and the table header now stand at the very top of the screen while only the rows scroll; the header with logo and tabs and the two tiles scroll away first. Search and "View" share one row, the filter pills sit in one row you can swipe, the selection fields share one row. The title "Sensors 19 of 19" is gone there (the pill "All" shows the count).
- **Overview on the phone:** the switch List/Cards is only in "View" (it needed too much room in the toolbar); on the computer it stays in both places.
- **Log:** the filter pills of the events slide up under the fixed period and stay there while the list scrolls.
- **Alarm actions never hang:** a device that does not answer within 10 seconds (before: 15) no longer holds up the flow; it goes on with the next step, and the timeline of the alarm shows "No answer within 10 s, the flow went on". The hanging call is not cancelled (a script may finish) but is not waited for, and disarming ends it, even if it ignores the cancellation. The Sonos snapshot before the first step delays the alarm by 3 seconds at most. A failing action is shown in the timeline too. Disarming while the flow starts no longer leaves a half-started flow behind. Notifications to the phones also stop waiting after 15 seconds.
- **Alarm flow on the phone:** the dashed line and the line to "Alarm ends" now sit exactly under the centre of the plus buttons (they were 3 px to the right).

## [0.38.0] - 2026-11-09

Backups kept in the integration, with a list.

### Added

- **Back up** (Configuration › Alarm system › Backup): one button stores the current configuration (all alarm systems, defaults, notifications; never codes) in the integration. Below, a table lists the backups with the date and the alarm systems: **restore** (with the same confirmation as an import), **download** a single backup as a file, or **delete** it. Up to 10 backups are kept; adding an eleventh drops the oldest. "Export" and "Import" with a file stay.

## [0.37.0] - 2026-11-09

Not released; included in 0.38.0.

Arming and disarming from the overview shows that the alarm system is working.

### Changed

- **Sensors on the phone:** the same table with the tick boxes as on the computer, compact (icons in the header, name, four boxes, arrow), instead of one card per sensor. The entry delay and "Remove sensor" are in the sheet that the arrow opens.
- **Button "Open integration in HA"** is shown in every tab of Configuration again (next to the name at the top), not only in Alarm system.
- **Overview, arming and disarming:** the button switches at once; then the loader (three spinning dots, as elsewhere) appears over the slightly blurred background until Home Assistant reports the new state (at most 4 seconds). Nothing can be tapped meanwhile, so it is clear that the alarm system is working and not hanging.

## [0.36.0] - 2026-11-09

Not released; included in 0.38.0.

A tidier log, especially on the phone.

### Changed

- **Log filters** are labelled ("Period", "Alarm system") and a line with the dates the chosen period covers (for example "Monday, 9 November 2026") makes clear what the list shows.
- **Download** moved to the fixed bar at the bottom as an unobtrusive download symbol, next to the count of events and alarms.

### Removed

- **Export JSON.** The CSV download stays.

### Fixed

- **Sensors on the phone:** the explanation of the switch "Settings per mode" is shown (the bar with switch and tabs scrolls with the page on the phone; on the computer it stays fixed). Now all four places with this switch (sensors, actions, messages, alarm system) show an explanation that changes with the switch.
- **Actions on the phone:** the explanation of the switch "Settings per mode" is shown again (the bar scrolls with the page instead of staying fixed).
- **Table headers stick on the phone too** (overview and sensors): the top row of a table with the labels, filtering and sorting never scrolls away; on the phone the filters scroll away instead and the tables are compact enough to fit without sideways scrolling. The default columns of the overview on the phone are now state, battery and signal (firmware can be added in "View").
- **Sensor sheet on the phone:** only one X instead of two, and the sheet no longer runs 22 px over the right edge (the bar with "Done" was too wide, which shifted the content to the left).
- **Alarm flow:** more space below the plus buttons too (between the plus and the next action).
- **Phone:** the four tabs of the settings per mode (modes and "Always active") sit in two rows instead of overlapping.
- **Several alarm systems at startup:** when Home Assistant loaded two or more alarm systems at once, one of them failed with "Setup error" ("Overwriting panel alarmageddon") and was missing in the panel. The panel is now registered once, safely.
- **Loading with damaged options:** an alarm system no longer fails to load when an entry of the sensor options is damaged (not a dictionary), in the migration of the old "Open sensor when arming" choice or later. The cause of a failed setup is always logged; if an alarm system shows "Setup error", the full entry in the Home Assistant log helps.

## [0.35.2] - 2026-11-09

### Changed

- **Name of the alarm system** (title or dropdown, pencil, "Open integration in HA") moved to the very top, next to the logo, instead of below the tabs. The name (or the dropdown to switch the alarm system, with the pencil to rename) stays visible in every tab of Configuration, including Notifications. The button "Open integration in HA" is only in the tab Alarm system. On the phone the button shows only the icon.

## [0.35.1] - 2026-11-09

### Changed

- **Actions:** the button "Test" moved to the fixed bar at the bottom, next to "Cancel" and "Save" (icon only on the phone).

### Fixed

- **Actions:** the bar with the switch and the tabs now really stays fixed while scrolling (it scrolled away before); on the phone it is compact, without the explanation.
- **Actions on the phone:** the card "Alarm ends" is no longer squeezed into a narrow column.

## [0.35.0] - 2026-11-09

The name of the alarm system can be changed, with a shortcut to Home Assistant.

### Added

- **Name of the alarm system** large and bold at the top of Configuration (Sensors, Actions, Alarm system), with a pencil to rename it. The name changes everywhere in Home Assistant: config entry, device and the name of all entities. A switch "Create new entity IDs from the new name" also renames the entity IDs that still follow the old name (IDs you named yourself stay); automations that use the old ID must be adjusted. A name already used by another alarm system is refused.
- **Button "Open integration in HA"** next to the name: opens the integration page of this alarm system in Home Assistant.
- **Settings per mode for the actions** (Configuration › Actions): the same switch as for sensors, messages and alarm system. Off (default): one action flow, including "Alarm ends", applies to every alarm, in all modes and for always active sensors. On: tabs of the modes and "Always active", each with its own flow. Alarm systems whose flows already differ start with the switch on. Switching off applies the flow of the first mode to all (undo with "Cancel").
- **Filter pills for the events** in the tab Log (All, Alarms, Armed, Disarmed, Arming failed), with counts.

### Changed

- **Tab bars of the settings per mode** (Sensors, Actions, Notifications › Messages, Alarm system) sit left-aligned below the switch. In Sensors the bar with switch and tabs stays fixed while scrolling.
- **With several alarm systems** the name becomes a dropdown of the same size to switch the alarm system (instead of the small dropdown next to the tabs). Notifications apply to all alarm systems and show no name.

## [0.34.2] - 2026-11-09

Not released; included in 0.35.0.

### Fixed

- **Alarm flow:** the dashed line of a step that runs alongside no longer runs through the plus button; the plus button has a little more space above it.

## [0.34.1] - 2026-11-09

Not released; included in 0.35.0.

The scope of the settings per mode is now obvious.

### Changed

- **Settings per mode:** the switch, the tabs and all settings below them sit in one bordered group (Sensors, Notifications › Messages, Alarm system › Times and behaviour), with a line "Everything below applies to <mode> only".
- **Sensor sheet:** a large banner "These settings apply only to <mode>" (or "…while the alarm system is disarmed" in the tab "Always active") replaces the small heading.

## [0.34.0] - 2026-11-09

A tab "Always active" for the settings per mode, and settings per mode for messages.

### Added

- **Tab "Always active"** with the settings per mode of the sensors (Configuration › Sensors, switch on): it has all sensor options for itself and applies while the alarm system is disarmed. The column "Always active" belongs to this tab; the option "Always active" itself never depends on a mode, so a smoke detector cannot be switched off in one mode.
- **Settings per mode for messages** (Configuration › Notifications › Messages): a switch "Settings per mode"; only when it is on, the tabs of the modes appear (there is no tab "All modes", the first mode is chosen) and every mode gets its own on/off, critical, volume and "keep in Home Assistant" for the messages while armed: silent alarm, **sensor unreachable while armed**, entry delay and armed. With the switch off everything applies to all modes; the own values stay saved. Part of the draft and the backup.

- **Settings per mode for the alarm system** (Configuration › Alarm system › Times and behaviour): a switch "Settings per mode", off by default. Off: one set of exit delay, entry delay and confirmation window for all modes. On: the tabs of the modes appear and every mode has its own values. Alarm systems whose modes already differ start with the switch on. Switching off applies the values of the first mode to all modes. Part of the backup.

### Changed

- **"Sensor unreachable while armed"** moved up to the other messages (before it stood under maintenance), so it can differ per mode. "Sensor unreachable" (for a longer time) stays under maintenance.

## [0.33.0] - 2026-11-09

Settings per mode, simplified: the same table, with the settings of the chosen mode.

### Changed

- **Settings per mode work differently** (Configuration › Sensors): the tabs of the modes only appear when the switch "Settings per mode" is on; there is no tab "All modes" any more, and the first mode is chosen. With the switch on, the table has the **same columns as before** (zones of all modes, "Always active", entry delay), so you always see in which modes a sensor is active. The column of the chosen mode and "Always active" (which then applies to this mode) are highlighted. All other sensor options (may be open, bypass, arm as soon as closed, failure counts as alarm, needs a second sensor, silent alarm) are set in the sheet of the sensor, for the chosen mode. With the switch off everything is as before 0.32.0. On the phone the zone buttons of the cards show the chosen mode with a frame. More space around the switch.
- **The origin text** of an option in a mode reads "Basic value (as before switching on)" and "Own value for {mode}" with "back to the basic value".

## [0.32.0] - 2026-11-09

Sensor settings per mode, and "Bypass" is now a setting per sensor.

### Added

- **Settings per mode** in Configuration › Sensors: a switch "Settings per mode" above the table. Off (default): the settings of a sensor apply to all modes, as before. On: the tabs "All modes", "Home", "Away" and "Night" become selectable, and every mode can have its own values for **all** sensor options (always active, may be open, bypass, arm as soon as closed, failure counts as alarm, needs a second sensor, silent alarm). The tab of a mode shows the table with all options as checkboxes (a dot marks an own value of this mode), the sheet of a sensor shows the values of the chosen mode with their origin ("Own value for Away" / "Same as in All modes") and "back to All modes". Without an own value the value for all modes applies, then the default of the sensor type. Switching off keeps the values (they just do not apply). Part of the draft and the backup.
- **New sensor option "Bypass when arming":** if the sensor is open when arming and may not be open, it is skipped until disarmed, instead of preventing arming. It is also part of the defaults per sensor type.

### Removed

- **The setting "Open sensor when arming"** (block or bypass) of the alarm system, in the panel and in the options dialog of Home Assistant. It is now decided per sensor and, if you want, per mode. Existing alarm systems keep their behaviour: a former "Bypass" is moved once to the option "Bypass" of the sensors (per mode, if the modes differed); the old values disappear.

## [0.31.0] - 2026-11-09

Notifications can stay in Home Assistant, "Report only" is now "Silent alarm", and the scroll position no longer jumps.

Not released; included in 0.32.0.

### Added

- **Keep as a notification in Home Assistant** (Configuration › Notifications): every kind of message, alarm and maintenance, can additionally appear in the bell of Home Assistant. It stays until someone dismisses it, independent of the recipients; the same kind replaces its own entry (the alarm message is replaced by "Alarm ended"). The setting can also differ per mode where messages per mode exist. Part of the backup.

### Changed

- **The sensor option "Report only" is called "Silent alarm"** everywhere (option, hints, list).

### Fixed

- **Adding sensors no longer scrolls to the top:** in the window "Add sensors" the list stays where it is when you tick a sensor, and windows keep their scroll position when they are redrawn.
- **Table header and sheet are no longer cut off at the top:** the fixed parts at the top (tabs, sub-tabs, toolbar) no longer cover the first lines; their spacing is part of the parts themselves, so it is the same while scrolling.

## [0.30.0] - 2026-11-09

Display fixes in the sensor table and the action flow.

### Fixed

- **Sensor table:** on a wide screen the table keeps its width and the checkboxes stay in place when the options of a sensor open (the sheet stands beside it). The delete symbol and the arrow stand on one line, the arrow at the far right.
- **Fixed parts at the top** (tabs, sub-tabs, toolbar, column header) no longer slide over each other when scrolling; they are measured again when their height changes (for example when the logo has loaded).
- **Action flow:** the symbols "Alarm begins" and "Alarm ends" are opaque, so the line no longer shines through.

## [0.29.0] - 2026-11-09

Own message values per mode for everything that happens while the alarm system is armed.

Includes the changes from 0.28.0.

### Added

- **Messages per mode** (Configuration › Notifications › Messages): sub-tabs "All modes", "Home", "Away", "Night". The kinds that only occur while armed (**Silent alarm**, **Entry delay**, **Armed**, **Sensor unreachable while armed**) can have their own values per mode (on/off, critical, volume, own test message). Without an own value the value of "All modes" applies; every kind shows its origin ("Own value for this mode" / "Same as in All modes") with "Reset", and "All modes" points to the modes with own values. Part of the draft and the backup, validated by the server.

## [0.28.0] - 2026-11-09

The update function is removed, "Alarm ends" has an own message, and the sensor table shows "Always active".

Not released; included in 0.29.0.

### Removed

- **The whole update function** (Configuration › Updates, the daily check, the entity of HACS, the message "Update available" under Repairs and in the notification kinds, "Install updates automatically", the release notes in the panel and the settings in the backup). Updates run through HACS as for every integration. Old settings and the old message under Repairs disappear by themselves.

### Added

- **"Alarm ends" element** at the end of every flow (Configuration › Actions, per mode) with an optional **own message** when someone disarms: the same options as the alarm message (title and text with placeholders, preview, critical, volume, tap target; no buttons), in a window like the steps, with a test button. The message replaces the standard message "Alarm ended" (same tag, so it replaces the alarm message on the phone). Part of the backup. Whether devices return after the alarm is decided only by "Undo on disarm / acknowledge" in each step.
- **"Always active" as a checkbox** in the sensor table of Configuration › Sensors (and as a button on the phone cards): shows the effective value; a click sets an own value for this sensor.
- **Filter by sensor type** (dropdown) in the sensor list on the overview.
- **Overview stays in view:** with a tall window the cards of the alarm systems, the filters and the column header stay in place when scrolling.

### Changed

- **Sensor table (Configuration):** the arrow and the delete symbol stand side by side, the arrow at the far right; integration and battery columns are gone to keep it clear.
- **Action flow:** the line no longer runs through the cards and ends at "Alarm ends", which has a coloured icon.
- **Volume slider** is at most half as wide; **scroll bars in windows** have more distance to the edge.
- **Windows:** the column header of the tables is no longer covered by the toolbar.
- **"Sensor reports (no alarm)" is now called "Silent alarm"**, and the chapter "Alarm messages" is called "Messages" (Configuration › Notifications).

## [0.27.0] - 2026-11-09

An "Alarm ends" element at the end of every action flow decides what disarming does.

Includes the changes from 0.24.0, 0.25.0 and 0.26.0.

### Fixed

- **The view no longer jumps to the top** when the screen is redrawn (marking sensors, adding sensors, closing a window): the scroll position is kept within the same view, and a window that closes returns to the position where it was opened.

### Added

- **"Alarm ends" element** at the end of every flow (Configuration › Actions, per mode): the choice "On disarm / acknowledge": **Stop, undo the marked steps** (as before, default), **Stop, undo all steps** (all devices the steps changed return to their state before the alarm, whatever each step says) or **Only stop, undo nothing** (all steps stop and alarm sounds fall silent, switched devices stay). The choice is part of the draft, the backup and the data of the alarm system; the default is not stored.

## [0.26.0] - 2026-11-09

Structured windows with a close button and fixed buttons, fixed header with a sortable list, free choice of columns per device, an "Occupancy" filter, and defaults that can be applied to all sensors.

Not released; included in 0.27.0.

### Added

- **Windows (popups) as in Device Panel:** every window has a round close button (x) at the top right, and the buttons at the bottom (Cancel, Apply, Save …) stay in view while the content scrolls. "Cancel", the x and Escape ask "Discard changes?" when something was entered or changed (action step, sensor selection, defaults, new code).
- **Fixed header:** title bar with tabs, sub-tabs, toolbar and the column header of the sensor tables stay in place when scrolling; only the list scrolls.
- **Sort by column:** a click on a column header of the sensor list sorts by it (a second click reverses the order, an arrow shows the direction); every column is sortable (state, battery, forecast, signal, firmware, model, integration, last change, area, zones). Empty values always stay at the end. The header row is more prominent. The choice also appears in the "View" window as a dropdown.
- **Filter "Occupancy":** motion, occupancy and presence sensors have their own filter; "Open" no longer counts them.
- **Tap a sensor row anywhere** in Configuration › Sensors (also a card on the phone) to open its options; checkboxes, switches and buttons in the row keep their function.
- **"Apply to all sensors"** in the defaults per sensor type: deletes the own values of all sensors, so every sensor follows the defaults (with a warning and the number of affected sensors).
- **Logo** of the integration next to the tabs.
- **"Undo on disarm / acknowledge"** (before "Return to previous state on disarm") with a clear hint on every action where it makes sense (switch device, alarm sound, own action with devices). Not for "Scene or script", whose effects cannot be undone in general.

### Changed

- **Alarm sound:** the new step is "Do not wait" by default, so the next step starts at once; existing steps stay as saved.
- **Dropdowns look the same everywhere** (own arrow with distance to the edge); the choice of the alarm system in the configuration is prominent.
- **Wide screens:** the content is at most 1680 px wide, with white space left and right.
- **Push notification dialog** in chapters with a bar in front of the title (message, delivery, tap target, actions); the design is used in all action dialogs.

## [0.25.0] - 2026-11-09

The sensor list on the overview works like the list in Device Panel (own columns on phone and computer), and the alarm lasts until it is acknowledged.

Not released; included in 0.27.0.

### Added

- **Sensor list as in Device Panel:** the list is the default view, on the computer and on the phone. Columns are chosen and ordered separately for the **computer** and the **phone** (View › "For this computer" / "For the phone"), with their own sorting, direction and grouping, and are stored per user in Home Assistant (and in the browser as a fallback). Columns: state, battery, forecast, signal, firmware, model, integration, last change, area, zones. The phone gets a compact set by default (state, battery, signal, firmware).
- **Card layout is optional** on both devices (switch "List / Cards"); cards show the fields chosen for the device.

### Changed

- **The alarm lasts until it is acknowledged:** the state "Alarm" stays until someone disarms, in every mode and also for always-active sensors. The setting "Alarm duration" is removed from the panel, the options dialog and the alarm systems. How long a siren or an alarm sound plays is set in the step of the actions (alarm sound: "Duration"). Disarming still stops all steps and returns the devices. Old values in the options or in a backup are ignored.
- **The preview of the push notification** now stands directly under the placeholders, before the delivery options.
- **Clearer wording for the push notification buttons** (Configuration › Actions, step "Push notification"): the group is called "Actions of the push notification", each entry says that it is a button under the message and what it does. The hint of the alarm sound no longer mentions the alarm duration.
- **The scope "Always active" is removed** from Configuration › Alarm system › "Settings per mode": it only held the alarm duration. The actions for "always active" stay in Configuration › Actions.

## [0.24.0] - 2026-11-09

Not released; included in 0.27.0.

### Changed

- **All tab and selection bars follow the Device Panel design** (the design rule "selection buttons"): equal-width fields with 2 px gap, 3 px padding and 14 px radius, the bar in 7 % text colour over the card colour, the selected field as a capsule in the page background colour with a thin inner border, the selected tab in the accent colour (weight 500). The capsule slides to the new tab in 0.46 s with a slight overshoot and is a little transparent while it moves.
- **Redrawing does not interrupt the slide:** the panel remembers the last position of each capsule and continues from there, also when the bar is redrawn in the middle of the move (no jump back). Without a selected tab there is no capsule. With "Reduce motion" in the system the capsule stands at the target at once. Every bar has its own key, so two bars never share a position.
- **Phone:** tap area at least 44 px, bars fill the width, from five tabs on four columns in rows (three on narrow phones). Small bars (for example the switch List / Cards) stay as wide as their content.
- **"Open sensor when arming" is a dropdown** (Configuration › Alarm system › Behaviour) instead of two tabs: tabs there looked too much like the navigation and were confusing.

### Fixed

- **"Last change" in the sensor list** no longer jumps to the time of the last restart of Home Assistant. Only a change between open and closed counts; "unavailable" and back (restart, radio dropout) does not. Alarmageddon remembers the time itself and, for sensors without a remembered time, reads the history once (recorder, last 90 days); without a real change in that time the list shows "–".


## [0.23.0] - 2026-11-08

Includes the changes from 0.22.0.

### Added

- **Card layout for the sensor list** (Overview): a switch "List / Cards" next to "View". Cards show one small card per sensor with all information of the chosen columns (state, battery, forecast, signal, firmware, model, integration, last change, zones), as a grid and grouped like the list. On the phone the cards are always used and follow the width.
- **Tap target of the alarm message** (Configuration › Actions, step "Push notification"): by default a tap opens the log with the running alarm (what happened when since it went off, the view refreshes every 5 seconds). Alternatively the overview or an own path in Home Assistant (for example `/lovelace/alarm`). The "Open" button uses the same target.
- **"Waits for the end" / "Runs alongside" on every step** of the action flow: a switch on the card changes it with one tap, and after a step that runs alongside the connection to the next step is dashed, so the flow is visible at a glance.
- **Searchable choices** for "Type" and "Action" of an own action: typing filters the list.
- **Sensors to add** (Configuration › Sensors › "Add sensors"): the same filter pills as the sensor list (All, Doors & windows, Motion, More), and a taller search field.
- The log refreshes every 5 seconds while it is open (before only during a running alarm).

### Changed

- **Filter pills are spaced** (also between the rows when they wrap).
- **The chapter "Alarm message" in Configuration › Notifications is gone** (the settings are in the push step, no further hint is needed).

### Fixed

- **The alarm system was forgotten after adding sensors** ("No alarm system yet", and the panel hung): Home Assistant reloads the alarm system when you save, and the side panel was removed and added again meanwhile. The panel now stays in place; the screen keeps the last data and shows the loading indicator (the same as Device Panel: dimmed content, three turning dots) until the reload is done. The side panel only disappears when the last alarm system is removed.

## [0.22.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **Period in the log** (Log tab): "All", "Last 3 hours", "Last 24 hours", "Today", "Yesterday", "Last 7 days", "Last 30 days", "Choose a day …" (jump to a day with the date field) and "Choose a period …" (from, to). With several alarm systems you can also filter by alarm system. The list shows how many events and alarms match. The period is remembered per browser.
- **Export of the log** as CSV (semicolons and BOM, opens correctly in Excel) or JSON. The export contains exactly what the chosen period and alarm system show: the events and the timelines of the alarms (CSV: one row per entry with time, alarm system, type, description, sensor, person and the alarm it belongs to). The list on screen shows the newest 300 events; the export contains all of them.

### Changed

- **The log keeps more:** up to 1000 events and 30 alarms per alarm system (before 50 and 20), so that periods like "Last 30 days" are useful.

## [0.21.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **Icon of the integration in notifications:** every notification of Alarmageddon (alarm, sensors, maintenance, update) carries the icon of the integration. Android shows it as the icon of the notification. iOS always shows the icon of the Home Assistant app; that cannot be replaced by an integration. The icon is served by Home Assistant without login (`/alarmageddon_icon.png`).

## [0.20.0] - 2026-11-08

Not released; included in 0.23.0.

### Changed

- **Alarm message only in the push step** (Configuration › Actions, "Push notification"): critical, volume and the buttons "Open", "Silence siren" and "Disarm" are set there, together with title and text, separately for each mode and push step. In Configuration › Notifications the kind "Alarm" and the chapter "Buttons in the message" are gone; a note with a button leads to the actions.
- **Existing alarm systems keep their behaviour:** a push step without its own values uses the earlier global values (critical, volume, buttons) until you change them in the step.
- **A button only works if the message offers it.** This is derived from the configuration, so it also works after a restart of Home Assistant for a message that is still on the phone.
- **The alarm message cannot be switched off any more:** it always goes out (an earlier "off" for the kind "Alarm" no longer counts). Without a push step in the actions a default message goes out (critical, button "Open").

## [0.19.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **Own title and text for the alarm notification** (Configuration › Actions, step "Push notification", open with the pencil): the default text is in the fields and can be changed as you like. Placeholders `{name}` (alarm system), `{sensor}` (triggering sensor), `{time}` and `{mode}` are inserted with one tap and filled in when the alarm goes off; a preview shows the message with real names. "Restore default text" brings the default back. An unchanged text is not saved, so it keeps following the language of Home Assistant. Buttons, critical and volume come from Configuration › Notifications as before.

## [0.18.0] - 2026-11-08

Not released; included in 0.23.0.

### Changed

- **Alarm sound: duration instead of repetitions** (Configuration › Actions): "How long it may sound" in seconds (with quick choices 10 s, 30 s, 1 min, 5 min), or "Until the alarm system is disarmed", where the tone repeats without end until someone disarms, silences the siren or the alarm duration ends. When the time is up, the media players are stopped so the tone does not trail off. Existing steps with repetitions keep working (shown as the matching number of seconds, saved as before until you edit them).
- **"Silence siren" always works:** the push button now also stops the media players when all steps of the actions have already ended but a tone may still be playing, and works for a sound without end.

## [0.17.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **"Do not wait for this step"** (Configuration › Actions, per step of type switch device, alarm sound, scene or script, own action): the next step starts right away instead of after this one has ended. For a very long alarm sound or a slow device, so the following steps are not held up. Disarming stops steps that run alongside as well. A failing step never stops the others, with or without the option (as before). Steps that run alongside are not resumed after a restart of Home Assistant in the middle of an alarm; the steps after them are.

### Fixed

- **Save bar at the bottom:** on pages with little content (for example an alarm without steps) the bar with "Cancel" and "Save" now sits at the bottom of the window instead of in the middle; the spacing above it is kept.


## [0.16.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **Buttons in the alarm message with their own switches** (Configuration › Notifications, chapter "Buttons in the message"): "Open" (on by default), "Disarm" (off by default, as before) and new "Silence siren" (off by default). "Silence siren" stops all steps of the alarm actions and returns the devices to their previous state; the alarm system stays in alarm until someone disarms it. It only works during a real alarm with running actions, and the recent events and the alarm timeline show it.

### Fixed

- **Own action in the action editor** showed the technical names of Home Assistant (`cover.set_cover_position`, field `speed`). Types, actions, descriptions, field names and choices are now shown in your language, fetched from Home Assistant like its own interface; where Home Assistant has no translation, the name is made readable ("Set cover position").
- **Spacing:** the last element of a page no longer sits directly on the bar with "Cancel" and "Save"; hints, warnings and the "Test message" rows have more room.


## [0.15.0] - 2026-11-08

Not released; included in 0.23.0.

### Changed

- **Unreachable sensors in one place** (Configuration › Notifications, chapter "Maintenance messages"): the two entries "Sensor unreachable while armed" and "Sensor unreachable" are now one card "Sensor unreachable" with two cases, each with its own switch, critical, volume and test message: "While the alarm system is armed" (reported at once, goes to the alarm recipients) and "Out for a long time" (after the set time, also while disarmed, goes to the maintenance recipients). Settings and recipients are unchanged.
- **Better explanations:** "Sensor reports (no alarm)" now says that only this message goes out instead of an alarm, at most one per sensor and minute, and where the option "Report only" is set (per sensor).

## [0.14.0] - 2026-11-08

Not released; included in 0.23.0.

### Changed

- **Sensor list is a choice** (Configuration › Sensors): the list no longer shows every sensor Home Assistant knows, which kept sensors in view that have nothing to do with an alarm system. "Add sensors" opens a window with all sensors Alarmageddon recognises (search, grouped by area); you tick the ones that belong to this alarm system and add them. Each alarm system has its own list.
- **Remove from list:** per sensor with the bin button (or in the sensor sheet). Zones, entry delay and own options of that sensor are cleared; it can be added again at any time.
- **Existing alarm systems:** sensors that are already in a zone or have own options stay in the list; all other sensors have to be added once. Nothing changes for alarm, zones or the overview.
- The list is part of the backup.

## [0.13.0] - 2026-11-08

Not released; included in 0.23.0.

### Added

- **Actions and notifications in the alarm timeline:** every started step of the alarm actions (notification, action with devices, alarm sound, wait) and every notification that goes out during the alarm appears in the Log tab in order with the sensors. Steps of a test run are marked "test".

## [0.12.0] - 2026-11-08

Log as its own tab with a graphical timeline for every alarm.

Includes the changes from 0.7.0, 0.8.0, 0.9.0, 0.10.0 and 0.11.0.

### Added

- **Alarm recording:** every alarm is recorded from the first trigger (entry delay or alarm) until it is acknowledged by disarming. The recording holds the state changes and every change of the sensors of the alarm system (responded, calm again, unreachable, also sensors that only report) with the time. It continues after a restart of Home Assistant in the middle of an alarm. Entry delays that end with disarming are recorded too. At most 20 alarms per alarm system and 300 entries per alarm; with a flapping sensor the first entries (the cause) and the end are kept. The recordings are runtime data and not part of the backup.
- **Log tab** on the start page: every alarm as a card with a timeline (one lane per sensor with a bar for the time it responded, lines for entry delay, alarm and acknowledged, time axis) and the order below it with time of day and time since the start. A running alarm updates every 5 seconds; the newest alarm is open, older ones collapsed.

### Changed

- **Recent events** moved from the overview to the Log tab ("All events", up to 100 across all alarm systems).

## [0.11.0] - 2026-11-08

Not released; included in 0.12.0.

### Changed

- **Action editor rebuilt** (Configuration › Actions): the building blocks are "Push notification", "Switch device", "Play alarm sound", "Wait", "Scene or script" and "Own action". No JSON anywhere.
  - **Switch device** reads what the device can do from Home Assistant: you choose devices (search, chosen ones as tags with an x) and then only see fitting actions (turn on/off/toggle, covers open/close, locks lock/unlock) and, when turning on, the settings the device really supports (brightness, colour temperature, cover position, fan speed, temperature and mode of a thermostat), each with a slider or dropdown. Settings left off stay as they are.
  - **Own action** lists every action of Home Assistant with its fields (text, number with slider, selection, entity dropdown, switch). Required fields are marked and checked. Values of fields the editor cannot show are kept.
  - **Play alarm sound:** media players via search field with tags, the tone as a dropdown, play and pause buttons next to it (clearly marked as a preview on this phone or computer, not on the real system), volume and repetitions as a slider and field.
  - Existing steps are shown in the new blocks without changes to the saved data.
- Search fields in the editor keep the focus while typing; the list opens only while the field is in use.

### Added

- **Test button per step:** runs only this step on the real devices, after a confirmation. The test of the whole workflow stays as before.
- **Reorder by dragging:** every step has a handle; drag it up or down (finger or mouse), arrow keys work too. Dragging is part of the draft like every other change.

## [0.10.0] - 2026-11-08

Not released; included in 0.12.0.

### Changed

- **Settings per mode** (Configuration › Alarm system): choose "Home", "Away", "Night" or "Always active" and set the values of that mode: exit delay, entry delay, alarm duration, behaviour for open sensors and the confirmation window for two-sensor confirmation. "Always active" is the alarm of an always-active sensor (smoke, water) while the alarm system is disarmed and has only the alarm duration. Every mode keeps its own values, also when it is switched off.
- **Existing alarm systems keep their behaviour:** as long as a mode has no value of its own, the common value of earlier versions applies to it.
- **The options dialog of Home Assistant** sets common values: a value you change there applies to all modes afterwards; unchanged values leave the per-mode values alone.
- The backup contains the values per mode.

## [0.9.0] - 2026-11-08

Not released; included in 0.12.0.


Notifications rebuilt: every kind of message has its own settings, and a sensor can report instead of triggering.

Includes the changes from 0.7.0 and 0.8.0.

### Added

- **Settings per kind of message** (Configuration › Alerts): every kind (alarm, sensor reports, sensor unreachable while armed, entry delay, arming not possible, armed, disarmed, low battery, sensor unreachable, update available) can be switched on or off, be critical or not, and has its own volume (iOS). Each kind has its own "Send test message" button, which goes out with its saved settings, so you hear how it sounds.
- **Recipients as a dropdown:** pick a notification service from a dropdown; the chosen ones appear as tags with an x. Separate for alarms and for maintenance. A warning shows when a group has no recipient.
- **Report only** (new option per sensor): if this sensor responds while armed, a message is sent (kind "Sensor reports (no alarm)", critical by default) instead of triggering the alarm. For sensors that often respond without a break-in (pet, sunlight) or whose battery runs low. At most one message per sensor and minute; the recent events show it. Never set by default; also works for "always active" sensors if you choose so.

### Changed

- **Messages in chapters:** Recipients, Alarm messages, Maintenance messages, Buttons in the message.
- **Old settings carry over:** the single "critical" and "volume" of earlier versions become the settings of the alarm and of "sensor unreachable while armed"; switched-off kinds stay off. Backups from earlier versions are read the same way.
- Maintenance messages and the update message are critical only if you switch that on for their kind (default: no).

## [0.8.0] - 2026-11-08

Not released; included in 0.12.0.


New look of the settings like in Device Panel, and nothing gets lost when you switch tabs.

Includes the changes from 0.7.0.

### Changed

- **Settings in chapters:** every chapter has a title with a bar in front (Configuration › Alarm system: Modes, Times, Behaviour, Schedule, Codes per person, Backup; Updates: Version, Settings).
- **Tabs slide:** switching between the tabs of the configuration slides the page in from the side.
- **Nothing gets lost when switching tabs:** each tab keeps its unsaved changes, also when you go to the overview and back. A yellow dot on the tab shows where something is still open; "Cancel" and "Save" stay in each tab. A question only comes where a draft would really be replaced (another alarm system) and when the page is reloaded or closed.

## [0.7.0] - 2026-11-08

Not released; included in 0.12.0.


Updates from the panel, like in Device Panel.

### Added

- **Configuration › Updates:** shows the installed and the latest version (GitHub and HACS), the release notes of all versions in between (in your language, from the changelog) and "Update", which installs the new version through HACS. Home Assistant is never restarted by itself: "Restart now" appears when the new version is on disk, with a confirmation. A dot on the tab shows that something is waiting.
- **Daily check:** asks GitHub once a day (first check at a random time after the start) and reports a new version under Repairs. Can be switched off.
- **Notification "Update available"** to the maintenance recipients, once per version, switchable under Notifications.
- **Install updates automatically:** off by default. Downloads the new version through HACS after the daily check; the restart stays with you. Only the HACS entity of this repository is ever used.
- **Pre-releases:** offered on request (default: yes as long as a pre-release is installed). HACS installs them only with its own "Pre-release" switch; the panel explains this and links to the HACS device.
- The update settings are part of the backup.

## [0.6.0] - 2026-11-08

Schedule for arming and disarming, and the modes of an alarm system are now chosen in the panel.

Includes the changes from 0.3.0, 0.4.0 and 0.5.0.

### Added

- **Schedule:** per alarm system any number of times in Configuration › Alarm system: arm "Home", "Away" or "Night", or disarm, at a set time on chosen weekdays, each time switchable on and off. A running alarm or entry delay is never disarmed or overridden by the schedule (recorded in the recent events). Open sensors block arming as usual and the notification "arming not possible" follows. No code is needed. "Changed by" shows "Schedule". Times missed while Home Assistant was off are not made up.

### Changed

- **Modes freely selectable:** "Home", "Away" and "Night" can each be switched on and off per alarm system in Configuration › Alarm system (before only "Night", and only when setting up or in the options). At least one mode; Apple Home and the overview offer only the modes switched on. A mode switched off keeps its zone and actions. The mode the alarm system is armed in cannot be switched off.

## [0.5.0] - 2026-11-08

Not released; included in 0.6.0.

Maintenance notifications and battery forecast, two-sensor confirmation against false alarms, codes per person and a backup of all settings.


### Added

- **Maintenance notifications:** low battery and sensors that stay unreachable go to the maintenance recipients, for all alarm systems. Each problem is reported once, several at a time in one notification; again only after the battery was replaced or the sensor responded again. Threshold (default 20 %) and time until "unreachable" (default 60 minutes) in Configuration › Notifications. Checked every 15 minutes.
- **Battery forecast:** the sensor list shows when a battery will be low, calculated from the history since the last battery change (recorder, last 90 days). Without enough history no forecast is shown.
- **Two-sensor confirmation:** new option per sensor "Needs a second sensor". While armed such a sensor triggers only if another sensor with this option responds within the confirmation window (default 60 seconds, Configuration › Alarm system). Against false alarms from pets or sunlight. Off by default; sensors without this option still trigger alone, and during the entry delay it does not apply. An unconfirmed trigger appears in the recent events.
- **Codes per person:** any number of personal codes per alarm system in Configuration › Alarm system, optionally linked to a Home Assistant user. "Changed by", the recent events and the notifications show the person. Two persons cannot have the same code. Codes are stored only as a hash and never shown; the main code from the options keeps working.
- **Backup:** export all settings as a file (zones, delays, options per sensor, actions, defaults, notifications) and restore them, with a preview of which alarm systems are found (matched by name). Codes are never part of a backup.

### Changed

- **Low battery threshold** comes from the notifications setting and applies equally to the list, the status tile and the maintenance notification.

### Fixed

- **Recent events:** "arming not possible" was shown as "disarmed".
- **Phone:** the choice "Open sensor when arming" was cut off.

## [0.4.0] - 2026-11-08

Not released; included in 0.6.0.

Alarm actions as a graphical workflow per alarm, own alarm sounds for media players and notifications with critical push messages.


### Added

- **Configuration › Actions:** one workflow per alarm system and alarm ("Home", "Away", "Night" and "always active" for smoke, water, gas). Building blocks: push notification, turn on, turn off, open and close covers, alarm sound on media players, wait, script and any Home Assistant action with own data. Steps can be added at any position, edited, moved and deleted; changes are a draft with "Cancel" and "Save". A workflow with its own push step replaces the automatic alarm notification, so it is not sent twice.
- **Alarm sounds:** five sounds of our own (siren, alarm beep, klaxon, warning, chime) for media players such as Sonos, with preview in the panel, volume and repetitions. The sounds are served by Home Assistant itself; the media player must reach the local URL of Home Assistant.
- **Back to the previous state:** before the first step Alarmageddon saves the state of all devices in the workflow (on/off, brightness, position, volume, source; for Sonos additionally the Sonos snapshot including groups). Disarming or the end of the alarm duration stops all steps and returns marked devices to that state. For alarm sounds this is on by default. This also works after a restart of Home Assistant in the middle of an alarm.
- **Test:** runs the workflow without alarm and stops by itself after 60 seconds at the latest, or with "Stop test". A real alarm cannot be stopped from the workflow, only by disarming.
- **Configuration › Notifications (for all alarm systems):** recipients separately for alarms and maintenance notifications (every `notify` service, for example the companion app), critical alarm notification with volume (iOS: critical, Android: alarm channel), events (alarm, entry delay, armed, disarmed, arming not possible, sensor unreachable while armed) and test notifications.
- **Alarm notification:** with time and triggering sensor, button "Open"; "Alarm ended" replaces the alarm notification on the phone after disarming. A sensor that becomes unreachable while armed is reported as critical.
- **"Disarm" button in the alarm notification:** off by default. iOS asks for Face ID or the passcode, Android does not; the panel warns about this.

## [0.3.0] - 2026-11-08

Not released; included in 0.6.0.

New start page with a sensor list like Device Panel, a configuration area with options per sensor and "ready to arm".

### Added

- **Options per sensor:** "always active" (smoke, water, gas trigger even when disarmed), "may be open when arming" (for example a motion sensor on the way to the door), "arm as soon as closed" (closing the front door ends the exit delay after a few seconds), "failure counts as alarm" (unreachable while armed triggers). Without an own value the default of the sensor type applies.
- **Defaults per sensor type:** door, window, motion, smoke/water/gas, glass break/vibration/tamper and other, for all alarm systems. Proposal: doors "arm as soon as closed", motion "may be open when arming", smoke/water/gas "always active", glass break/vibration/tamper "failure counts as alarm".
- **Ready to arm:** one entity per mode (for example "Ready to arm away") with the blocking sensors as attribute; the overview shows "Ready for" per mode.
- **Start page:** at the top the control of all alarm systems and a status tile ("All good" or warnings such as low battery and unreachable sensors; a tap filters the list). Below a list of all assigned sensors with search, filters (problems, open, low battery, unreachable, alarm system, area) and a view setting (columns, grouping, sorting, remembered per browser). Columns: area, zones, state, battery, signal (dBm or LQI), firmware, manufacturer/model, integration, last change.
- **Configuration › Sensors:** the grid of zones as before, with a side sheet per sensor (zones, entry delay, options with origin "default" or "own value" and reset), on the phone as a sheet from the bottom. Button "Defaults" for the defaults per sensor type.
- **Configuration › Alarm system:** night mode, exit delay per mode, entry delay, alarm duration and the behaviour for open sensors, directly in the panel.
- **Sensor failure while armed** is recorded in the recent events.

### Changed

- **Panel tabs:** "Overview" and "Configuration" (before "Overview" and "Sensor groups").

## [0.2.0] - 2026-11-08

Side panel with an overview of all alarm systems and graphical sensor groups.

Includes the changes from 0.1.0.

### Added

- **Side panel "Alarmageddon":** added automatically with the first alarm system, removed with the last one. Only for administrators. Works on a desktop monitor and in the companion app on the phone.
- **Overview:** one card per alarm system with state, mode switch (Off, Home, Away, Night), open sensors, unreachable sensors and low batteries (below 20 %). A countdown shows the remaining exit or entry delay. During an alarm a red band with "Disarm" stands at the top. The panel asks for the code only when needed (a default code in Home Assistant works without input).
- **Recent events:** who armed or disarmed which alarm system and which sensor triggered, stored per alarm system (last 50).
- **Sensor groups:** a table with one column per zone and a switch for the entry delay. Drag across several boxes to set them all at once, "All" sets a whole column, with search and filters (doors & windows, motion, other). Sensors are grouped by area, with integration and battery. On the phone: one card per sensor with zone buttons. Changes are a draft with "Cancel" and "Save"; leaving with unsaved changes asks first.
- **Sensors of any integration:** the panel offers all binary sensors of a fitting device class (door, window, motion, smoke, water, glass break and more). The battery comes from the battery sensor of the same device.
- **Glass break:** binary sensors with the new device class "glass break" (Home Assistant 2026.10) are offered as well.

## [0.1.0] - 2026-11-08

Not released; included in 0.2.0.

First pre-release: the alarm core with Apple HomeKit support. The graphical setup in the side panel follows in a later version.

### Added

- **Alarm system as entity:** an `alarm_control_panel` with the modes "Home" and "Away", optionally "Night" (off by default), exit delay per mode, entry delay for chosen sensors (for example the front door) and alarm duration (0 = until disarmed).
- **Several alarm systems:** one entry per alarm system, each with its own device. Names must be unique.
- **Apple HomeKit:** works with the HomeKit Bridge of Home Assistant. Apple Home offers "Home", "Away", "Off" and, with night mode on, "Night". Tested with the real HomeKit Bridge.
- **Zones:** one entity per zone, on as soon as a sensor of the zone is open.
- **Open sensor when arming:** block arming or bypass the open sensors until disarmed.
- **Code:** optional, 4 to 8 digits, stored only as a hash, optionally also required to arm. Locked for one minute after five wrong codes. The default code from the entity settings of Home Assistant is supported.
- **Restart:** state, delays and alarm continue after a restart or when the options change. An entry delay that ran out during the restart becomes an alarm. A sensor that comes back from "unavailable" as open does not trigger.
- **Languages:** English and German.

[2.60.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.60.0
[2.59.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.59.0
[2.57.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.57.0
[2.56.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.56.0
[2.54.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.54.0
[2.53.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.53.0
[2.52.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.52.0
[2.51.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.51.0
[2.49.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.49.0
[2.48.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.48.0
[2.47.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.47.1
[2.47.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.47.0
[2.46.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.46.0
[2.45.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.45.0
[2.43.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.43.0
[2.42.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.42.0
[2.41.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.41.0
[2.40.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.40.0
[2.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.39.0
[2.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.38.0
[2.37.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.37.1
[2.37.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.37.0
[2.36.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.2
[2.36.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.1
[2.36.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.0
[2.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.34.0
[2.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.33.0
[2.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.32.0
[2.31.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.31.0
[2.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.30.0
[2.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.29.0
[2.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.27.0
[2.25.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.25.0
[2.24.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.24.0
[2.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.23.0
[2.22.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.22.0
[2.21.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.21.0
[2.20.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.20.0
[2.19.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.19.0
[2.18.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.18.1
[2.17.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.3
[2.17.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.2
[2.17.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.1
[2.17.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.0
[2.16.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.16.0
[2.15.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.15.0
[2.14.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.14.0
[2.13.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.3
[2.13.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.2
[2.13.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.1
[2.13.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.0
[2.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.12.0
[2.8.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.8.0
[2.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.6.0
[2.5.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.5.1
[2.5.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.5.0
[2.4.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.4.0
[2.3.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.3.0
[2.2.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.2.0
[2.1.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.3
[2.1.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.2
[2.1.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.1
[2.1.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.0
[2.0.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.0.1
[2.0.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.0.0
[1.189.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.2
[1.189.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.1
[1.189.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.0
[1.188.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.2
[1.188.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.1
[1.188.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.0
[1.187.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.187.0
[1.186.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.186.0
[1.185.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.4
[1.185.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.3
[1.185.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.2
[1.185.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.1
[1.185.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.0
[1.184.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.184.0
[1.183.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.183.1
[1.183.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.183.0
[1.182.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.182.0
[1.181.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.181.1
[1.181.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.181.0
[1.180.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.180.0
[1.177.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.177.0
[1.176.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.176.0
[1.175.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.175.0
[1.173.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.173.0
[1.172.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.172.0
[1.171.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.171.0
[1.170.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.170.0
[1.168.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.168.1
[1.168.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.168.0
[1.167.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.167.0
[1.166.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.166.0
[1.165.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.165.0
[1.164.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.164.1
[1.164.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.164.0
[1.162.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.162.0
[1.161.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.161.0
[1.160.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.160.0
[1.159.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.159.0
[1.158.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.158.0
[1.157.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.157.0
[1.156.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.156.1
[1.156.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.156.0
[1.154.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.154.0
[1.150.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.150.0
[1.148.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.148.0
[1.147.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.147.0
[1.146.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.146.0
[1.145.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.145.0
[1.143.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.143.0
[1.142.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.142.0
[1.141.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.141.0
[1.140.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.140.0
[1.139.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.139.1
[1.139.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.139.0
[1.138.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.138.0
[1.135.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.135.0
[1.133.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.133.0
[1.132.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.132.1
[1.132.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.132.0
[1.128.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.128.0
[1.126.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.126.0
[1.124.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.124.0
[1.123.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.123.0
[1.122.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.122.0
[1.121.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.121.0
[1.120.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.120.0
[1.119.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.119.0
[1.118.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.118.0
[1.117.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.117.0
[1.116.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.116.0
[1.115.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.115.0
[1.114.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.114.0
[1.113.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.113.1
[1.113.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.113.0
[1.112.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.112.1
[1.112.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.112.0
[1.111.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.111.0
[1.110.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.110.0
[1.109.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.109.0
[1.108.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.108.0
[1.107.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.107.0
[1.106.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.2
[1.106.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.1
[1.106.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.0
[1.105.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.105.1
[1.105.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.105.0
[1.104.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.104.0
[1.103.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.103.0
[1.102.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.102.0
[1.101.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.101.0
[1.100.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.100.1
[1.100.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.100.0
[1.99.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.99.0
[1.98.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.98.0
[1.97.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.97.0
[1.95.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.95.0
[1.94.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.94.0
[1.93.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.93.0
[1.92.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.3
[1.92.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.2
[1.92.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.1
[1.92.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.0
[1.91.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.91.1
[1.91.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.91.0
[1.90.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.90.0
[1.89.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.89.0
[1.88.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.88.0
[1.86.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.2
[1.86.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.1
[1.86.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.0
[1.85.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.85.0
[1.84.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.84.0
[1.83.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.83.0
[1.82.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.82.0
[1.79.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.79.0
[1.78.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.78.0
[1.77.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.77.0
[1.76.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.76.1
[1.76.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.76.0
[1.75.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.3
[1.75.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.2
[1.75.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.1
[1.75.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.0
[1.74.6]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.6
[1.74.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.5
[1.74.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.4
[1.74.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.3
[1.74.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.2
[1.74.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.1
[1.74.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.0
[1.71.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.71.0
[1.70.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.70.0
[1.69.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.69.0
[1.68.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.68.0
[1.67.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.67.0
[1.66.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.66.1
[1.66.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.66.0
[1.65.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.65.0
[1.63.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.63.0
[1.62.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.62.0
[1.61.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.61.0
[1.60.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.60.0
[1.59.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.59.0
[1.57.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.57.0
[1.55.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.55.0
[1.54.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.54.0
[1.53.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.53.0
[1.52.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.52.0
[1.51.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.51.0
[1.48.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.48.1
[1.48.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.48.0
[1.46.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.46.1
[1.46.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.46.0
[1.45.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.45.0
[1.44.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.44.0
[1.43.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.5
[1.43.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.4
[1.43.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.3
[1.43.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.2
[1.43.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.1
[1.43.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.0
[1.42.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.42.0
[1.41.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.41.0
[1.40.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.40.0
[1.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.39.0
[1.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.38.0
[1.37.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.37.0
[1.36.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.36.1
[1.36.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.36.0
[1.35.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.5
[1.35.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.4
[1.35.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.3
[1.35.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.2
[1.35.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.1
[1.35.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.0
[1.34.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.4
[1.34.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.3
[1.34.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.2
[1.34.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.1
[1.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.0
[1.33.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.33.1
[1.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.33.0
[1.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.32.0
[1.31.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.31.0
[1.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.30.0
[1.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.29.0
[1.28.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.28.0
[1.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.27.0
[1.25.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.25.0
[1.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.23.0
[1.20.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.20.0
[1.19.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.19.0
[1.18.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.18.1
[1.18.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.18.0
[1.17.12]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.12
[1.17.11]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.11
[1.17.10]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.10
[1.17.9]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.9
[1.17.8]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.8
[1.17.7]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.7
[1.17.6]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.6
[1.17.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.5
[1.17.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.4
[1.17.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.3
[1.17.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.2
[1.17.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.1
[1.17.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.0
[1.16.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.16.0
[1.15.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.15.0
[1.14.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.14.0
[1.13.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.3
[1.13.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.2
[1.13.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.1
[1.13.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.0
[1.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.12.0
[1.11.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.11.0
[1.10.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.2
[1.10.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.1
[1.10.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.0
[1.9.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.9.0
[1.8.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.8.0
[1.7.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.7.0
[1.6.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.5
[1.6.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.4
[1.6.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.3
[1.6.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.2
[1.6.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.1
[1.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.0
[1.5.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.5.0
[1.3.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.3.0
[1.0.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.0.0
[0.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.39.0
[0.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.38.0
[0.35.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.2
[0.35.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.1
[0.35.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.0
[0.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.34.0
[0.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.33.0
[0.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.32.0
[0.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.30.0
[0.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.29.0
[0.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.27.0
[0.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.23.0
[0.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.12.0
[0.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.6.0
[0.2.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.2.0
