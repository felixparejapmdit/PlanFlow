# PlanFlow plan

PlanFlow turns a flat floor plan into a 3D house you can walk through, and saves the walk as a video. The idea comes from short videos that show a 2D plan becoming a 3D walkthrough.

It is a static web app on GitHub Pages that does everything on the user's own device. The core needs no server, account, AI key or paid service. An optional script makes realistic videos for anyone with Blender installed.

- [Status](#status)
- [Decisions](#decisions)
- [What was tested before building](#what-was-tested-before-building)
- [1. Product scope and user flow](#1-product-scope-and-user-flow)
- [2. UI/UX design](#2-uiux-design)
- [3. Architecture](#3-architecture)
- [4. Data, interfaces, edge cases and tooling](#4-data-interfaces-edge-cases-and-tooling)
- [5. Milestones and first build steps](#5-milestones-and-first-build-steps)

## Status

| Phase | State |
|---|---|
| 0. Foundation | [Live](https://felixparejapmdit.github.io/PlanFlow/). It installs and opens offline in Chrome. Still to try on a real phone |
| 1. Trace | Built. Crop and straighten, rooms, doors and windows, names, real sizes, undo and saving all work. Still to do is the test on ten real plans |
| 2. Walk | Built. The 3D house, furniture, daylight, both ways to walk and the MP4 video work in Chrome, Edge and Firefox on a computer. Still to try in Safari and on phones |
| 3. Finish | Done in version 1.0. Styles, moving furniture, the room gallery, stills, the 3D file, the project file and the Blender script work, and an accessibility scan checks every step. Still to try is the Blender script on Blender 5 |
| 4. Optional extras | Not started |

All five [first build steps](#5-milestones-and-first-build-steps) are done.

## Decisions

| Topic | Decision |
|---|---|
| Homes | Plans that aren't built yet, and trying out different layouts |
| Cost | Free to use and free to host. No paid service is required |
| Outside services | Optional extras only, with the user's own key |
| Release | Public and open source, with no sign-up |
| Privacy | Everything runs on the user's device by default |
| Exports | For demos, tests and portfolios. Always labelled as computer-generated and shown with the original plan |
| Samples | Real plans, scans and photos test the reading, the Check step and the walk |

## What was tested before building

These checks used throwaway scripts on one Windows laptop with a mid-range graphics card, Chrome and Blender 4.5.

| Question | Result |
|---|---|
| Can the browser export video for free? | Yes. A 20-second 1080 × 1920 MP4 took about 3 seconds |
| What about a computer without a graphics card? | About 9 minutes at 720 × 1280, or 3 with simpler shading |
| How long does the finished app take? | 41 seconds for a 60-second video at 1920 × 1080, on a laptop's built-in graphics |
| Does Blender follow the same camera path? | Yes, on all 480 frames, with the label and plan in the picture |
| How long does a realistic 20-second Blender video take? | About 13 minutes at 720 × 1280, or 56 at 1080 × 1920 |
| And with the finished Blender script? | About 1¾ hours at 720 × 1280, or 4½ at 1080 × 1920. Its brighter, more even light bounces more, and it follows the app's camera exactly on every frame |
| Can simple rules read walls automatically? | No. They failed on plans with hatched walls |
| Can one tap find a room? | Mostly. On 400 unseen clean plans, 92% of edges were right, and 74% of rectangular rooms were fully right |
| Does a dragged edge land on its wall? | 96% of the time when dropped within 10 screen pixels, if it prefers walls to thin lines. Snapping to the nearest line of any kind managed 71% on a phone |
| Can simple rules find the doors and windows? | Mostly. On 300 unseen clean plans, 87% were right around rooms with the right edges. They need filled-in walls |
| Can the app tell which edges it got wrong? | No. Neither a weak line nor several starting points gave a reliable warning |
| Can room outlines alone make the 3D house? | Yes. 15 rooms and 22 openings from a 1921 scan became a clean model |
| Can the browser work out soft daylight by itself? | Yes. Window light and its reflections take one to two seconds for a furnished house, once, in the background |

The Blender and no-graphics-card times are scaled up from short runs. The clean plans come from [ResPlan-FP](https://huggingface.co/datasets/Tristan12138/resplan-fp).

Two results changed the design. Boxes used to slip out through doorways, so the finder now bridges door-sized gaps between thick walls, which raised fully right rooms from 46% to 74%. And because the app can't spot its own mistakes, every room stays amber until the user approves it.

## 1. Product scope and user flow

| Step | The user | The app |
|---|---|---|
| 1. Plan | Adds a JPG, PNG or photo, or opens a sample | Straightens, crops and checks sharpness |
| 2. Check | Taps once in each room, drags wrong edges, sets one known length | Finds room edges, fills in walls, suggests doors and windows |
| 3. Walk | Draws one line through the rooms | Builds the 3D house, adds a stop per room |
| 4. Style | Picks a style, moves furniture, compares two styles | Shows every room from its best side, and saves any view as a still |
| 5. Export | Picks a shape and length | Saves the MP4 with the label and original plan |

| Version 1 | Later and optional | Not planned |
|---|---|---|
| One storey, JPG or PNG | PDF, several storeys, stairs | Accounts, billing, hosted rendering |
| Tap-to-trace rooms, doors and windows | AI plan reading with the user's own key or a local model | Paid services in the core |
| Guided walk and free walk | Export kit for AI video tools | Construction or permit drawings |
| One route, up to 60 seconds | Longer tours | |
| Three styles, free furniture | More styles and furniture | |
| MP4, stills, 3D file, project file | Share links | |
| Blender script, offline use, installable | | |

To explore layouts, users copy a project and change the copy.

**Realistic limits**

- **Look.** Browser video looks like a clean architectural model. Realistic light needs Blender.
- **Room shapes.** In the test set, 37% of rooms weren't rectangles, so fixing edges must be quick.
- **Storage.** Work lives only on the device. Safari can [delete it after seven days of use](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) without a visit, so the app offers a project file to keep.
- **Phones.** Firefox on Android [can't encode video](https://github.com/mdn/browser-compat-data), so it gets stills and the 3D file.

**Why not fork something?** [openPlan3D](https://github.com/laanlabs/openPlan3D) is a free editor with walls, furniture and a walk mode. Its documentation shows no plan-image reading, route drawing or video export. It's also a far larger codebase than PlanFlow needs.

## 2. UI/UX design

PlanFlow should feel like a calm drafting tool with one memorable element, the magenta route line. The line appears on the plan, on the 3D floor and as the video scrubber. Main buttons use the text colour, so magenta always means the route and amber always means "check this".

| Role | Light | Dark |
|---|---|---|
| Background | #EDF0EF | #1A2124 |
| Panel | #FFFFFF | #242D31 |
| Text | #1C2528 | #E7ECEB |
| Secondary text | #55626A | #A3B0B5 |
| Route | #B5126F | #FF6DB6 |
| Needs checking | #9A5200 | #F0A94B |
| Done | #1F6B4A | #6CCB9F |
| Error | #B3261E | #FF8A80 |

All text pairs pass the 4.5 to 1 contrast minimum. The typeface is Barlow, with fixed-width figures for sizes. The theme follows the device, with a manual switch.

```
Desktop, Check step
+------------------------------------------------------------------+
| PlanFlow   Elm House      Plan   [CHECK]   Walk   Style   Export |
+--------------------------------------------+---------------------+
|                                            | 7 rooms             |
|   +-----------+ +------+ +------------+    | Living    5.3 x 3.9 |
|   |  Bedroom  | | Bath | |  Library   |    | Dining    5.1 x 3.6 |
|   |     o     | |  o   | |     o      |    | Bedroom   3.4 x 3.7 |
|   +-----------+ +------+ +------------+    |                     |
|   +------+ +-----------+ +------------+    +---------------------+
|   | ???? | |  Dining   | |   Living   |    | 2 things to check   |
|   | ???? | |     o     | |     o      |    | ! Door or window?   |
|   +------+ +-----------+ +------------+    | ! Space not traced  |
|                                            |                     |
| Original [=====o-----] Traced    Undo  Fit | [ Build the house ] |
+--------------------------------------------+---------------------+

Phone, Walk step
+--------------------------+
| <  Walk           3 of 5 |
| +----------------------+ |
| |   live camera view   | |
| +----------------------+ |
|                          |
|    1------2----+         |
|                3----4    |
|                          |
| 24 of 60 seconds         |
| Stop 2, Dining       4 s |
| [ Walk through it ]      |
+--------------------------+
```

- **Start:** a ready-made sample opens first, next to the line "Your plan stays on this device."
- **Plan:** dragging four corners crops the picture and straightens angled photos. A project file opens as a new plan, and any plan can be copied to try changes on.
- **Check, rooms:** one tap draws a box, which stays amber until the user approves it. Dragged edges snap to the drawn lines. Touching boxes join into one room, and "Add corner" handles angled walls.
- **Check, openings:** tapping a wall adds a door, window or gap. Suggestions stay amber until confirmed, and untraced space is hatched so missed rooms stand out.
- **Walk:** the line runs through doorways, and dragging a stop updates the camera view live. A section that crosses a wall turns dashed red and offers "Go through the door".
- **3D view:** users orbit, lift the ceiling, or tap a room to jump there. The walls rise from the plan once, the only showpiece animation.
- **Style:** a slider compares two styles, or the plain model with the finished look. Furniture is moved on the plan of its room, and the 3D view follows.
- **Export:** every frame is laid out like an architect's sheet, with the plan and its route next to the 3D view. The video opens on the bare plan, and the house rises out of it. Progress shows real frame counts with a cancel button. The label and plan are always on. The 3D file and the project file are saved from the same step.
- **Accessibility:** tapping and arrow keys can replace dragging, and a stop list mirrors the route. Colour always comes with words or an icon, touch targets are at least 44 pixels, and reduced motion is respected. An axe scan checks every step in both themes on each change. Furniture is drawn to scale, so a tap picks the smallest piece within 12 pixels.

## 3. Architecture

```
GitHub Pages, static files only
   |
   v
Browser app on the user's device
   |
   +-- Plan canvas ------+
   +-- 3D view ----------+-- one project document
   +-- Reading worker ---+        |
   |                              v
   |                    device storage, project file
   v
Exports: MP4, stills, labelled 3D file
   |
   v  optional
Blender script on the user's computer
```

| Part | Choice | Reason |
|---|---|---|
| App | Vite, React, TypeScript | Builds to static files |
| Plan canvas | SVG | Every room and stop can be tapped or focused |
| 3D | three.js directly | One scene builder feeds the view, the video and the 3D file |
| Walls | Own code | Rooms and openings cut the house into blocks, and what's left is wall |
| Daylight | Own code in a worker | Worked out once per house and style, so phones only have to draw it. Moving furniture relights one room |
| Video | [Mediabunny](https://github.com/Vanilagy/mediabunny) | Writes MP4 with the browser's own encoder |
| Storage | IndexedDB, without a library | Keeps projects available offline, and needs only one small function |
| Install and offline | vite-plugin-pwa | Standard setup is enough |
| Furniture | Kenney Furniture Kit | [Public domain](https://github.com/laanlabs/openPlan3D/blob/HEAD/static/models/furniture-kit-License.txt), with small files |
| Realistic output | [Blender script](../blender/README.md), for Blender 4.2 or newer | Reads the one exported 3D file |
| Hosting and checks | GitHub Pages and Actions | Free for public repositories, with a [100 GB monthly soft limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |

**Design rules**

1. **Rooms and openings are the only geometry.** Walls are whatever is left between rooms, so there is no separate wall data to fix.
2. **There is one camera path.** The view, the MP4 and Blender all use the same position for each frame.
3. **The label travels with the picture.** In the 3D file it sits on a card fixed to the camera, so Blender shows it too.
4. **Nothing leaves the device.** A browser security rule blocks requests to other sites, and a test confirms it.
5. **Slow machines still finish.** Export measures its first frames, and draws the house less sharply if they take too long.

Realistic rendering inside the browser was tried and dropped. It took 102 seconds for a grainy still, against 8 seconds for a clean one in Blender.

| Pipeline stage | What happens | Must pass |
|---|---|---|
| 1. Clean up | Straighten, crop, even out shadows, ignore lettering | Sharp enough to trace |
| 2. Find rooms | Bridge the doorways, then grow a box from each tap until it meets long lines | User approves the edges |
| 3. Find openings | Look for breaks in filled-in walls. Lines running along a break make it a window | User confirms each one |
| 4. Set scale | Use one known length | Set, or marked approximate |
| 5. Build 3D | Cut rooms and openings, add floors, furniture and lights | No unexplained gaps |
| 6. Plan the walk | Work out one camera position per frame | Clear of walls and furniture |
| 7. Export | Draw frames, add label and plan, write MP4 | Right length and frame count |
| 8. Blender, optional | Render the same frames with realistic light | Same camera path |

```
PlanFlow/
  src/app/        screens and shared controls
  src/plan/       image clean-up and room finding
  src/layout/     project document and checks
  src/path/       route, stops, camera positions
  src/scene/      3D house, furniture and daylight from the layout
  src/export/     video, stills, 3D file, project file
  src/storage/    saved projects
  public/         icons, furniture, sample plans
  blender/        render script and instructions
  tests/          unit and browser tests, labelled plans
  tools/          packs the furniture into one file
  docs/           this plan, file format, asset licences
  .github/        checks and the GitHub Pages release
```

Each folder appears in the repository when its first file does.

## 4. Data, interfaces, edge cases and tooling

| Entity | Main fields |
|---|---|
| Project | ID, name, format version, dates, copied from |
| FloorPlan | Picture, corner points, crop, metres per pixel, rights note |
| Room | Name, corner points, floor style, ceiling height |
| Opening | Door, window or gap, position, width, sill, height, confirmed |
| Furniture | Model, position, rotation, size |
| CameraPath | Stops with position, direction and pause, eye height, length |
| RenderJob | Kind, size, status, frames done, error. Kept in memory only |

Finished files go straight to the user's downloads, so there is no artifact store. With no server there is no web API either, and these interfaces replace it:

| Interface | Purpose |
|---|---|
| `findRoom` | Turns a tap into a room outline, or says there is no room there |
| `buildHouse` | Turns the project into the 3D scene |
| `planWalk`, `planFilm` | Give one camera position per frame, for the whole walk or a shorter film |
| `makeVideo` | Writes the MP4 and reports progress, done, failed or cancelled |
| `exportModel` | Writes the labelled 3D file with the camera move |
| `render.py` | Turns that file into a realistic video or stills |
| `.planflow.json` | [Documented project file](FILE-FORMAT.md) that other tools can also write |

| Problem | Response |
|---|---|
| Small or blurry plan | Say what's wrong, and still allow tracing by hand |
| Tap finds the wrong box | Drag an edge or draw the box |
| Several storeys on one sheet | Ask the user to crop to one |
| No known length | Assume an 80 cm door and mark sizes approximate |
| Route hits a wall or furniture | Mark that section and offer a fix |
| Export cancelled or tab closed | The project is already saved, so export can restart |
| Device can't encode video | Offer stills and the 3D file |
| Storage full or cleared | Warn early and offer the project file |
| Damaged or newer project file | Explain why it won't open, and never overwrite existing work |
| Blender missing or too old | The script says which version it needs |

AI walkthrough videos often change a room between clips. That can't happen here, because every view comes from one model.

**Tooling.** Library documentation comes from context7, and issues and releases live on GitHub. Playwright with Chrome DevTools covers phone, offline and speed checks. When an AI assistant helps with the build, the main skills are impeccable, react-patterns, frontend-a11y, e2e-testing, security-review and Blender inspection.

## 5. Milestones and first build steps

| Phase | Build | Done when |
|---|---|---|
| 0. Foundation | Licence, readme, app shell, automatic checks, live site | The shell is live, installs on a phone and opens offline |
| 1. Trace | Upload, straighten, tap rooms, openings, scale, saving, undo | On ten real plans, 80% of edges are right at first tap, and a newcomer finishes one unaided |
| 2. Walk | 3D house, furniture, route, free walk, MP4 export | Plan to saved MP4 works in Chrome, Edge, Firefox and Safari, and on an iPhone and an Android phone |
| 3. Finish | Styles, room gallery, Blender script, accessibility, version 1.0 | Blender and browser videos match, and nothing leaves the device |
| 4. Optional extras | AI plan reading, AI video export kit | The core works the same with both switched off |

AI reading won't remove the Check step. In [one published benchmark](https://huggingface.co/datasets/Tristan12138/resplan-fp), Gemini 3.1 Pro scored 0.81 for walls at a loose tolerance and 0.47 at a strict one.

**First build steps**

1. Create the main branch with an MIT licence, a readme, this plan and the folder layout.
2. Add the app shell, with type checks, tests and a build on every change.
3. Publish it to GitHub Pages under the PlanFlow address.
4. Add the 1921 catalogue plans as samples. Wikimedia lists them with no copyright restrictions.
5. Build the one-tap room finder with its scoring test, because it carries the most risk.

**Highest-risk unknowns, in order**

1. **One-tap reading on real plans.** Colour plans and phone photos are untested. If it scores badly, drawing boxes by hand still works.
2. **Export on phones and in Safari.**
3. **The browser look,** which may feel too plain for a portfolio.

**Adding test plans.** The repository is public, so add only plans that may be shared, with names and addresses removed. Private ones go in `private-plans/`, which Git ignores.
