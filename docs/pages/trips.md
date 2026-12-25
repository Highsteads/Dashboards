---
title: Trips
parent: Every page
nav_order: 35
---

# Trips — `trips.html`

![Trips: a made-up map of a morning out, with two stops, and earlier trips at the side. No place on it is real](../screenshots/trips.png)

A map of each trip somebody has made, with how long they were out, how far they went and where they stopped. It is the last of the five pages under **History**.

**The plugin draws no maps and collects no positions.** It shows what is put in one folder on the Indigo Mac. Something else has to save the maps there: a script of your own, fed by whatever knows where your phone has been. Mine come from such a script, which is not part of this plugin. The format is [below](#the-folder-and-its-files), in full, so that anybody can write one.

The page is in the list only while the folder holds at least one map. After the first map is saved, give the plugin half a minute and then load a page again.

## What the page shows

At the top, how many trips there have been in the last week (today and the six days before it) and about how many miles (a phone gives the number only). A long way with nothing heard on it, as in an aeroplane, is left out of those miles, and the line says so.

Under that, one trip, the newest first: a sentence such as "Out for an hour this morning, about 7 miles.", and, on a tablet or a computer, the stops, such as "Stopped in Harbourton for 35 minutes and in Ashby Cross for 5." With more than three places it counts the stops and names the longest.

Then the map. On a wide screen it is the large picture. On a phone it is a picture shaped for a phone, with the stops listed in words below, each with the number it has on the map.

Under the map:

- **Earlier** and **Later** go one trip at a time.
- **Full screen** shows the picture alone. On a phone or a tablet two fingers make it larger.
- **Delete** removes the map for good, after asking.
- **All trips**, on a phone, goes down to the list. There Earlier, Later and All trips are straight under the map, and the other two are under the stops.

**The list** stands beside the map on a wide screen and under it on a narrower one. It has this week first, then each month. The maps of one time away, two or more, are one row that opens, named after where they went. It is open by itself while one of its maps is shown. **Show earlier trips** fetches more, sixty at a time.

Times on this page are the ones written with the map, by the clock of the place. A phone set to another time zone does not change them.

The page asks again every two minutes while it is on screen. An address such as `trips.html?trip=2027-02-05%2010.06%20to%2012.54` opens at that map.

## Who can see the maps

They say where somebody has been, so it is worth knowing.

- **Anyone who can use your dashboards**: every browser you have paired with your API key. There is no PIN on this page. If you have ticked [Auto-seed the API key to LAN browsers](../getting-started.md#pairing-a-browser), that is every browser on your home network or your tailnet.
- **Not a guest link.** The page is not offered to a guest, and the guest's token opens nothing here.
- **Never over the Indigo reflector**, whatever **Refuse the reflector** is set to. Use the dashboards at home or over Tailscale.
- The pictures come from the plugin's own server on port 8177, which answers only [the networks you trust](../getting-started.md#which-networks-are-trusted). Each picture has a signed address that runs out after six hours, or when the plugin restarts. Anybody on those networks who is handed a copy of an address can open that one picture until then.

The plugin writes no place into the event log and sends the maps to nobody but the browser that asks.

## Deleting a map

Press **Delete** under the map and say yes to "Delete this map for good?". The plugin removes the large picture and the three files that go with it. They do not go to the Bin, though a backup of the Mac may still hold them.

You can also delete the large picture in Finder. Its files in `page` are then ignored, and you may delete them too.

## The folder and its files

The folder is called `Trip Maps` and sits beside `Python Scripts`:

```
/Library/Application Support/Perceptive Automation/Trip Maps/
    2027-02-05 10.06 to 12.54.png          the large picture: this is the map
    page/
        2027-02-05 10.06 to 12.54.png      shaped for a phone       (may be left out)
        2027-02-05 10.06 to 12.54.jpg      small, for the list      (may be left out)
        2027-02-05 10.06 to 12.54.json     the words                (may be left out)
```

There is no setting for where it is. The user that Indigo runs as must be able to read it and to delete from it.

**A map is its large picture.** No large picture, no map, whatever is in `page`. The other three go by the same name.

**The name** is anything printable that does not begin with a dot. The ending must be `.png` in small letters. A file that is a link is ignored, and so is a `page` folder that is one. Start the name with the date and times, as above (year, month, day, then the start and end with a dot in the time), and a map with no words still has its day and times on the page.

**The pictures.** The sizes the page is laid out for are these, though any size is shown whole. A picture over 20 MB is not sent.

| File | Kind | Size in pixels |
|---|---|---|
| `<name>.png` | PNG | 1400 wide, 1000 high |
| `page/<name>.png` | PNG | 780 wide, 860 high. Without it a phone shows the large one |
| `page/<name>.jpg` | JPEG | 360 wide, 257 high |

**Save the large picture last.** Write each file first under a name that ends some other way, such as `.part`, and then rename it, so that the page never reads half of one.

**The words** are one JSON object in UTF-8, no more than 32 KB. Every value is made up in this example:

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

Any of them may be left out. The page then says less.

| Name | What it is | What the page does with it |
|---|---|---|
| `version` | `1` | Nothing yet. Write it, in case the format changes |
| `name` | Whose phone it was | Nothing yet |
| `kind` | `"trip"`, or `"jump"` for a long way with nothing heard between, such as a flight | A jump has two ends and no stops, and its miles are not added to the week's |
| `left`, `back` | The start and the end, in seconds since 1970 (Unix time) | `left` puts the maps in order. The two give how long it lasted. Without `left` the order goes by the date and time in the name, and failing that by the file's own time |
| `journey` | A number that is the same for all the maps of one time away, such as the time they left home | Two or more with the same number are one row in the list |
| `day` | `"Friday 5 February 2027"` | Gives the date when the name does not begin with one |
| `from`, `to` | `"10:06am"`. Put `by ` in front when that end was not heard: `"by 10:06am"` | Said in the list, and in the question that Delete asks. Where there are both, the `by` is left out, and a `to` that had it reads "at the latest". A time on its own keeps its `by`. With neither, the times in the name are used |
| `zone` | `""` for your own clock, or such as `"Toronto time"`, `"UK time"` or `"local times"` | Said after the times. With a zone the page never says "today" or "yesterday". A city here may name the journey |
| `miles` | A number | "about 26 miles" |
| `ended` | `"home"`, `"lost"`, `"midnight"` or `"jump"` | Nothing yet |
| `title` | A few words, such as the places or `"Harbourton to London"` | The row in the list. It also heads a jump, and a trip that did not both start and end at home |
| `lines` | The list under the map, in order | See below |

Each of the `lines` has a `text`, which must be there, a `time`, which may be empty, and a `mark`:

- `"H"` is home, a green **H**.
- `"1"`, `"2"` and so on are stops, red numbers that should match the ones on your map. Write the `time` of a stop as `"10:31am to 11:18am"`, so that the page can say how long it was. A stop with no name has the `text` `"Stopped"`.
- `""` is anything else, such as where a phone was last heard.

A trip whose first line says `Left home` and whose last says `Back home` is headed "Out for …". For a jump, give one line for each end, with "last heard" and "next heard" in the `text`, such as `"Castleton Airport, next heard"` with the time `"9:20am, Saturday"`.

Every one of these is shown as plain text, never as part of the page.

## Where the numbers come from

All of them from the words file, as your script wrote it. The plugin does not look at the picture and works nothing out from it. The page adds up only the last week's count and miles, and how long each stop lasted.
