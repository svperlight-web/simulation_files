# REBUILT Fuel Sandbox

**[Play the simulator online](https://svperlight-web.github.io/fuel-lab/)** · [Open the lightweight view](https://svperlight-web.github.io/fuel-lab/?view=lite)

Open the public link on a phone, tablet, or computer. Touch controls appear on touchscreens. **Menu → Settings → Use lightweight graphics** opens the same practice modes with a top-down view. The game also switches to that view if WebGL cannot start or if the graphics context is lost.

For offline play, open **Menu → Settings → Save for offline play** while connected and wait for the confirmation. Reopen the same link on that browser and device. The download includes every robot and the REBUILT field. A browser can remove its offline data when storage runs low.

Run `python3 -m http.server 8770 --bind 127.0.0.1` from this folder and open http://127.0.0.1:8770. Running a local server lets the browser load the robot assets and physics engine. The local package includes the field model. GitHub Pages can load the same model from its pinned FortFRC source commit.

| Xbox-style controller | Keyboard | Action |
| --- | --- | --- |
| Left stick | WASD | Field-relative drive |
| Right stick | Q / E | Turn |
| LT | F | Intake fuel |
| Y | H | Open hopper |
| X | X | Stow hopper and intake |
| LB | C | Cycle 5000 between both, large and small intakes |
| RT | Space | Spin up and shoot |

The menu includes robot selection, an endless sandbox, a REBUILT practice layout, saved button and keyboard mappings, stick deadzone, and audio volume. Intake opens the selected mechanism and holds the open position until stowed.

Floor fuel and launched shots use rigid-body physics. The intake searches for a clear opening, and the roller guide releases accepted fuel as soon as the ball clears the lip. A chassis-local physics world controls ball spin, impacts, rolling, and motion over bumps or during turns. Its moving wall colliders bound the hopper. The HUD shows the onboard count.

Shooter lanes follow separate paths through the pickup, throat, and outlet. Hold Shoot in field practice to turn a fixed shooter toward the nearest hub. Turrets aim independently while you drive. Funnel and outlet positions, hopper walls, and launcher trajectories use simplified geometry.

The REBUILT practice layout includes perimeter walls, hubs, ramps, trenches and simplified towers, outposts and depots. The garage shows configured drive and fire rate targets. Modeled hopper capacities are estimates based on the usable space in the supplied assets.

References for the handling targets are [MoSim’s REBUILT trailer](https://www.youtube.com/watch?v=Nxmr45kVbKY), [MoSim’s drivetrain documentation](https://docs.mosimulator.com/modding/mechanisms/drivesetup/), and [the official changelog](https://github.com/MoSimulator/MoSimulator-Public/releases). The game, interface, and physics code were built separately.

Turreted robots hold a world direction while the chassis turns in the sandbox. In REBUILT practice each turret aims independently using the nearest hub’s modeled AprilTag and the offset to the scoring opening. The turret waits until its outlet is aligned, then launches a simulated arc through the opening. Feeder outlets rotate with the turret pivots. Fixed drums and dumpers follow chassis heading.

Trenches and individual driver stations fade when they block the view of the robot. The field remains solid during the fade.

The field model and staged fuel come from the FortFRC December 7 package. See FORT-FIELD-SOURCE.txt and LICENSE-fort-field.txt. The checker carpet is rendered separately and the field shares the existing regulation-scale collision volumes. Wide dumpers feed continuously through their measured outlets, with up to four balls in the feed guides at a time.
