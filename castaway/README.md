# Castaway: Ten Islands

Third-person island survival for phone, iPad and desktop. Three.js, WebGL 2, no build step.

Run it: `npx serve castaway` (or any static server) and open the page. It will not run from `file://`.

- `js/main.js` game loop, survival rules, quests, saving
- `js/data.js` items, recipes and all ten islands with their objectives
- `js/world.js`, `js/animals.js`, `js/player.js` things to do, wildlife, Jack
- `js/gfx.js`, `js/terrain.js`, `js/flora.js`, `js/env.js`, `js/fx.js` rendering
- `js/ship.js`, `js/structures.js` the liner, the wreck, and everything Jack builds
- `js/cine.js` intro, raft crossings, rescue
- `js/ui.js`, `js/audio.js` interface and synthesised sound

Picture quality (Battery saver, Phone, iPad, Desktop) is picked from the device, can be changed in Settings, and resolution adapts while playing.

## Credits

- Plants, rocks, props, skies and ground textures: Poly Haven, CC0
- Jack: MakeHuman, CC0. Animation: Quaternius, CC0
- Fish: BarramundiFish, Microsoft via Khronos glTF samples, CC0
- three.js: MIT
