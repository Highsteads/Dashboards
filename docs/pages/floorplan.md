---
title: Floor plan
parent: Every page
nav_order: 31
---

# Floor plan — `floorplan.html`

![Floor plan, of my own house: the plan with each room's temperature on it and the rooms with a light on in amber, and the same rooms as tiles beside it](../screenshots/floorplan.png)

The house from above. The page opens with the sentence that [Every room](menu.md#every-room) has, then your own
drawing with each room's figure and what goes on in it, and the same rooms as tiles beside it, or under it on a
phone. Press a room, in the picture or among the tiles, to open its page.

It is under **Rooms** in the list of sections once you have [drawn a plan](#drawing-your-plan). A guest does not see it.

## What it shows

What stands in a room is what its tile says on Home and on Every room, word for word, because all three are made
of the same readings by the same rules. The tiles on this page say the humidity too. The picture adds the colours:

- **A light or the fire on**: the room is filled amber. A light whose state is only the last command sent (a fire worked by radio, listed under `openLoop`) is not counted as a light, nor is a fan, which is named when it runs. A fire counts only when its plug measures it on.
- **A window or door open**: where it is drawn on its wall, it swings out or leaves a gap, in red. Where the drawing does not place it, the whole room has a thick red outline. Red is only for one that counts, as chosen on [Night check](nightcheck.md). An inside door that stands open is drawn open in the plain colour, and nothing is red for it.
- **Something that needs a look**: an unlocked or jammed lock, or an appliance with a fault, gives the room the red outline too.
- **Somebody there, or movement**: a blue dot beside the room's name, or near it in a small room.
- **Water found**: the room is pale red with a thick red outline.
- **Something is not answering**: the room has a dashed outline. A device that is showing an error, not heard from, or with no reading is never shown as off or shut. The line under the picture names each, "Not answering: the larder temperature.", and each name opens its room. A device you have switched off in Indigo is left out altogether, as you turned it off on purpose.

**What the colours mean**, under the picture, opens a list of these, with the window or door whose sensor is not answering. It has only what your own plan can show.

**Temperature.** Below 16° the figure is blue, from 21° it is amber and from 24° red, and between 16° and 21° it is plain. In a house that reads Fahrenheit the steps are 61°, 70° and 75°, for every room alike: the page tells which house it is from what most of the rooms read. It is the same temperature as on the room's own page: a sensor in the room, else the presence sensors that sample temperature, else the thermostat on the wall, else the radiator valve. A figure that was read at a radiator is grey and has no colour of cold or warm, because a valve sits by the pipe and not in the room. A room with two or more valves has no single figure, never an average: each stands at its own place when the room's plan entry lists it under `readings` (`[{"id": <device id>, "at": [x, y]}]`), and the tile gives them all.

**Humidity** stands beside the temperature ("18.0° · 60%") on a screen of 700 pixels or more, where a sensor in the room measures it. A small room, and a phone, have no place for it, so it is the last thing said in the room's tile: "Quiet, 57% humidity".

**The tiles** have every room: those on the plan in the plan's order, and then the rest, such as the drive and the garden, under **Not on the plan**.

## What a small room leaves out

A word that would be too small to read is not drawn, and no word crosses a wall. When a room is too small for all of it, this goes first:

1. the room's size (not shown at all under 700 pixels)
2. the humidity
3. the second thing said, then the first
4. the temperature
5. the name, and then a number stands in the room, with "1 Conservatory, 2 En Suite" under the picture

The colours, the red of an open door and the dashed outline are never left out, and the tile has it all.

## When something is not as it should be

| What you see | What it means |
|---|---|
| "No floor plan has been drawn yet." | There is no drawing in Settings. The tiles are there all the same |
| "The drawing cannot be shown: ..." | There is a mistake in it, and the words name the part. Mend it in Settings, under All the settings as text |
| "The drawing did not come. Trying again." | The plugin did not send it. The page asks again, and a drawing that has come once stays |
| "Two things in the drawing need mending" | A room whose name no folder has, or a device that is no longer in Indigo. Open the line to see which |
| "Cannot tell: the readings have stopped." | The picture is as it was when the last reading came, with the time over it. Its colours are faint, and no window or door is drawn as if it were known to be open or shut |
| "A guest cannot see the floor plan." | This browser was let in with a guest link. Every room is there to look at |

## Drawing your plan

The plan is a list of room outlines you add in Settings, in **All the settings as text**, under the key `floorPlan`. Until you add one, the page is not in the menu, and at its own address it has the tiles and says how to draw one.

Take a floor plan picture (an estate agent's drawing, or a photo of a sketch) and note its width and height in pixels. Then give each room's corners as `[x, y]` points measured from the picture's top left, in order round the room:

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

- `room` is the room's Indigo folder name, exactly as it appears in the Rooms list.
- `label` is the name drawn on the plan. Leave it out to use the folder name, or set it to `""` for no name, as for a second outline of the same room (a hall and its lobby).
- `size` is the room's size as you want it written, such as `"3.7m x 3.5m"`, shown under its name. It may be up to 30 characters. It is shown on a screen of 700 pixels or more, and in a small room it is the first thing to be left out. A room with `"label": ""` shows none.
- `at` is where the name goes, for a room whose middle falls outside it, such as an L-shaped hall.
- `shapes` are fixtures such as wardrobes and cupboards: drawn, but not tied to a room. Their names are shown on a screen of 700 pixels or more, each that fits on its own shape.
- `openings` puts a window or door where it is on a wall: `[{"id": <device id>, "from": [x, y], "to": [x, y]}]`, the two ends of its stretch of wall, with the hinge at `from`. Shut, it is a thin line with its two ends marked. Open, the wall shows a gap, and the window or door swings 20 degrees outwards from its hinge. A dashed line means its sensor is not answering. Optional: `"kind": "sliding"`, or `"kind": "overhead"` for an up-and-over door (both show the gap alone when open), `"hinge": "to"` for the hinge at the other end, and `"flip": true` to swing it the other way (outwards is the side outside every room, and a door between two rooms swings to one side unless flipped). A garage door that the GarageDoor plugin reports is read from its own door state. For a door or window with no sensor leave out `id` and give it a `"label"`, and it is always drawn shut. One switched off in Indigo is not drawn.
- `marks` puts a single lamp or sensor where it is: `[{"id": <device id>, "at": [x, y]}]`. It is a ring, filled yellow when a lamp is on or blue when a sensor sees movement. Add `"kind": "light"` or `"motion"` if the guess is wrong.
- `lines` draws plain dashed lines, such as a roof ridge: `[{"from": [x, y], "to": [x, y]}]`.

A plan with a mistake is refused when you save, with the part named. A room name may be up to 60 characters and a label up to 40. A longer one is refused, not cut short. A room named on the plan that has no device folder is told under the picture, so a typing slip shows. To take the plan away, set `"floorPlan": {}`.

## Good to know

- The page reads the devices every few seconds, as the room pages do, and asks for the drawing once a minute, so a change in Settings shows without a reload.
- A screen reader has the picture as a list of rooms, each with the words of its tile but for the humidity, and the name of every window and door on the walls.
- Only one floor is drawn. A house with more floors can draw them side by side on one picture.
- Nothing on this page switches anything. It only opens room pages.
- The plan is sent only to a page that has the API key, like the device states. It is not in `rooms.json`, which the web server hands to anyone who can reach it. Anyone with the key can still see your house's layout, so share the key with care.
