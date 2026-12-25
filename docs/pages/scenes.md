---
title: Scenes
parent: Every page
nav_order: 13
---

# Scenes — `scenes.html`

![The Scenes page as it was before 3.109.0](../screenshots/scenes.png)

*The picture shows the layout before 3.109.0. The one described here is new in 3.114.0.*

Every Indigo action group as a button, in its own folder. The page is under **Rooms** in the list of sections, and
a guest does not see it.

## Down the page

**The answer.** "Press a scene to run it.", and under it how many there are: "34 scenes, by room. You are not asked
first." The last part is left out while a door here cannot be read, because the page asks before it moves that one. If a scene here opens a door, and that door stands open, the sentence says that instead: "The
garage door is open.", and under it that each scene runs as soon as you press it.

**A card for each folder.** The folders with the name of a room come first, in the order of
[Every room](menu.md#every-room), then the others by name, and the scenes that are in no folder last, under **Other
scenes**. A scene's name is shown without the folder's name in front of it, and an underscore is shown as a space.

The cards stand under one another in three columns on a computer and two on a tablet, so read down a column and then
go on to the next. None of them changes its place while you look.

**A row for each scene**, with a **Run** button. Two or more whose names differ only in their last word share a
row, so "Hall Lamp Off" and "Hall Lamp On" are **Hall Lamp** with the buttons **Off** and **On**, and a fan's
steps stand side by side. The words that do this are Off, On, Open, Close, Up, Down, Start, Stop and a percentage.
A line under the name gives the description that the action group has in Indigo, if you wrote one, and says "On
Home" when the scene is a favourite.

**A door.** A scene that opens or closes a door stands on that door's own row, the same one that Home and the room
have, with whether it is open or shut and the one button that makes sense. The page knows which scenes those are
from the door's entry in its room, or from a door among the favourites. The other scene is in a fold under the row,
"Close it anyway", for when you want it whatever the sensor says. A scene that you hide in Settings is not
offered on the door's row either.

**At the foot** it says how many scenes are hidden, and that the Settings page is where to hide one or put one on
Home.

## What you can do here

Press a button and the scene runs, with no question first. The button is red until Indigo has answered, and
then the line under the name says "Sent at 9:19pm", or in red why it was not sent. "Sent" means that Indigo took it.
Another button of the same row can be pressed at once, so Off is sent while On is still on its way, and the row then
speaks of the last one pressed. If no answer comes at all, it says that the scene may not have been done, because
only the answer may have been lost.
What the scene then does is not checked here, unless you have told the plugin which devices to watch for it, with
[`actionWatch`](../configuration.md). A door is watched, as everywhere else.

One thing is asked about first: a scene for a door whose sensor is not answering, or that is on its way, because
the page cannot tell you what it will do. The same goes for a door that is stuck part way.

## Where the data comes from

The plugin's own list of the action groups, asked for once a minute, so one that you add in Indigo is here a
minute later without a restart. The page's doors are read every few seconds, and only if it has one.

Until 3.114.0 the list was a file, `scenes.json`, in the web server's public folder, where anybody on your network
could read the names of your scenes. It is now sent only to a browser that has the key, and the plugin takes the
old file away when it starts. The names of the scenes you hide are not sent at all.

## When something is not as it should be

| It says | What it means |
|---|---|
| "There are no scenes yet." | Indigo has no action groups |
| "All four scenes are hidden." | Every one is ticked in Settings, under Scenes |
| "Cannot reach the house. Trying again." | The last list stays, and its buttons still try |
| "Asking the house" | No answer yet, after two seconds |
| "The house refused this device's key." | The key is wrong or has been changed. After three refusals in a row the page takes you to where a key is given |
| "The dashboards are not served over the Indigo reflector." | You have switched that off in the plugin's settings, and this browser came that way |
| "The garage door is stuck part way." | The door stopped between open and shut, so go and look |
| "A guest cannot run scenes." | This browser was let in with a guest link |
| "No reading since 9:12pm", on a door | The door's sensor has not been read since then. Its scenes are in the fold, and ask first |

## Worth knowing

- A test or a diagnostic group shows up here too unless you hide it. A whole folder can be hidden with one tick.
- The page does not know which scene was last used, or whether its lights are still as it left them, so no button is
  drawn as the one that is on.
