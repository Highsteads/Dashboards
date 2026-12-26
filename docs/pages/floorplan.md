---
title: Floor plan
parent: Every page
nav_order: 31
---

# Floor plan

![Floor plan, of my own house: the plan with each room's temperature on it and the rooms with a light on in amber, and the same rooms as tiles beside it](../screenshots/floorplan.png)

The house from above. It opens with the sentence that [Every room](menu.md#every-room) has, then your own drawing
with each room's figure and what goes on in it, and the same rooms as tiles. Press a room, in the picture or the
tiles, to open its page.

It is under **Rooms** in the list once you have [drawn a plan](#drawing-your-plan). A guest does not see it.
Nothing here switches anything.

## What it shows

Each room says the same as its tile on Home and Every room. The tiles here say the humidity too. The picture
adds colours:

- **Amber fill**: a light or the fire is on. A fire counts only when its plug measures it on. A light known only
  by the last command sent to it is not counted, nor is a fan.
- **Red window or door**: it is open. It is drawn on its wall where you placed it, else the whole room has a
  thick red outline. Red is only for those chosen on [Night check](nightcheck.md). An inside door that is open
  is drawn in the plain colour.
- **Red outline**: also an unlocked or jammed lock, or an appliance with a fault.
- **Blue dot**: somebody is there, or there is movement.
- **Pale red room with thick red outline**: water found.
- **Dashed outline**: something is not answering. It is never shown as off or shut. The line under the picture
  names each, and each name opens its room. A device switched off in Indigo is left out.

**What the colours mean**, under the picture, lists these.

**Temperature.** Below 16° the figure is blue, from 21° amber, from 24° red, and plain between. In Fahrenheit
the steps are 61°, 70° and 75°. A grey figure was read at a radiator, so it is not coloured. A room with two or
more valves has no single figure.

**Humidity** stands beside the temperature on wider screens. Otherwise it is the last thing said in the room's
tile.

**The tiles** have every room: those on the plan first, then the rest under **Not on the plan**.

## What a small room leaves out

A word too small to read is not drawn. When a room is too small for everything, things go in this order: the room's size, the humidity, the second
thing said, the first, the temperature. The name goes last, and a number stands there with a key under the
picture. The colours and outlines are never left out, and the tile has it
all.

## When something is not as it should be

| What you see | What it means |
|---|---|
| "No floor plan has been drawn yet." | There is no drawing in Settings. The tiles still work |
| "The drawing cannot be shown: ..." | There is a mistake in it, and the words name the part. Mend it in **All the settings as text** |
| "The drawing did not come. Trying again." | The plugin did not send it. The page asks again |
| "Two things in the drawing need mending" | A room name no folder has, or a device no longer in Indigo. Open the line to see which |
| "Cannot tell: the readings have stopped." | The picture is from the last reading, with the time. Colours are faint |
| "A guest cannot see the floor plan." | This browser came in with a guest link |

## Drawing your plan

The plan is a list of room outlines that you type on [Settings](settings.md), in **All the settings as text**,
under `floorPlan`. Until you add one, the page is not in the menu. At its own address it shows the tiles and
says how to draw one.

Take a floor plan picture (an estate agent's drawing, or a photo of a sketch) and note its width and height in
pixels. Then give each room's corners as `[x, y]` points from the picture's top left, going round the room:

```json
"floorPlan": {
  "width": 900, "height": 600,
  "rooms": [
    {"room": "Kitchen", "points": [[0, 0], [400, 0], [400, 250], [0, 250]]},
    {"room": "Hall", "at": [600, 120], "points": [[400, 0], [900, 0], [900, 250], [700, 250], [700, 600], [400, 600]]},
    {"room": "Hall", "label": "", "points": [[400, 250], [500, 250], [500, 350], [400, 350]]},
    {"room": "Bedroom 1", "label": "Main bedroom", "size": "3.7m x 3.5m", "points": [[0, 250], [400, 250], [400, 600], [0, 600]]}
  ],
  "shapes": [
    {"label": "Wardrobe", "points": [[300, 250], [400, 250], [400, 320], [300, 320]]}
  ]
}
```

- `room` is the Indigo folder name, exactly as in the Rooms list.
- `label` is the name drawn on the plan. Leave it out to use the folder name. `""` gives no name, for a second
  outline of the same room.
- `size` is text to show under the name, up to 30 characters.
- `at` puts the name somewhere else, for an L-shaped room.
- `shapes` are fixtures such as cupboards. They are drawn but not tied to a room.
- `openings` puts a window or door on a wall: `[{"id": <device id>, "from": [x, y], "to": [x, y]}]`, the two ends
  of its stretch of wall, with the hinge at `from`. You may add `"kind": "sliding"` or `"kind": "overhead"`
  (up-and-over), `"hinge": "to"`, or `"flip": true` to swing it the other way. For one with no sensor, leave out
  `id` and give a `"label"`, and it is always drawn shut. A dashed line means its sensor is not answering.
- `marks` puts a lamp or sensor in place: `[{"id": <device id>, "at": [x, y]}]`. It is filled yellow for a lamp
  that is on, or blue for movement. Add `"kind": "light"` or `"motion"` if the guess is wrong.
- `lines` draws plain dashed lines: `[{"from": [x, y], "to": [x, y]}]`.
- A room with two or more radiator valves can give each a place under `readings`:
  `[{"id": <device id>, "at": [x, y]}]`.

A plan with a mistake is refused when you save, with the part named. A room name may be up to 60 characters and a
label up to 40. A room named on the plan that has no folder is listed under the picture. `"floorPlan": {}` takes
the plan away.

## Good to know

- A change to the plan on Settings shows within a minute without a reload.
- A screen reader hears the picture as a list of rooms, with the name of each window and door.
- Only one floor is drawn. Draw more floors side by side on one picture.
- The plan is sent only to a browser with the key. Anyone with the key can see your house's layout, so share it
  with care.
