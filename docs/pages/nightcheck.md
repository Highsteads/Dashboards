---
title: Night check
parent: Every page
nav_order: 33
---

# Night check — `nightcheck.html`

<video controls playsinline preload="none" width="860" poster="../video/night-check.jpg" aria-label="A film of Night check, part by part" style="max-width:100%;height:auto">
  <source src="../video/night-check.mp4" type="video/mp4">
</video>

*What each part of the page does, in 49 seconds. The words are on the screen, and there is music.*

![Night check, in my own house: sixteen doors, windows and locks, all shut, the six lights that are on indoors, and who is at home](../screenshots/nightcheck.png)

Is the house shut, and if not, what needs doing? It is a page for a look before bed, or when you are away.
It is under **Home** in the list of sections, and the sentence at the top of Home opens it too. The layout
described here is new in 3.110.0.

## Down the page

**The answer.** The sentence that Home has, made from the same readings, so the two always agree:
"Everything is shut and locked.", "The study window is open.", "Two things are open." Water that a leak sensor
has found comes first. While a sensor cannot be read it says "Cannot tell if the house is shut.", and the line under it names the sensor.
That line begins with anything that [must stay on](settings.md#must-stay-on) and is off or does not answer, "The
kitchen freezer is off, and must stay on."

**Do this first.** Only there when something is wrong. Each door, window, lock or garage door that is open,
unlocked, jammed or cannot be read has a pale red row with its name, since when, and what can be done from
here. An open garage door has a **Close** button where the page knows its opener, from the door's room or
from a button on Home. A lock that is not locked has a link to its door button on Home, if there is one: the
page never locks or unlocks anything itself.

**Windows and doors.** Everything counted that is as it should be, with the locks and the garage first. A
window says since when it has been shut and when its sensor was last heard from: "Shut since 9:12pm
yesterday. Heard 21 minutes ago". The time comes from the record of today and yesterday, so a window that
nobody has used in that time has none. On a phone, four or more are folded behind **Show them**, and on a wider
screen thirty-one or more.

**Lights on.** Every light that is on indoors, with its switch, and with two or more one button that turns
them all off. When none is on it says so, "No lights are on indoors.", and names one that is not answering.
When one of them does not go, "1 of 3 failed" stands beside the button, and that light
keeps its row with its switch. What [must stay on](settings.md#must-stay-on) has no switch here and is not in
the button's number. Nor is a lamp on a plug that its own setting holds on, which says "Stays on" where its
switch would be. A fan is not a light: it is not listed, and the button leaves it running. A lamp on a
plug is called without the word "Plug", as on What's on.

**Outside.** The lights that are on in the garden, on the drive or in another place outside, each with its
own switch. No button turns them all off, because many of them are meant to be on all night. Which places are
outside goes by the name of the room, as on [What's on](active.md).

**Who is at home**, in the words of Home. Somebody who has just gone out can still be shown as at home for up
to about seven minutes.

**Tonight.** What the house is going to do until 7am, as Home has it under Coming up, such as when the
battery charges and when the heating changes. In the daytime it is headed "Until 7am tomorrow". The line
about the heating counts the rooms that change and says by when, and **Show all** on it gives each change with its time. It
reads **Hide** while they are shown. **Battery plan** opens [that page](plan.md).

**Last seen by the cameras.** Who or what the DahuaEvents camera sensors last saw in the last 12 hours, the
newest first and six at most, such as "11:48pm Drive: somebody". Each is a link that plays the recording from
just before. Cameras that saw the same kind of thing within a minute share one row, "4:30pm Drive and Porch:
a vehicle". A press of the doorbell keeps its row, however many are newer. When there was none the part is left
out.

A group with nothing in it is left out. On a wide screen what is open or shut and the lights are at the left,
and the rest is at the right.

## When it cannot tell

A sensor that is switched off in Indigo, showing an error, not answering or not heard from for longer than
its limit says which of those it is, and never "Shut", because a sensor with a flat battery keeps saying its
last state for ever. The limit is 25 hours, or what you set on the [Settings](settings.md) page under Heating
and sensors.

If the readings themselves stop for more than half a minute, the answer is withdrawn: "Cannot tell: the
readings have stopped.", with what it last read and when. An "Everything is shut" is never left standing on
a wall panel that has lost the house. The rows stay as they were read, with the time in their heading. The
ones under Do this first have no buttons until the house answers again.

## Choosing what counts

Until you choose, the page counts every window and door sensor, every lock and every garage door it can
find, and says so. That usually includes things that do not belong: an inside door, a freezer door, the two
raw contacts a garage door is built from. Press **Choose what is counted**, tick the windows and doors to
the outside, the locks and the garage doors, and press **Save**. The choice is kept in the plugin's settings
(key `nightCheck`), so every screen uses it, and Home with them. After that the button reads **Change what
is counted**, and **Count everything again** removes the choice. A sensor that the page does not recognise
as a window or door is under **Other on/off sensors**, where it can be ticked. If the plugin is updated while the
list is open, the page keeps your ticks and says so at the top, and loads itself again once the list is shut.

If a chosen device is later deleted, the page says that a chosen sensor is gone, with a button that opens
the list, and no longer says that everything is shut. Choose again to put the list right.

The settings can also be set in Settings, in **All the settings as text**:

```json
"nightCheck": {"openings": [111, 222], "locks": [333], "garages": [444]}
```

Each list holds device ids. The choice is sent only to a screen with the API key, never to a guest, whose
device is not offered this page.

## Where the readings come from

The device list that every page shares, asked for every 3 seconds, and the saved choice every minute. The
day's record, which gives the times, is asked for once when the page opens, and again when you come back to it
after a while. The battery's plan, the heating and the weather for Tonight are asked for as Home asks for them.
