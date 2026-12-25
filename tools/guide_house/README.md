# The made-up house of the guide's pictures

**The guide's pictures are now of the real house, from `tools/real_house`.** Only `trips.png` is still taken here,
because a real map says where the house is and when nobody was in it.

The house here does not exist. The pages are the ones in the bundle, as
they stand, and this tool gives them a house to show: ten rooms, 67 devices, five drawn cameras, a battery, two
roofs of panels and a car, at half past two on a bright Wednesday in April, and again at half past eight that
evening. No reading, name, plan, bill or map in it comes from a real home.

## Taking the pictures

```bash
node tools/guide_house/shoot.mjs --out docs/screenshots                 # all of them, about four minutes
node tools/guide_house/shoot.mjs --out docs/screenshots money index     # only these
node tools/guide_house/shoot.mjs --list                                 # their names
```

It needs node 22 or newer, Google Chrome (or `CHROME=/path/to/it`) and `python3`, and no packages. A run says of
each picture its size and anything that went wrong in the page. Look at every picture afterwards, at full size.
Take `screen` again after a new version, because the page shows the version.

Every page but the phone's is 1280 wide. `CLOSE`, at the top of `shots.mjs`, is the width of Heating and Nights, whose
words stand closest together: 1440 gives them more room.

## What keeps it apart from a real house

- It listens on this Mac only, on a port of its own, and Chrome can reach nothing else: every other name leads nowhere.
- Whatever would switch, save or send something is refused, and the run says so.
- A question that it has no answer to is refused too, and the run says which. Nothing is asked of a real server.

## The files

| File | What is in it |
|---|---|
| `shoot.mjs` | Starts the house and one Chrome, sets the clock and the screen, and takes each picture |
| `shots.mjs` | The list of pictures: the page, the size, day or evening, and what is pressed first |
| `serve.mjs` | The web server: the bundle's pages, with the house behind them |
| `replies.mjs` | What the house answers, message by message |
| `house.mjs` | Rooms, devices, scenes, cameras and the habits that say what is on and when |
| `energy.mjs` | Sun, battery, tariff and bills, for the day and the year before it |
| `money.py` | Those days through the plugin's own savings model, for Money |
| `drawings.mjs` | The camera pictures and the map of a trip |
| `png.mjs` | Makes a picture smaller without a package |

Each thing is made up once. A light that the diary says went on at six is on in the history, on its room's page
and in the evening's pictures, and the battery has one level everywhere. When a page asks for something new, put
it in `replies.mjs` and take it from the same habits. `tests/test_guide_house.mjs` holds this to account.

The pictures inside the film are its own, from `tools/record_tour.py`, but for the wall of pictures at its end,
which uses these.
