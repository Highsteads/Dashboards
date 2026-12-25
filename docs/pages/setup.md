---
title: Setup
parent: Every page
nav_order: 24
---

# Setup — `setup.html`

The way a new browser gets its API key without anyone typing one. Generate a link from **Plugins →
Dashboards → Generate One-Time Setup Link (+QR)**, open it on the device, and this page stores the
key and goes on to Home, or to the page you had opened in this browser before it was paired (3.115.0).

## What it shows

A single card. On a good link it says "This browser is paired." and opens the dashboards. On a link that has been used, is
more than ten minutes old or has lost part of its address: **"This setup link did not work."**, with the reason,
how to make a new one, and a link to Home for typing the key in by hand instead. If the house does not answer, it
says that the browser is not paired yet and has a **Try again** button, because the same link may work in a
minute. A browser that will not keep the key, as in private browsing, is told so here and on the form on Home.

## How it works

The token is the part of the address after the **#**, which a browser does not send with its requests. The page
fetches the token's file, takes the API key out of it,
stores the key, then calls `burnSetupToken` to delete the file so the link cannot be used again. That
call is made with the key it has just received. If the plugin is restarting at that moment the page leaves the
file, because every link is cleared away ten minutes after it was made.

## Worth knowing

- There is no picture of this page, because a good setup link is a working key.
- The form on Home, **Connect this browser to the house**, is the way to do it by hand, and the card links straight to it when a
  link does not work.
- This is how a new install pairs its devices: *Auto-seed the API key to LAN browsers* under
  Configure is off for a new install from 3.46.0. With it on, a browser on the home network or the
  tailnet pairs itself and never needs this page, but so does anyone else's.
