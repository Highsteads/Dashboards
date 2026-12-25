---
title: The whole bill
parent: Every page
nav_order: 42
---

# The whole bill — `bill.html`

![The whole bill, in a made-up house: today, yesterday and the day before, the month so far, the last two weeks, and Octopus's last bill beside this page's figure for it](../screenshots/bill.png)

What Octopus charges the house, electricity and gas together with both standing charges, less what was sold and what came back for free hours. It has what the Cost page had until 3.113.0, and beside it the bills that Octopus has really sent.

[Money](money.md) compares, and this page does not: it only adds up what is charged. Where there is no gas on the account, every line about gas is left out.

It needs SigenEnergyManager. Without that plugin the list of sections leaves the page out, and a bookmark to it opens Home. A guest's device is not offered it.

## Down the page

**The sentence.** "June has come to £41.20 so far, electricity and gas." It is what is left after what was sold and the free hours, and the line under it says what those were, over how many settled days, and how the Octopus account stands. When Octopus has settled nothing for longer than usual, it says since when, and whether it is only the gas that is waited for.

**Day by day.** Today, yesterday and the day before beside each other, with a row for each charge and the kWh it was for. The four charges add up to the bill, and less what was sold and any free hours they add up to what the day came to. Gas that is a copy says which day it was copied from. Under the table is how much of each bill the selling covered, and which days can still change. If the last reading is from before midnight, each day keeps its own name and the page says when it was read.

**The month.** The bill before selling and free hours, what those took off it and what is left. After seven settled days it says what the month will come to at this rate, with them taken off. How much of the bill is gas has a line of its own, and the title says how many days are settled.

**The last 30 days.** A bar for each settled day, with the bill above the line and what was sold below it. The sentence over it adds them up. A day that is not settled is a gap, not a day at nothing.

**Electricity, week by week.** The last 7 days beside the 7 before, and beside the same days a year ago once there is a year on record. The 7 before are left out until all seven are on record, and in the first week it counts the days there are.

**What Octopus billed.** Octopus's last bill beside this page's own sum for the same days, line by line, with how far apart the two are and which way. The money for electricity bought and for gas has the standing charge in it, so it is more than the kWh beside it would cost by themselves. This page's sum stands there only when every line of the bill has come. The earlier bills are folded away under it. Where a bill paid you, the difference says whether this page makes it more to you or less. It needs SigenEnergyManager 5.156.0 or later. With an older one the card is not there.

**How sure is the gas?** Closed until you press it: why gas is the least certain line, and what a settled day means.

## Where the numbers come from

- The days, the month and the balance of the account are SigenEnergyManager's, which reads what Octopus has settled for your account.
- With SigenEnergyManager 5.155.0 or later a settled day's electricity is priced from Octopus's own half-hour readings. Before that it is priced from the house's own half-hour record.
- What was sold is counted by the house's own meter, at Octopus's price.
- The bills are the ones on your Octopus account, read by SigenEnergyManager.
- The two weeks of electricity are this plugin's own record, the one that Money uses.

## Refresh

The days and the month every 5 minutes, the weeks every 15, and the bills once an hour. They move only when Octopus settles a day.

## Worth knowing

- **Octopus settles a day about a day later.** Until then today and yesterday can change.
- **Gas has no live meter.** A day that is not settled has a copy of the latest settled day's gas. The meter counts cubic metres and Octopus bills kWh, and the figure that turns one into the other moves a little each month, so a gas line can be a little out.
- **A bill is not a month.** Octopus bills from the same day of each month, so none matches a calendar month here.
- **Free hours.** Octopus charges for them and pays them back afterwards. This page takes that off the bill. Money counts it as paid on top, so the two differ by that much for the same month, and the page says so.
- A charge that has no price yet has no figure, and neither has the total under it. It is never shown as nothing.
- **Another supplier.** The page adds up the days that Octopus has settled. A house that is not with Octopus has none, and the page says so.
