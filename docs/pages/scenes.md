---
title: Scenes
parent: Every page
nav_order: 13
---

# Scenes

![Scenes, in my own house: every action group as a button, in its own room](../screenshots/scenes.png)

Every Indigo action group as a button, in its own folder. It is under **Rooms** in the list, and a guest does not
see it.

## What it needs

Action groups in Indigo, and a paired browser.

## Down the page

**The answer.** "Press a scene to run it.", then "34 scenes, by room. You are not asked first." **Scenes run at
once when you press them, with one exception below.** If a scene here opens a door that is now open, the sentence
says that instead: "The garage door is open."

**A card for each folder.** Folders named after a room come first, in [Every room](menu.md#every-room) order, then
the others by name, then **Other scenes** (no folder). The folder name is dropped from a scene's name, and an
underscore shows as a space.

**A row for each scene**, with a **Run** button. Scenes whose names differ only in their last word share a row,
so "Hall Lamp Off" and "Hall Lamp On" make **Hall Lamp** with **Off** and **On**. The words that do this are Off,
On, Open, Close, Up, Down, Start, Stop and a percentage. A line under the name gives the description you wrote in
Indigo, and says "On Home" when it is a favourite.

**A door.** A scene that opens or closes a door stands on that door's own row, with whether it is open or shut and
the one button that makes sense. The other scene is in a fold under the row, "Close it anyway", for when you want
it whatever the sensor says. A scene hidden on Settings is not offered here.

**At the foot** it says how many scenes are hidden.

## What a press does

The scene runs, with no question first. The button is red until Indigo answers, then the line reads "Sent at
9:19pm", or in red why not. "Sent" means Indigo took it, not that the scene did what you wanted. If no answer
comes, it may still have run. A scene's effects are not checked, unless you have told the plugin which devices to
watch, with [`actionWatch`](../configuration.md). Doors are always watched.

You are asked first only for a door whose sensor is not answering, is moving, or is stuck part way.

## When something is not as it should be

| It says | What it means |
|---|---|
| "There are no scenes yet." | Indigo has no action groups |
| "All four scenes are hidden." | All are ticked under Scenes on Settings |
| "Cannot reach the house. Trying again." | The last list stays, and its buttons still try |
| "Asking the house" | No answer yet |
| "The house refused this device's key." | The key is wrong or changed. After three refusals the page takes you to where a key is given |
| "The dashboards are not served over the Indigo reflector." | You turned that off in Configure, and this browser came that way |
| "The garage door is stuck part way." | Go and look |
| "A guest cannot run scenes." | This browser came in with a guest link |
| "No reading since 9:12pm", on a door | Its sensor has not been read since then. Its scenes are in the fold and ask first |

## Worth knowing

- A test scene shows here too, unless you hide it on Settings. A whole folder can be hidden with one tick.
- No button shows as "on", as the page does not know which scene was last used.
- A scene you add in Indigo appears within a minute.
