# REBUILT Fuel Sandbox

**[Play the simulator online](https://svperlight-web.github.io/fuel-lab/)** · [Open the lightweight view](https://svperlight-web.github.io/fuel-lab/?view=lite)

Open the public link on a phone, tablet, or computer. Touch controls appear on touchscreens. **Menu → Settings → Use lightweight graphics** opens the same practice modes with a top-down view. The game also switches to that view if WebGL cannot start or if the graphics context is lost.

## Physics update · v84

In **Menu → Settings → Simulation physics**, select a profile. It takes
effect on the next robot selection, reset or match. The same choice applies
to both graphics modes and is saved on the device.

- **Gameplay (fast)**: existing Rapier contacts and geometry-guided transport,
  plus a representative current-limited DC drivetrain and mechanism model.
  Gearing, tire traction, roller inertia, resistance and flywheel energy loss
  now affect drive and mechanism behavior.
- **Detailed contacts (experimental)**: adds compliant hopper contacts, force-limited
  floor-to-intake contact, short direct roller handoff rather than whole-hopper
  pocket search, load-sensitive guide acceleration/stalls and flywheel speed
  effects on launch. Ball dimensions are unchanged when unloaded; loaded
  foam can yield up to 4.5 mm radially in the local hopper world. Detailed solo
  runs are unranked. It uses additional solver iterations, so lower-powered
  devices may prefer Gameplay.

This is a browser-native adaptation of ideas from
[CadCove-FRC](https://github.com/gfleming1992/CadCove-FRC), not a port of
its native Rust or WPILib runtime. Fuel Lab retains its Three.js display,
Rapier WebAssembly backend and approximated CAD-derived guides. Rollers and
chutes do not yet have complete individually meshed contact physics; the foam
model is lumped contact compliance, not a full deformable mesh. No motor or
foam parameters have been calibrated against a particular real robot.
The existing nominal 136 mm ball size is unchanged in both modes.

Run `node tests/contact-transport.mjs`, `node tests/mechanism-physics.mjs`,
and `node tests/foam-test.mjs --benchmark` for contact, motor, and foam checks.
Both profiles passed an intake-to-launch check for all 12 robots in Chromium.
A separate 48-piece staged input stress test exercised Downpour, Asura and
Simbot Tim; both profiles retained their loaded fuel within the respective
rigid/compliant envelope and emptied the hopper. These are simulated
observations, not measured team capacities or hardware certification.

## Arena update · v83

- **2v2 practice** gives you a teammate and two opposing route-following robots. These simplified drivers use the shared fuel supply and shoot at active hubs. Their chassis use kinematic collision bodies. Team scores include partner contributions.
- **Tower climb** runs for 30 seconds. In this drill or the last 30 seconds of 2v2, drive to your own tower around the center of your alliance wall. Stop within about a meter. Hold H, controller Start or the Climb button for one to three levels. Each level adds 10 points. Release after a full level to latch. This assisted climb uses a height constraint, with no simulated hook mechanism. Try Center spawn and reverse about a meter.
- **Robot POV** is a chassis-mounted 3D camera. In Settings, select a team under Robot drivetrain and choose a motor response and gear reduction. The profiles trade torque for speed and are estimates. Start a fresh session to apply changes. Custom profiles are excluded from ranked solo records.
- **Online duel** pairs two players for a 60-second score race on parallel Blue fields. Each player sees the other as a translucent marker. Pick a robot first, expand Online duel, and choose Find opponent. Leave the code blank for quick pairing, or agree on a 4–24 character alphanumeric code. The queue pairs the first two entrants sharing the same code, without skill ratings. Use a fresh code for each pair. Neither authentication nor server-verified scoring is provided. Stay in the match until both results arrive. Independent simulations can finish at different times.
- Online duels use PeerJS 1.5.5 (see peer-LICENSE.txt) and its public signaling service only when requested. The peer learns your network address. Restricted networks may block WebRTC. An optional club relay uses a WebSocket connection instead. Both players enter the same trusted WSS origin in Club relay. A relay operator can see the room, position and score data. No club relay is hosted by this static site.
- To run a private relay, install `websockets==16.0` in a Python 3.11+ virtual environment, run `python3 relay.py`, then reverse-proxy the /duel/ path to 127.0.0.1:9012 with WebSocket upgrades and TLS. Restrict access to your club at the proxy. For local testing only, open the game on 127.0.0.1 and use ws://127.0.0.1:9012.

## Driver practice in v82

Open **Play**, select a team and choose a session in the garage. All sessions start with a three-second countdown. You drive the robot in Auto.

| Session | Duration | What to practice |
| --- | --- | --- |
| Solo match | 2:40 | Plan cycles around hub shifts. Standard solo runs save to the local leaderboard. |
| Auto sprint | 0:20 | Try different starting positions and compare time to first score. |
| Cycle drill | 1:00 | Repeat pickup and scoring trips with the hub active throughout. |
| Outpost drill | 1:30 | Collect fuel near your alliance wall. The outpost releases its staged inventory at 0.6-second intervals when the exit is clear. |

**Race a ghost** uses your best completed v82 run for the same robot, session and alliance, or a Fuel Lab ghost JSON file saved from another results screen. Files may use a different team. The mint marker cannot collide or pick up fuel. Ghosts use the recorded hub shift order. Ghost races and short drills stay off the solo leaderboard. Practice records stay in this browser and may be cleared with site data.

**Review route** on the results screen shows your gold path and, in a race, the mint reference path. Drag the time slider to inspect points and onboard fuel. Launches include passes. Press **B** for live score detail unless you bound B to a driving control.

**Settings → Drive tuning** saves your command speed, turn rate, release braking and controller stick exponent. Follow camera uses the chase direction in 3D and screen up in Lite. Alliance wall always drives forward from your wall toward midfield. Robot nose follows the chassis. The 3D driver station has a fixed viewpoint and tracks the robot. The obstacle fade option also lets the chase camera move closer when a wall or hub would block its view.

The motor response accounts for the estimated inertia of onboard fuel and the available traction on slopes. The tuning is a simulation approximation. Solo leaderboard matches remain fuel-only.

Use **Free camera** to look around while the robot still drives normally. Drag to look, use arrow keys to fly (Alt + arrows if you bound the arrows to driving), and use Page Up/Down or scroll for height and distance. On touchscreens, drag to look; use two fingers to pan or pinch. The lightweight view pans and zooms from above. Tap **Free camera** again, or choose a follow camera, to go back.

Fuel rolls on each hopper's support geometry, queues at its feeder, and follows that robot's modeled chute and outlet. The garage's load figures are measured examples, not capacity caps: pickup continues only while a whole ball can clear the inlet and find room. A flexible net responds to balls pressing on it.

The fuel model uses a 136 mm simulated diameter (previously 142 mm) at all times. The flexible ceiling now measures clearance against that same sphere; it cannot pass through a rigid panel. Garage benchmarks are observed sandbox loads, not artificial fill limits, and may differ from FRS estimates or physical robots.

For offline play, open **Menu → Settings → Save for offline play** while connected and wait for the confirmation. Reopen the same link on that browser and device. The download includes every robot and the REBUILT field. Saved copies refresh when the browser reconnects and keep the last complete version until the new download finishes. A browser can remove its offline data when storage runs low.

GitHub Pages publishes automatically when changes reach the [playable repository’s main branch](https://github.com/svperlight-web/fuel-lab/tree/main). The [source repository](https://github.com/svperlight-web/simulation_files) receives the same release.

Run `node tests/timing.mjs` and `node tests/practice.mjs` for the timing and practice checks.

Run `python3 -m http.server 8770 --bind 127.0.0.1` from this folder and open http://127.0.0.1:8770. Running a local server lets the browser load the robot assets and physics engine. The local package includes the field model. GitHub Pages can load the same model from its pinned FortFRC source commit.

| Xbox-style controller | Keyboard | Action |
| --- | --- | --- |
| Left stick | WASD | Drive in selected reference frame |
| Right stick | Q / E | Turn |
| LT | Left Shift | Intake fuel |
| Y | R | Open hopper |
| X | X | Stow hopper and intake |
| LB | C | Cycle 5000 between both, large and small intakes |
| RT | Space | Spin up and shoot |

The menu includes robot selection, an endless sandbox, a REBUILT practice layout, saved button and keyboard mappings, stick deadzone, and audio volume. Intake opens the selected mechanism and holds the open position until stowed.

Floor fuel and launched shots use rigid-body physics. The intake searches for a clear opening, and the roller guide releases accepted fuel as soon as the ball clears the lip. A chassis-local physics world controls ball spin, impacts, rolling, and motion over bumps or during turns. Its moving wall colliders bound the hopper. The HUD shows the onboard count.

Shooter lanes follow separate paths through the pickup, throat, and outlet. Hold Shoot in field practice to turn a fixed shooter toward the nearest hub. Turrets aim independently while you drive. Funnel and outlet positions, hopper walls, and launcher trajectories use simplified geometry.

The REBUILT practice layout includes perimeter walls, hubs, ramps, trenches and simplified towers, outposts and depots. The garage shows configured drive and fire rate targets. The garage shows each robot’s measured REBUILT pile load alongside public FRS or team figures when available. Fuel Lab checks usable space as fuel enters the hopper.

References for the handling targets are [MoSim’s REBUILT trailer](https://www.youtube.com/watch?v=Nxmr45kVbKY), [MoSim’s drivetrain documentation](https://docs.mosimulator.com/modding/mechanisms/drivesetup/), and [the official changelog](https://github.com/MoSimulator/MoSimulator-Public/releases). The game, interface, and physics code were built separately.

Turreted robots hold a world direction while the chassis turns in the sandbox. In REBUILT practice each turret aims independently using the nearest hub’s modeled AprilTag and the offset to the scoring opening. The turret waits until its outlet is aligned, then launches a simulated arc through the opening. Feeder outlets rotate with the turret pivots. Fixed drums and dumpers follow chassis heading.

Trenches and individual driver stations fade when they block the view of the robot. The field remains solid during the fade.

The field model and staged fuel come from the FortFRC December 7 package. See FORT-FIELD-SOURCE.txt and LICENSE-fort-field.txt. The checker carpet is rendered separately and the field shares the existing regulation-scale collision volumes. Wide dumpers feed continuously through their measured outlets, with up to four balls in the feed guides at a time.

## REBUILT pile test

The browser drove each robot through the same staged fuel piles, turned with the load, and emptied through the shooter. The counts are settled loads from those passes. FRS and team figures describe published estimates or match loads.

| Robot | v45.4 | v45.5 | Reference fuel count |
| --- | ---: | ---: | --- |
| 581 · Blazing Bulldogs | 32 | 34 | — |
| 1114 · Simbot Tim | 29 | 28 | ~90 FRS |
| 1425 | 18 | 22 | — |
| 1678 | 31 | 37 | ~85 FRS |
| 1690 · Orbit | 26 | 27 | ~50 FRS |
| 1706 | 22 | 28 | ~60 FRS |
| 4915 | 13 | 16 | — |
| 5000 · Icarus | 12 | 15 | ~60 FRS (Icarus 2.0) |
| 6328 · Darwin | 29 | 35 | ~75 team (net hopper) |
| 7769 · CHUNK | 37 | 39 | ~75 FRS, 50–60 team match load |
| 9072 · Asura | 14 | 14 | 45 team |

[FRS REBUILT garage](https://rebuilt.frsim.com/) · [Darwin technical binder](https://drive.google.com/file/d/1jdVGivUltPaQ3_wGDXRlkQZBLpTBDL2V/view) · [CHUNK team release](https://www.chiefdelphi.com/t/frc-7769-cad-tech-slides-chunk/521008) · [Asura team release](https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421)

### 6800 Downpour

Downpour pairs a folding intake with a sliding hopper with a net, and adjustable shooter hood. The browser model is adapted from [Valor 6800’s published Downpour CAD](https://www.chiefdelphi.com/t/frc-6800-valor-2026-robot-cad-release/520715). A quick touchscreen Shoot tap queues a shot when loaded. The hood rises as the flywheel spins up and returns to rest afterward. A held shot uses uneven feed spacing and slightly varied arcs. Mechanism timing and shot tuning are simulator estimates; this version scores in one direction and omits the climber.
