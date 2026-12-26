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

- Shipwreck: scan by Sircher, https://sketchfab.com/3d-models/0c3b206157764a358fb2b16e4d90f0b3, CC BY 4.0 (straightened, split in two, decimated, new keel)
- Cruise ship: farhad.Guli, https://sketchfab.com/3d-models/bb782326932e4c179e34f3d6c8e36b86, CC BY 4.0 (decimated, new materials)
- Banana plant: Nzr.3d, https://sketchfab.com/3d-models/3b658ecad29f4d9a9606dbf8fea7c9bb, CC BY 4.0 (decimated)
- Kapok and banyan: generated for this game, using Poly Haven bark and leaves
- Plants, rocks, props, skies and ground textures: Poly Haven, CC0
- Jack (new version), all CC BY 4.0 and modified (cut up, refitted, recoloured): head from "Survivor 3d realtime portrait" by kisjuhasz.gabor, https://sketchfab.com/3d-models/3b23c34b511f44019d46f5e378de9e39; clothing from "CyberPunk Character" by AlekseiPresnaykov, https://sketchfab.com/3d-models/bd161bb708a941f0b436c2e95eafc755; "Backpack" by lizedwards, https://sketchfab.com/3d-models/94f5ad3433c54aa788cd0d65463027aa
- Jack: character and walking, running and idle motion capture from Microsoft Rocketbox, MIT (`vendor/rocketbox-license.txt`), retextured. Action clips: Quaternius, CC0
- Jack's swimming, diving and wood chopping: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Converted by codepawl/cmu-mocap-glb, retargeted here
- Fish: BarramundiFish, Microsoft via Khronos glTF samples, CC0
- three.js: MIT
