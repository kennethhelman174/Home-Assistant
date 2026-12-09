# Home Assistant — Gunsmoke 3D Home (v2)

Interactive 3D model of 3177 Gunsmoke Dr. Click a room, step inside, and control lights, locks, blinds,
the garage door, climate and more right where they are in the house. Installed and updated through **HACS**.

Version 2 is a ground-up rebuild:
- **One floor-plan model** (`app/src/plan/house.js`) drives everything. Walls are continuous, and doors, arches and
  windows are cut out of them, so there are no floating doors or gaps.
- **Side-load garage**: the overhead door is in the right-hand (east) wall and faces the side yard. The driveway runs
  up the right side of the lot to a turning apron. The street-facing garage wall has windows.
- **Open retreat** beside the laundry, as on the plan.
- **Plan view**: a top-down floor plan with room names and square footage, alongside the Orbit and Walk views.
- **Shared layout**: device placement is saved in Home Assistant, so every tablet shows the same thing.
- `npm run check` validates the plan. It confirms every door sits in a wall, no rooms overlap, and every room can be
  reached through a door. It also draws `app/tools/plan-preview.svg`.

## Install (Home Assistant OS)
1. HACS → ⋮ → **Custom repositories** → `https://github.com/kennethhelman174/Home-Assistant`, type **Integration** → **Add**
2. Find **Gunsmoke 3D Home** → **Download**, then restart Home Assistant
3. Settings → Devices & services → **Add integration** → *Gunsmoke 3D Home* → Submit
4. A **Gunsmoke 3D** item appears in the sidebar. It uses your Home Assistant login, so no token is needed.

Standalone (another browser, wall tablet): open the page → Settings (gear) → enter your HA URL and a
long-lived access token (Profile → Security). Opening `app/dist/index.html` with nothing configured shows an offline demo.

## Placing your devices
**Edit** (pencil) → choose a type → **Add** → pick the entity → click the floor, ceiling spot or wall where it lives.
Layouts from v1 carry over automatically. Positions use the same coordinates, and devices that were in the old
"Bedroom 4 closet" are moved to whatever room now contains them. Saving to Home Assistant needs an admin user.
Everyone else still sees the shared layout. **Export / Import** gives you a JSON backup.

## Correcting the floor plan
Everything is in `app/src/plan/house.js`, in inches, with x = right and y = away from the street:
- `WALLS`: wall centre-lines. `OPENINGS`: doors, arches and windows, each on a wall with a from/to span.
- `ROOMS`: floor outlines. `VIEWS`: where "Step inside" puts you.
- Items marked `assumed: true` are not on the DXF and were added so the house works: the Bedroom 3 door, a window in
  each east-side bedroom and the retreat, and two windows on the street-facing garage wall. Change them to match.

Then run `cd app && npm run check` and open `tools/plan-preview.svg` to see the result.

## Blender exterior and furniture
The yard, roof, fence, shop, trees and neighbouring homes are modelled in Blender from the same floor plan,
then loaded by the dashboard as `assets/exterior.glb`, along with brick and shingle textures baked in Blender.
If those files are missing (for example, when you open `index.html` straight from disk), the dashboard uses its
built-in shapes instead.

```powershell
node app/tools/plan-json.mjs                                                # floor plan -> blender/plan.json
blender -b -P blender/build_house.py -- --views front,garage,aerial         # realistic renders -> blender/renders/
blender -b -P blender/build_house.py -- --export                            # bake textures + app/assets/exterior.glb + furniture.glb
blender -b -P blender/build_house.py -- --views in_top,in_living,in_primary # interior renders (roof hidden)
cd app; npm run build                                                       # copies app/assets next to the page
```
Furniture positions live in `app/src/plan/furniture.js`. The dashboard and `blender/furniture.py` both read that file,
so if you move a piece there and re-export, it moves in both.

`blender/gunsmoke.blend` is saved on every run, so you can open the model in Blender and inspect it.

## Build
```bash
cd app && npm ci && npm run build   # → app/dist/index.html and custom_components/gunsmoke_3d/www/index.html
```
Pushing changes under `app/` also rebuilds through the GitHub Action. Bump `version` in
`custom_components/gunsmoke_3d/manifest.json` for each release so browsers pick up the new file.

## Controls
Orbit: drag to rotate, click a room to focus it, double-click to step inside. Plan: drag to pan, scroll to zoom.
Walk: <kbd>W A S D</kbd> or the on-screen joystick, drag to look, click the floor to move, <kbd>Esc</kbd> to leave.
Cutaway / full walls / roof, the time-of-day slider, and live sun and weather (rain, snow, fog) follow `sun.sun` and `weather.*`.
Kiosk mode (Settings or `?kiosk=1`): idle rotation, auto-return to the overview, keeps the screen awake. Links can open
straight to a view: `?view=plan`, `?view=walk&room=kitchen`, `?room=garage`.
