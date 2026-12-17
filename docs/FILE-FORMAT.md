# The PlanFlow project file

A project file keeps one plan and everything made of it: the picture, the rooms, the doors and windows, the size, the walk, the style and the furniture. PlanFlow saves it in the Export step as `<name>.planflow.json`. **Add your own plan** in the Plan step opens it again, on any device.

Opening a project file always adds a new plan. It never replaces one that is already there.

The file is plain JSON, so other tools can read and write it too. PlanFlow checks every part of a file before it opens it, and says what is wrong when it can't.

## Example

```json
{
  "format": "planflow",
  "version": 1,
  "name": "Three-bedroom bungalow",
  "picture": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...",
  "layout": {
    "rooms": [
      { "id": 1, "name": "kitchen", "box": [405, 92, 550, 286], "tap": [480, 180], "approved": true }
    ],
    "openings": [
      { "id": 1, "room": 1, "side": 3, "from": 440, "to": 490, "kind": "door", "approved": true }
    ],
    "scale": 0.0127,
    "walk": [{ "room": 1, "at": [470, 200] }],
    "look": "modern",
    "furniture": { "1": [{ "model": "table", "x": 0, "y": 0, "z": 0.4, "turn": 0 }] }
  }
}
```

## The file

| Field | What it holds |
|---|---|
| `format` | Always `"planflow"` |
| `version` | `1`. It goes up only when an older PlanFlow couldn't read the file correctly |
| `name` | The name of the plan. It appears on every picture and video, and PlanFlow keeps up to 80 characters |
| `picture` | The picture of the plan, as a JPEG, PNG or WebP data URL |
| `layout` | The rooms and everything else, as below |

Positions on the plan are in pixels, counted from the top left corner of the picture after it has been made smaller to at most 2000 pixels on its longer side. A picture of 3000 × 1500 pixels is measured as if it were 2000 × 1000.

## The layout

| Field | Needed | What it holds |
|---|---|---|
| `rooms` | Yes | A list of rooms. It may be empty |
| `openings` | Yes | A list of doors, windows and gaps. It may be empty |
| `scale` | No | Metres per pixel, once someone typed a size they know. Without it, PlanFlow takes doors to be 80 cm wide |
| `walk` | No | The stops of the walk, in order. Without it, PlanFlow plans the walk |
| `look` | No | The style: `natural`, `modern`, `classic` or `plain`. Without it, `natural` |
| `furniture` | No | The furniture of each room that someone furnished themselves, by the room's `id`. PlanFlow furnishes the other rooms |

### A room

| Field | What it holds |
|---|---|
| `id` | A whole number above 0, different for each room |
| `name` | Optional. PlanFlow furnishes the room for what its name says it is, such as a kitchen or a bedroom |
| `box` | The edges, as `[left, top, right, bottom]` |
| `tap` | Where someone tapped to find the room, as `[x, y]` |
| `approved` | `true` once someone said the edges are right |

### A door, window or gap

| Field | What it holds |
|---|---|
| `id` | A whole number, different for each opening |
| `room` | The `id` of its room |
| `side` | The side of the room it's in: `0` left, `1` top, `2` right or `3` bottom |
| `from`, `to` | Where it starts and ends along that side: an x for the top and bottom, a y for the left and right |
| `kind` | `"door"`, `"window"` or `"gap"` |
| `approved` | `true` once someone confirmed it |

An opening goes straight through the wall, to the room next to it or outside.

### A stop on the walk

| Field | What it holds |
|---|---|
| `room` | The `id` of the room |
| `at` | Optional. Where to stop in the room, as `[x, y]` |

### A piece of furniture

| Field | What it holds |
|---|---|
| `model` | What it is, as below |
| `x`, `y`, `z` | Where it stands, in metres from the middle of its room: `x` to the right on the plan, `z` down the plan and `y` up from the floor |
| `turn` | Quarter turns, from `0` to `3`. At `0` its front faces down the plan |

The models are `armchair`, `bath`, `bedDouble`, `bedSingle`, `bedside`, `bench`, `books`, `bookcase`, `chair`, `coatRack`, `coffeeTable`, `counter`, `counterDrawers`, `counterSink`, `cooker`, `cupboard`, `desk`, `deskChair`, `dryer`, `floorLamp`, `fridge`, `hood`, `laptop`, `mirror`, `plant`, `plantSmall`, `rug`, `rugRound`, `shower`, `sideTable`, `sink`, `sofa`, `table`, `tableLamp`, `tableRound`, `television`, `televisionCabinet`, `toilet`, `wardrobe` and `washer`.
