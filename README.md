# Skyline Air Racing

Dependency-free WebGL flight game with eight armed aircraft, solo flight, practice targets, and room-based three-lap combat races for 2–5 pilots.

## Racing the archipelago

Choose **Stunt circuit** or **Classic** before starting a solo race or creating a room. The host sets the format. Classic keeps the short, randomized eight-gate race. Stunt circuit follows 41 gates over roughly 47 km per lap. A shared seed varies the route, tunnel colours and timing of the obstacles. Both formats run for three laps. Free flight has the expanded world without the course structures.

- Press Space and hold W to rotate. After liftoff, use small corrections to line up the cyan flight path marker with the gold gate. The next gates are blue.
- Press G or tap **Assist** to toggle help with steering and speed in the stunt race. The director follows the course when you release the controls. Each control overrides its own assist. Takeoff remains manual.
- Enter the vertical loop at gate 7. The boost corridor carries the jet around the inversion. Steer within the rings using pitch and bank, then resume normal flight after gate 11.
- Aim for the centre of the fans and the opening between the moving barriers. Allow for crosswind near the mountains. Slow to around 460 km/h before the climbing spiral. The checkered arch marks the lap line and finish.
- An impact resets you to the last cleared gate. Press R to retry immediately. Flying past a missed gate or too far off course triggers recovery.
- The display settings offer Day, Sunset, Night and a continuous lighting cycle. High detail includes ray-marched clouds and district shadows. When depth textures are supported the compositor adds screen-space water reflections, ambient occlusion, sun shafts, lens streaks, wing condensation and speed blur. Performance mode uses a simpler sky and skips the compositor.

The new islands use sampled ridged noise. Their triangles and the collision surface use the same heights. New building collisions use conservative footprints, so the space underneath the viaduct and around stepped roofs is restricted. Stunt structure collisions use local clearance volumes sampled along the flight segment. Decorative lights and distant guide rings are visual cues. The flight client handles physical contact, while the room service checks ordered 3D gate crossings.

## Racing with friends

Open Multiplayer, choose a name and jet, then select Create room. Copy the invite link from the lobby. Friends can open it to prefill the code or use Multiplayer and type the code manually. The URL contains only the six-character invitation code. Each pilot chooses Join room. The host starts after everyone has joined. Rooms allow two to five players and close to new pilots at the start.

On supported networks, leave **Direct flight updates** checked. The lobby shows which peers have connected. The HUD shows the number of active direct links, or SERVER when the HTTP fallback is in use. Distant rivals stay at the edge of the radar, and firing pilots pulse amber. Each pair exchanges 72-byte WebRTC data frames up to 20 times per second. Direct mode uses Google STUN to discover network addresses. Other pilots in the room may see your network address. Disable the option to use server updates only. No camera or microphone access is used.

Dropped packets are superseded by later motion and shot counts. Short gaps use velocity prediction, and a long gap switches back to server snapshots. Some NATs and firewalls block direct channels. There is no TURN relay. Hits, shield times, ordered checkpoints and finish times are scored by the room service. There can be delays in hit confirmation, especially on the fallback.

## Local development

Requires Node.js 18 or newer. No packages need to be installed.

```sh
npm start
npm test
```

Open http://localhost:3000. Set `PORT` to change the port. Friends on the same network can open the host's LAN address and port. All players must connect to the same server.

## Aircraft assets

The fleet combines seven supplied aircraft and an original KX-8 Kestrel. Run `node scripts/kestrel.js` to rebuild its two geometry levels. Runtime assets in `public/models/`
include high-detail and performance geometry, WebP textures, and selection
thumbnails. High detail retains the source triangle geometry and uses textures
up to 2048 pixels, without upscaling source images. Performance mode uses
simplified geometry and textures up to 768 pixels. Aircraft load on demand.

The gear button offers Auto, High detail and Performance presets. Auto uses
a lighter city and aircraft on touch or lower-power devices and adjusts
render resolution when frames are slow. WebGL is required. Remote aircraft
use performance detail nearby and a single-draw mesh at range. Lower-end devices also use these smaller models in crowded rooms. Run `python3 scripts/distant_fleet.py` to rebuild `public/models/distant.bin` from the eight performance models. The shared map retries failed asset requests and rebuilds GPU resources after WebGL context restoration.

To regenerate assets from the original GLBs, run
`python3 scripts/build_fleet.py /path/to/originals --thumbnails` with NumPy
and Pillow already available. The browser and Vercel runtime need no Python.
See `public/models/README.md` for the runtime format.

The renderer uses aircraft base colour with a GGX material model, estimated roughness and metalness, directional light, sky reflections and engine glows.
The compiled aircraft omit the original animation tracks and separate PBR texture channels.

## Vercel deployment

The static game lives in `public/` and the Node.js function is `api/room.js`. `vercel.json` configures the project without a framework or dependency installation.

1. Put the project in a Git repository and import it into Vercel.
2. Set the project root to this directory. Use the Other framework preset.
3. Connect Upstash for Redis through Vercel Storage. The server reads the sensitive `KV_REST_API_URL` and `KV_REST_API_TOKEN` pair. For a standalone Upstash REST database, add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Project Settings → Environment Variables for the intended environments.
4. Deploy. Open the deployment URL in two browsers, create a room, join using its code, and start a race.

The Redis token is server-side only. The API returns a clear error when storage is unconfigured. Local development uses memory and needs no Redis service. Rooms expire after inactivity and use atomic compare-and-set updates in Redis. Linked pilots normally send an eight-second heartbeat plus scoring events. Shots, targeted aircraft, fallback links and connection setup temporarily require faster updates. Quiet lobby checks skip writes. Failed requests back off.

The Redis adapter reserves 64-command batches against a shared 420,000-command allowance per UTC calendar month. A reservation costs one command. A read costs one, and each compare-and-set attempt reserves three more for EVAL and its internal calls. Unused reservations on cold starts are deliberately forfeited. At 75% the client slows fallback traffic. At the cutoff further reservations fail, multiplayer pauses, and solo modes remain available. This is a conservative app-side counter, not the provider usage meter. Previous usage, external clients, failed requests and fresh instances checking an exhausted budget can still consume commands. Keep automatic upgrades disabled and monitor the provider’s separate bandwidth and command limits. This friends-only game accepts reported aircraft motion and has no competitive anti-cheat.

After configuring or updating the Redis environment variables, redeploy the project and test room creation and joining in two browsers.

## Controls

- Space sets takeoff power. Hold W or Up as you accelerate. Allow about 5–7 seconds for rotation. Release the key when the cyan flight-path marker points at the first gate.
- W / Up pulls up, S / Down pushes over. Use short inputs to adjust the climb or descent. Release to trim the current flight path.
- A / Left and D / Right bank the aircraft. Release early to roll back to level. Q and E make small rudder corrections.
- Shift increases throttle. X decreases it. Ctrl also works, though combining it with other keys can trigger browser shortcuts. Throttle stays where you leave it. Hold B or the touch BRK button for the speed brake.
- Drag on the flight view to steer. R returns to the last cleared checkpoint, or to the runway before the first gate and in free flight.
- C or the camera icon cycles between Chase, Long chase, Cockpit and Nose. All jets share one instrument panel with live pitch, bank, speed and altitude.
- M or tapping the round radar changes its radius from 1.25 km to 5.4 km. The center arrow is your jet, gold marks your next gate and red marks nearby opponents. The chart rotates with the jet. On wide range the other gates appear in cyan.
- Hold F or the touch Fire button while airborne. The reticle turns gold when a rival is in range and in your sights.
- Use the speaker button in flight to mute or restore audio. Sound starts on your first flight and the browser remembers your choice.
- In Free flight, press T or tap the target button to toggle an unarmed practice drone. Another drone arrives shortly after a knockdown.
- Touch devices have separate steering, throttle, fire and reset buttons. You can also drag on the sky to steer while holding Fire.

Choose an aircraft in the hangar. Free flight lets you explore. Solo race generates a fresh timed route. In multiplayer, create or join a room. The host starts once at least two pilots have joined. Every race generates a new route over the same island. All pilots in a room share the same seeded route for three laps. Fly through the gold ring in the indicated direction. The blue ring previews the next checkpoint. Crashes return you to the most recent gate with forward speed and your progress intact.

## Flying the course

The cyan marker follows your velocity. The gun sight points along the nose. They separate during climbs, banks and slow approaches. THR is the throttle setting, the white line marks the lever, and the filled bar shows the engine response. The other figures show load in g and vertical speed in metres per second.

Use the blue preview gate to plan the next leg. Try about 420 km/h through tight sections. A bank redirects lift sideways, so ease the bank before a big altitude correction. Climbing and hard turns cost speed. Descents build it. For a stall, ease off the pull, level the wings, lower the nose and add power. Once the stall warning clears and airspeed builds, pull out gradually.

To land in Free flight, align with the strip and keep the wings level. Aim for about 1.4 times the aircraft's stall speed and a gentle 2–3 m/s descent. Ease the nose up just before touchdown. The jet slows automatically during rollout. B adds wheel braking. A hard landing or runway excursion triggers a reset.

The assisted point-mass model integrates lift, drag, thrust and gravity at steps of at most 1/120 second. Each jet has its own stall speed, thrust, engine response and load limit. Roll leveling, pitch trim and bank limits help with keyboard and touch controls. The aircraft parameters are tuned for this game. They do not reproduce measured aircraft performance or a full six-degree-of-freedom simulator.

## Flight audio

Each of the eight jets uses a distinct Web Audio profile. Two original Sound-generated turbine and exhaust loops are shared across the fleet. They were equalized, crossfaded at the seams and converted to mono 24 kHz PCM. Together they use about 520 KiB. These are simulated engine sounds. No field recording of any specific aircraft is included.

The throttle moves the lever immediately. Pitch and exhaust follow engine spool-up and spool-down. Airspeed drives stereo wind separately, with extra buffeting from braking, high loads and stalls. C switches perspectives. Cockpit view muffles the outside world and adds airframe vibration. Nose view brings out the airflow. Long chase reduces the engine level. Nearby planes pan across the listener with a Doppler shift.

The two WAV files are served locally from `public/audio/` on the first unmuted flight. The hangar, race results and hidden tabs are silent. If the samples fail to load, the live turbine and wind layers continue to work. The audio preview in `previews/flight-audio.wav` was rendered from the in-game Web Audio mix.

## Combat racing

The server scores one burst at most every 200 ms. A burst deals 25 damage to the nearest eligible jet within 900 m and inside the sight tolerance. The terrain grid, runway buildings and tower block cannon hits. Grounded and finished pilots cannot shoot or be hit. Tracers and cockpit feedback are rendered locally. Hit markers in multiplayer require server confirmation.

On a knockdown the plane explodes, waits two seconds, then returns to its last server-confirmed checkpoint or the runway with full health. A 4.5 second shield ends early if the pilot fires. The race clock keeps running. The client and server track each respawn so stale updates cannot move the pilot back to the crash. Positions are still reported by clients, so rooms are intended for friends.

The Node function needs the compiled collision grid at `public/island/height.bin`. The local and Vercel handlers share the same game rules. Remote jet motion is estimated between room updates. High network latency can delay hit confirmation.

## Island

The source GLB credits [Map_gta_5_detailed by FrontSphynx553](https://sketchfab.com/3d-models/map-gta-5-detailed-8d38ade4513e4ea9aa61f10256826459) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game rotates and scales the island, levels the airport strip, batches the mesh, and adds baked shading, surface treatments, ocean and runway geometry. The original color and normal maps are each 1024 × 1024. Additional street and facade patterns are procedural and approximate. Collision heights are sampled on a ten-meter grid.

Rebuild with `python3 scripts/build_island.py /path/to/map_gta_5_detailed.glb` from the project root. The compiled files in public/island are ready to serve without Python. Performance mode skips the normal atlas and limits distant terrain. Run npm test to check the mesh, runway and course clearance.

### Low-altitude detail

High detail doubles the color and normal atlas dimensions to 2048 × 2048 on the GPU with local sharpening, then generates filtered mip levels. This improves contrast without recovering missing original detail. Performance mode uses the 1024 × 1024 color atlas alone. The renderer caps drawing-buffer size and batches nearby scenery with ANGLE_instanced_arrays. Browsers lacking that extension omit the additional scenery. Trees, small houses and rooftop units are visual decoration outside the collision grid. Enhanced roads use approximate street patterns.

After rebuilding the island, run `node scripts/scenery.js` and `node scripts/course-heights.js` to regenerate the placement file. Run `npm test` to validate the terrain, roof separation, scenery and race course.
