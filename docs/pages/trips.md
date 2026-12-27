---
title: Trips
parent: Every page
nav_order: 35
---


# Trips

![Trips: a made-up map of a morning out, with two stops, and earlier trips at the side. No place on it is real](../screenshots/trips.png)

This page shows a map of each trip somebody has made, with how long, how far and where they stopped. It is the last of the five **History** pages.

**The plugin draws no maps and collects no positions.** It shows what is put in one folder on the Indigo Mac.
You need something else to save maps there, such as your own script fed by whatever knows where your phone has been.
My script is not part of this plugin. The format is [below](#the-folder-and-its-files), so anybody can write one.

The page is listed only while the folder has a map. After saving the first, wait half a minute and reload.
It works at home and over Tailscale, never over the Indigo Reflector.

## What the page shows

At the top, the trips in the last week (today and the six days before) and about how many miles. On a phone, only the number.
Long ways that have a map of their own, such as flights and sailings, are left out of the miles, and the line says so.

Then one trip, newest first, with a sentence such as "Out for an hour this morning, about 7 miles by road"
or "Out for 15 minutes this morning, a walk of about half a mile".
On a tablet or computer it also lists stops, such as "Stopped in Harbourton for 35 minutes and in Ashby Cross for 5."
With more than three places it counts them and names the longest.

Then the map. A wide screen shows the large picture, and a phone a phone-shaped one with numbered stops listed below.

- **Earlier** and **Later** go one trip at a time.
- **Full screen** shows the picture alone. Pinch to enlarge on a phone or tablet.
- **Delete** removes the map for good, after asking.
- **All trips**, on a phone, goes to the list.

**The list** is beside or under the map, this week first, then by month. Two or more maps from one time away form one row that opens,
called by where you went, or for example "Cruise from Southampton" for three or more sailings with no more than two days ashore between them.
**Show earlier trips** fetches sixty more.

Times are the place's own clock, as written with the map. The page checks again every two minutes.

## Who can see the maps

They show where somebody has been.

- **Anyone who can use your dashboards**: every browser paired with your API key. There is no PIN here.
  With [Auto-seed the API key to LAN browsers](../getting-started.md#pairing-a-browser) on, that is every browser on your home network or Tailscale.
- **Not a guest.** Guests are not offered the page and cannot open it.
- **Never over the Indigo Reflector**, whatever **Refuse the reflector** is set to.
- The pictures come only to [trusted networks](../getting-started.md#which-networks-are-trusted). Each picture has a secret link lasting six hours or until the plugin restarts.
  Somebody on those networks given a link can open that one picture until then.

The plugin writes no place in the event log and sends maps only to the browser that asks.

## Deleting a map

Press **Delete** and answer yes to "Delete this map for good?". The large picture and its three files go, not to the Bin, though a Mac backup may keep them.
You can also delete the large picture in Finder. Its files in `page` are then ignored.

## The folder and its files

The folder is called `Trip Maps`, beside `Python Scripts`:

```
/Library/Application Support/Perceptive Automation/Trip Maps/
    2027-02-05 10.06 to 12.54.png          the large picture: this is the map
    page/
        2027-02-05 10.06 to 12.54.png      shaped for a phone       (may be left out)
        2027-02-05 10.06 to 12.54.jpg      small, for the list      (may be left out)
        2027-02-05 10.06 to 12.54.json     the words                (may be left out)
```

There is no setting for the location. The user Indigo runs as must be able to read and delete there.

- **A map is its large picture.** No large picture, no map. The other files have the same name.
- The **name** is anything printable not starting with a dot, ending `.png` in small letters. Shortcuts (links) are ignored, including a linked `page` folder.
- Start the name with date and times as above, and a map with no words still shows its day and times.
- **Save the large picture last.** Write each file under another ending, such as `.part`, then rename it.

**The pictures.** These are the sizes the page is laid out for, though any size is shown whole. A picture over 20 MB is not sent.

| File | Kind | Size in pixels |
|---|---|---|
| `<name>.png` | PNG | 1400 wide, 1000 high |
| `page/<name>.png` | PNG | 780 wide, 860 high. Without it a phone shows the large one |
| `page/<name>.jpg` | JPEG | 360 wide, 257 high |

**The words** are one JSON file in UTF-8, no more than 32 KB. These values are made up:

```json
{
  "version": 1,
  "name": "Alex",
  "kind": "trip",
  "left": 1801821960,
  "back": 1801832040,
  "journey": 1801821960,
  "day": "Friday 5 February 2027",
  "from": "10:06am",
  "to": "12:54pm",
  "zone": "",
  "miles": 26,
  "how": "24 by road, 2 on foot",
  "ended": "home",
  "title": "Harbourton and Ashby Cross",
  "lines": [
    {"mark": "H", "text": "Left home", "time": "10:06am"},
    {"mark": "1", "text": "Harbourton", "time": "10:31am to 11:18am"},
    {"mark": "2", "text": "Ashby Cross", "time": "11:38am to 12:27pm"},
    {"mark": "H", "text": "Back home", "time": "12:54pm"}
  ]
}
```

Any value may be left out, and the page then says less.

| Name | What it is | What the page does with it |
|---|---|---|
| `version` | `1` | Nothing yet. Write it in case the format changes |
| `name` | Whose phone | Nothing yet |
| `kind` | `"trip"`, `"walk"` for one made on foot, or `"jump"` for a long way of its own, heard or not, such as a flight or a sailing | A walk is told in the words of `far`. A jump has two ends, no stops, and its miles are not counted |
| `left`, `back` | Start and end, in seconds since 1970 (Unix time) | `left` orders the maps. Both give the length. Without `left`, the name's date and time, then the file's time, set the order |
| `journey` | The same number for all maps of one time away, such as when they left home | Two or more make one row in the list |
| `day` | `"Friday 5 February 2027"` | Gives the date if the name has none |
| `from`, `to` | `"10:06am"`. Start with `by ` if that end was not heard | Shown in the list and the Delete question. With both, `by` is dropped, and a `to` that had it reads "at the latest". Without either, the name's times are used |
| `zone` | `""` for your clock, or such as `"Toronto time"` or `"local times"` | Shown after times. With a zone the page never says "today" or "yesterday". A city here may name the journey |
| `miles` | A number. A walk with a `far` may have a decimal, such as `0.6` | "about 26 miles". A walk's are only added to the week's, and the sum is rounded |
| `far` | For a walk only: how far, as you would say it. It starts with `about` or `less than` and has only small letters, digits and spaces, such as `"about half a mile"` | "a walk of about half a mile". A walk without it is told like a trip |
| `how` | How it was made: `"by road"`, `"on foot"`, `"by bike"`, `"by train"`, `"by boat"`, `"by ship"` or `"by air"`. For more than one, each with its miles, which must add up to `miles`: `"24 by road, 2 on foot"`. One way by itself has no number | Said after the miles. A jump `"by air"` is counted as a flight and one `"by ship"` as a sailing |
| `ended` | `"home"`, `"lost"`, `"midnight"` or `"jump"`, or for a walk `"unseen"`, when nobody can tell at what time it ended. Its `to` and `back` are then when it was last heard | A walk that is `"unseen"` reads "from 2:00pm, last heard 2:12pm", its length of time is not said, and when no stops are known the page does not claim that there were none. The others: nothing yet |
| `title` | A few words, such as `"Harbourton to London"` | Names the row, a jump, or a trip not starting and ending at home |
| `lines` | The list under the map, in order | See below |

Each line has a `text` (required), a `time` (may be empty) and a `mark`:

- `"H"` is home, a green **H**.
- `"1"`, `"2"` and so on are stops, red numbers matching your map. Write a stop's `time` as `"10:31am to 11:18am"` so its length shows. An unnamed stop has `text` `"Stopped"`.
- `""` is anything else, such as where a phone was last heard.

A trip from `Left home` to `Back home` is headed "Out for …". For a jump, give one line per end with "last heard" and "next heard",
such as `"Castleton Airport, next heard"` with time `"9:20am, Saturday"`, or the place alone if the phone was heard there at that time.
All words are shown as plain text.

## Where the numbers come from

All from your words file. The plugin does not look at the picture. It adds up only the last week's trips and miles, and each stop's length.
