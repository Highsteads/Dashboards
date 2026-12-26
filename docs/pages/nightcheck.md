---
title: Night check
parent: Every page
nav_order: 33
---

# Night check

<video controls playsinline preload="none" width="860" poster="../video/night-check.jpg" aria-label="A film of Night check, part by part" style="max-width:100%;height:auto">
  <source src="../video/night-check.mp4" type="video/mp4">
</video>

*What each part of the page does, in 49 seconds. The words are on the screen, and there is music.*

![Night check, in my own house: sixteen doors, windows and locks, all shut, the six lights that are on indoors, and who is at home](../screenshots/nightcheck.png)

Is the house shut, and if not, what needs doing? A page for before bed or while you are away. It is under **Home**
in the list, and the sentence at the top of Home opens it too.

## What it needs

Door and window sensors, locks or garage doors in Indigo. Choose which count, as below. It is not offered to a
guest.

## Down the page

**The answer.** The same sentence as Home: "Everything is shut and locked.", "The kitchen window is open." or "Two
things are open." Water comes first. "Cannot tell if the house is shut." comes with the sensor's name. The line
also starts with anything that [must stay on](settings.md#must-stay-on) and is off or silent: "The kitchen freezer
is off, and must stay on."

**Do this first.** Only when something is wrong. Each open, unlocked, jammed or unreadable door, window, lock or
garage door has a pale red row with its name, since when, and what can be done. An open garage door has a
**Close** button, **which shuts it at one press**, if its opener is set up in the room's settings or as a favourite on Home. An unlocked lock has a link to
its door button on Home, if there is one, to see how it stands. That button can only open a locked door. **It cannot lock one, and nor can this page.**

**Windows and doors.** Everything counted that is well, locks and garage first. A window says since when it has
been shut and when its sensor was last heard: "Shut since 9:12pm yesterday. Heard 21 minutes ago". Long lists
fold behind **Show them**.

**Lights on.** Every indoor light that is on, with a switch. With two or more, one button turns them all off at
one press. When none is on it says "No lights are on indoors." If one does not obey, "1 of 3 failed" shows beside
the button. What must stay on has no switch and is not included. A fan is not a light and is left running.

**Outside.** Lights on outside, each with a switch and no all-off button. Which rooms count as outside is the
same as on [What's on](active.md).

**Who is at home**, as on Home. Somebody just gone out can still show as home for up to about seven minutes.

**Tonight.** What the house will do until 7am, such as when the battery charges and when heating changes. By day
it is headed "Until 7am tomorrow". **Show all** gives each heating change with its time, and **Battery plan** opens
[that page](plan.md).

**Last seen by the cameras.** Who or what the DahuaEvents camera sensors saw in the last 12 hours, newest first,
up to six, such as "11:48pm Drive: somebody". Each plays the recording. A doorbell press is always kept.

Empty groups are left out. On a wide screen what is open or shut and the lights are on the left, and the rest on
the right.

## When it cannot tell

A sensor that is disabled, in error, silent or not heard for longer than its limit is described as such, never
"Shut", because a flat battery leaves it saying its last state for ever. The limit is 25 hours, or what you set
under Heating and sensors on [Settings](settings.md).

If the readings stop for over half a minute, the answer is withdrawn: "Cannot tell: the readings have stopped."
A wall panel that has lost the house never goes on saying that everything is shut. The buttons under Do this first
go until the house answers again.

## Choosing what counts

At first the page counts every window and door sensor, lock and garage door it can find. That usually includes
some that do not belong, such as an inside door or a freezer door. Press **Choose what is counted**, tick the
outside windows and doors, locks and garage doors, and press **Save**. Home and every screen use this choice.
Afterwards the button reads **Change what is counted**, and **Count everything again** removes it. A sensor the
page does not recognise is under **Other on/off sensors**.

If a chosen device is later deleted, the page says a chosen sensor is gone and stops saying everything is shut.
Choose again.
