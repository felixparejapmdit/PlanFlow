# PlanFlow

Turn a floor plan into a 3D house you can walk through. PlanFlow is free and open source, and your plan stays on your device.

**[Open PlanFlow](https://felixparejapmdit.github.io/PlanFlow/)**

This is version 1.0. It finds the rooms, doors and windows on a plan, and builds the house in 3D with furniture and daylight. You walk through it, choose a style, move the furniture, and save the walk as a video, a 3D file or pictures.

## What it does

- Open a JPG or PNG plan, a photo of one, or one of four sample plans from 1921.
- Crop, turn and straighten your own picture. A photo taken at an angle is pulled flat.
- Tap once in a room, and PlanFlow finds the walls around it.
- Drag an edge that is off its wall. It snaps to the nearest wall, and the arrow keys work too.
- Draw a room by hand where a tap finds nothing, and give rooms their names.
- Check the doors and windows it marked. Tap a mark to change it, or tap a wall to add one.
- Type one size you know, in metres or feet, and every other room follows.
- Build the house in 3D. Turn it from above, or tap a room to step inside.
- Play a walk through the rooms. Change the order, drag the stops on the plan, or leave rooms out.
- Walk around freely. Drag to look, tap the floor to go there, or use the arrow keys.
- Pick one of three styles or a plain white model, and compare two of them side by side.
- Move, turn, remove or add furniture. Drag a piece on the plan of its room, or use the arrow keys.
- Save a sharp picture of any view, with the plan and the label in it.
- Save the walk as an MP4 video, upright, wide or square, up to 60 seconds long. The original plan and the words "Computer-generated 3D view" are in every frame.
- Save the house as a 3D file for Blender and other 3D programs, with a camera that takes the same walk.
- Render that file with realistic light in Blender, using the [free script and its instructions](blender/README.md).
- Save a project file to keep your work or move it to another device. Opening it adds a new plan, and its [format](docs/FILE-FORMAT.md) is open for other tools.
- Copy a plan to try changes on, and rename your own plans.
- Undo any change.
- Close the page and come back later. Your work is saved on your device as you go.
- Install it on a phone or computer, and use it without a connection.

Chrome, Edge and Firefox on a computer are known to make the video. Safari and phones are still to be tried, and a browser that can't do it says so.

The [full plan](docs/PLAN.md) covers what comes next and why.

## How well one tap works

| Test | Rooms fully right | Edges right |
|---|---|---|
| The four sample plans, 29 rooms | 83% | 93% |
| 400 clean plans it had never seen, 1,409 rectangular rooms | 74% | 92% |

The sample plans were also used to tune the room finder, so the second row is the fairer one. Around rooms with the right edges, PlanFlow also found 95% of the doors and windows on the samples, and 87% on 300 clean plans it had never seen.

It looks for breaks in filled-in walls. On plans with hatched or double-line walls, you add the doors and windows yourself. Colour plans and real phone photos haven't been measured yet.

## Privacy

PlanFlow has no server, account or tracking. A browser security rule stops the app from contacting any other site, and a test checks it on every change.

Your plans and rooms are kept in your browser's storage, on your device only. The X next to a plan deletes it. Safari [clears saved work](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) after seven days of use without a visit, unless PlanFlow is on your Home Screen. A project file from the Export step keeps a copy that no browser can clear.

## Accessibility

Tapping and the arrow keys can replace every drag, and a list mirrors the stops on the route. Colours come with words, touch targets are at least 44 pixels, and the 3D view jumps instead of gliding when motion is turned down on the device. An automatic scan checks every step in the light and the dark theme on each change.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer, or 24.

```
npm install
npm run dev
```

Then open the address it prints.

| Command | What it does |
|---|---|
| `npm test` | Scores the finders on the sample plans, and checks the house, furniture, walk, daylight and video layout |
| `npm run build` | Checks the types and builds the site into `dist` |
| `npx playwright install chromium webkit` | Downloads the two test browsers, needed once |
| `npm run test:browser` | Builds the site and tests it in the Chrome and Safari engines |

Pushing to `main` runs all of these, then publishes the site.

## Licence

The code is under the [MIT licence](LICENSE). The furniture, the font and the sample plans are credited in [docs/ASSETS.md](docs/ASSETS.md).
