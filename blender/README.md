# Realistic videos with Blender

PlanFlow makes its videos in the browser, where the house looks like a clean architectural model. This script renders the same walk in [Blender](https://www.blender.org) with realistic light: sun and sky through the windows, light bouncing off walls and floors, and the ceiling lamps on. The original plan and the words "Computer-generated 3D view" stay in the corner of every frame, as they do in the browser.

It's optional. It runs on your own computer, and Blender is free.

## What you need

- Blender 4.2 or newer. The script was tested on 4.2 and 4.5.
- A 3D file from PlanFlow. In the Export step, choose the shape and length of the video, then press **Save the 3D file**.
- A graphics card helps a lot. Without one, each frame takes about seven times longer.

## Make the video

1. Put [render.py](render.py) in the same folder as the 3D file.
2. Open a terminal in that folder.
3. Run Blender with the script and the name of your 3D file:

| System | Command |
|---|---|
| Windows | `"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe" --background --python render.py -- "My house.glb"` |
| macOS | `/Applications/Blender.app/Contents/MacOS/Blender --background --python render.py -- "My house.glb"` |
| Linux | `blender --background --python render.py -- "My house.glb"` |

Change the Blender folder to the version you have. The video is saved next to the 3D file, as `My house.mp4`.

Every frame is kept as a picture in a folder next to the file, such as `My house frames, 720 pixels, 64 samples`. If you stop Blender or the computer sleeps, run the same command again and it goes on where it stopped. Delete that folder once the video is done.

## Options

Add these after the name of the file.

| Option | What it does |
|---|---|
| `--still 14` | Renders one picture at that second of the walk, and no video. It's saved as `My house, 14 seconds.png` |
| `--size 1080` | Pixels on the shorter side of the picture. The default is 720 |
| `--samples 32` | Fewer samples take less time, and fine detail may shimmer a little. The default is 64 |

Try a still first: it shows the light and the framing in under a minute.

## How long it takes

Rendering realistic light is slow. These times are for one laptop with an NVIDIA RTX 3070 Laptop GPU and Blender 4.5, rendering the three-bedroom sample house.

| Video | 720 pixels | 1080 pixels |
|---|---|---|
| One still | 20 seconds | 40 seconds |
| 15 seconds | 1 hour 20 minutes | 3 hours 20 minutes |
| 30 seconds | 2 hours 40 minutes | 6 hours 40 minutes |
| 60 seconds | 5 hours 20 minutes | 13 hours 25 minutes |

With `--samples 32`, a video takes about half as long. The times are worked out from ten frames at each size.

## What's in the 3D file

The 3D file is a binary glTF (`.glb`), which most 3D programs open. Lengths are in metres, and up is the y axis.

| Part | What it is |
|---|---|
| House | The walls, floors, ceilings, doors, windows and furniture, in the chosen style |
| Ceiling lamp | One glowing disc per lamp |
| Sun | The sunlight, from the same direction as in PlanFlow |
| Plan | The original plan, at real size under the house |
| Walk | The camera, moving along the walk at 30 frames a second. Its `width`, `height` and `fps` say what size to render |
| Card | The original plan and the label, held in front of the camera so that they appear in the corner of the picture |
| Marker | The dot that shows on the plan where the camera is |

The scene's `label` says "Computer-generated 3D view". Keep the card in view when you render it another way, so that the video stays labelled and paired with its plan.
