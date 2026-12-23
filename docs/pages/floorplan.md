---
title: Floor plan
parent: Every page
nav_order: 31
---

# Floor plan — `floorplan.html`

The house from above, with each room coloured by what is happening in it. Tap a room to open its room page. It is under **Rooms** in the list of sections.

## What it shows

Each room is coloured by its own devices, read the same way its room page reads them:

- **Lights on**: the room is filled amber, and says how many lights are on. A light whose state is only the last command sent (a fire worked by radio, listed under `openLoop`) is not counted as a light, nor is a fan, which is named when it runs. It shows as "the fire on" only when its plug measures it on.
- **A switch on**: a device listed under Other switches (a floor-heating switch, say) is named when it is on, as "floor heating on", and never counted as a light.
- **A window or door open**: the room has a thick red outline, and says what is open. A contact sensor whose name has the word "door" in it counts as a door, and any other counts as a window. A garage door run by the GarageDoor plugin counts as open whenever it is not closed, including while it moves.
- **Occupied, or movement**: a blue dot beside the room's name, or near it in a small room, while a motion or presence sensor sees someone. In words the room is "occupied" when a presence sensor sees somebody, and has "movement" when only a motion sensor or a camera does.
- **Water found**: the room is pale red with a thick red outline when a leak sensor in it is wet. A leak sensor never counts as movement.
- **A device not reading**: the room has a dashed outline and says how many devices are not reading. A device that is showing an error, not heard from, or with no reading is never shown as off or shut, so a window sensor with a flat battery shows as not reading. A device you have switched off in Indigo is left out altogether, as you turned it off on purpose. A room says "all quiet" only when every device in it can be read.
- **Windows and doors**: a contact sensor can be drawn where it is on a wall, as a plan draws it. Shut, it is a thin line in the wall with its two ends marked. Open, the wall shows a gap and the window or door swings 20 degrees outwards from its hinge. A sliding door shows the gap alone. A dashed line means its sensor is not reading. Add it to the plan under `openings`: `[{"id": <device id>, "from": [x, y], "to": [x, y]}]`, the two ends of its stretch of wall, with the hinge at `from`. A door or window with no sensor can be drawn too: leave out `id` and give it a `"label"`, and it is always drawn shut. A `"marks"` list of `{"id": device id, "at": [x, y]}` puts a single lamp or motion sensor where it is: a ring, filled yellow when a lamp is on or blue when a sensor sees movement (add `"kind": "light"` or `"motion"` if the guess is wrong). A `"lines"` list of `{"from": [x, y], "to": [x, y]}` draws plain dashed lines, such as a roof ridge. A garage door the GarageDoor plugin reports can be placed the same way, read from its own door state (closed is shut, anything else but unknown is open). Optional: `"kind": "sliding"`, `"kind": "overhead"` for an up-and-over door (both show the gap alone when open), `"hinge": "to"` for the hinge at the other end, and `"flip": true` to swing it the other way (outwards is the side outside every room, and a door between two rooms swings to one side unless flipped). A sensor switched off in Indigo is not drawn, and a window or door drawn this way does not also turn the room's outline red.
- **Humidity**: shown beside the temperature ("18.0° · 60%") where the room's temperature comes from a temperature or presence sensor that measures it. A room read from its radiator valve or from a thermostat shows none. A room too narrow for both keeps the temperature.
- **Temperature**: blue under 16°, plain from 16° to 21°, amber from 21° to 24° and red from 24°. Only the number is coloured, as the room's fill already says lights on or water found. It is the same room temperature as the room's own page: a temperature sensor in the room, else the presence sensors that sample temperature, else the thermostat on the wall or the radiator valve, with "heating" while a radiator in the room is heating. A room with two or more radiator valves shows each reading by itself, never an average: at its own place when the room's plan entry lists it under `readings` (`[{"id": <device id>, "at": [x, y]}]`), else side by side under the name. A radiator reading that has not been refreshed for hours is left out, and so is its call for heat. A thermostat ticked in Settings as not measuring the room's air is left out too, as it is from the average on the Heating page.

**Room by room** says the same in words for every room, under the plan or, from 1280 pixels wide, beside it, with the rooms that are not on the plan (a garage, the drive, the garden) listed under **Not on the plan**. A room folder with nothing the page reads, such as one holding only plugs, is left out.

## Drawing your plan

The plan is a list of room outlines you add in **Settings → Raw JSON**, under the key `floorPlan`. Until you add one, the page lists every room in words.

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
- `size` is the room's size as you want it written, such as `"3.7m x 3.5m"`, shown under its name. It may be up to 30 characters. In a small room it is the first thing to be left out, so the live lines keep their place. It is shown only where the room's name is: a room with `"label": ""`, or a name too long for the room, shows no size.
- `at` is where the name goes, for a room whose middle falls outside it, such as an L-shaped hall.
- `shapes` are fixtures such as wardrobes and cupboards: drawn, but not tied to a room.

A plan with a mistake is refused when you save, with the part named. A room name may be up to 60 characters and a label up to 40. A longer one is refused, not cut short. A room named on the plan that has no device folder is listed under the plan, so a typing slip shows. To take the plan away, set `"floorPlan": {}`.

## Good to know

- The page reads the devices every few seconds, as the room pages do, and the room list once a minute.
- Only one floor is drawn. A house with more floors can draw them side by side on one picture.
- Nothing on this page switches anything. It only opens room pages.
- The plan is sent only to a page that has the API key, like the device states. It is not in `rooms.json`, which the web server hands to anyone who can reach it. Anyone with the key can still see your house's layout, so share the key with care.
- A line that would be too small to read is left out, so on a phone a small room may show very little. It gives up its size first, then its humidity, what is on, "heating", its name and its temperature. The words of a leak go last. The colours and the list of rooms still say it all.
