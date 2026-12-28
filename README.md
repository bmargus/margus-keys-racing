# Margus Keys Racing — experimental multiplayer build

A retro-inspired original family kart racer with a custom perspective-rendered tropical scene. Track layouts, buildings and roadside signs are stylized, fictional interpretations, not accurate street maps or literal reproductions of businesses. The game is designed to test accessibility and multiplayer mechanics; it is not a medical or driving simulator.

## Run locally
Install Node.js 18 or newer, unzip, open Terminal in the project folder, run `npm start` and visit http://localhost:3000. No dependencies are needed. For multiplayer, use separate browsers/devices against the same reachable server. Run `npm test` for the automated integration tests.

## Render
Create a new GitHub repository and upload the files at the project root. On Render create a Node Web Service linked to that repository, using build command `npm install` and start command `npm start`. The included render.yaml may also be used as a Blueprint. Use one server instance; state is in memory, so a restart or redeployment clears the lobby. No external database or environment credentials are needed.

## Play
Choose Brad, Jarrett, Quinn, or enter a guest name. All players open the same URL; no room codes. The first active racer is host and selects one of three courses, laps, overall pace, CPU count/skill. Eight total seats (humans take priority). The host starts the race and returns everyone to the lobby. Guests cannot join an underway race, but can join the next lobby. If a player disconnects, their kart coasts to a stop; the same tab can reconnect using its session token. If a host goes offline the next active player becomes host. The lobby is intentionally shared among everyone with the URL, not a private authenticated room, so share it only with invited players.

## Controls
- Adaptive Controller: Bluetooth, press a button and wait for detection. Select Adaptive/gamepad. Left X axis steers by default.
- Keyboard: left/right or A/D steer; up/W throttle; Space uses item.
- Mouse: move horizontally inside the racing view to steer; left-click throttle and right-click item.
- Automatic acceleration and automatic item use default on; either can be disabled. Controller buttons and axis assignment can be changed independently, along with sensitivity, dead zone, smoothing, centering and steering assistance. Local storage saves per-driver profiles when available.
- Pause my kart stops your kart only; other players continue. Escape toggles personal pause. Hidden tabs stop the local kart. The shared race can be set to Relaxed pace to allow more reaction time.
- Hit diamonds for Turbo, Shield or Splash. Ramps give a short boost and jump animation. Off-road slows the kart; no elimination.

## Included courses
Islamorada Grand Prix: village streets, tight corners and resort boulevards. Wahoo's, Theater of the Sea, Cheeca Lodge & Spa, Morada Bay, Islamorada Fish Company, Lazy Days, Bud & Mary's, Alligator Reef Lighthouse.
Robbie's Tarpon Run: narrow mangrove stretches, wooden docks, five ramps and two optional dock bypass lanes with a progress bonus. Robbie's, Hungry Tarpon, Habanos, tarpon feeding docks and reef lighthouse.
Dolphin Dash: wide, fast, sweeping ocean bridges and animated dolphins. Dolphin Research Center, Grassy Key, Overseas Highway, dolphins.
Offshore pontoon, tropical scenery and a stylized white shepherd roadside cameo.

## Verification and limitations
Automated server tests cover multiple clients, permission checks, racer cap, input handling, power-ups, finishing, lobby return, reconnection and host transfer. Client logic and canvas drawing calls were checked with simulated inputs. Physical-controller and visual browser playtesting still required. This version uses a pseudo-3D perspective canvas renderer, not a full polygonal 3D engine; Dock bypass lanes are optional faster lanes within the course rather than separate mapped routes. No music or external assets are included. Course tests cover distinct geometry, course-specific rendering paths, dock shortcuts and simulated gamepad input.
