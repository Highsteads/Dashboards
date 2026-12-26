---
title: Start with nothing but Claude
nav_order: 3
---

# Start with nothing but Claude

This page is for somebody who runs Indigo, has never written code and thinks the rest of this site looks too
complicated. **Claude wrote every page on this site, the plugin behind it and these docs.** I did not type any of it. I
said what I wanted in plain English, looked at what came back and said what was wrong.

## What you are looking at

**These dashboards are my view of my house.** The rooms are mine, the energy pages exist because I have solar and a
battery, and the Plugs page exists because I wanted to know what each thing costs. Yours will be different, and they
should be.

A page can show or control anything Indigo can: switches, dimmers, colours, doors and windows, triggers, schedules,
action groups and scripts. Look through [every page](pages/index.md), keep the ideas that suit your house, ignore the
rest, and ask for the pages you want.

## What you need

- **A Mac that stays on, running Indigo 2025.2.** The plugin runs on it, and Indigo's own web server hands out the pages.
- **An Indigo API key.** That is a long code, like a password, that lets the pages read and switch your devices.
  [Getting started](getting-started.md#an-indigo-api-key) says how to get one. See also
  [What you need](what-you-need.md).
- **A paid Claude plan.** Claude Code is the version of Claude that can do things on your Mac, and it is **not on the free
  plan**. Pro is the cheapest plan that has it. You can also pay as you go through an Anthropic Console account. When I
  wrote this, Pro was £18 a month, or £15 a month paid for a year, VAT included.
  [Anthropic's pricing page](https://claude.com/pricing) has today's figure.
- **Nothing else to install first.** Claude can install an MCP server, Tailscale, Homebrew and the camera programs when
  you get to them.

## What Claude Code is

The Claude you may know is a chat window. Claude Code runs on your Mac. It can read and write files, run commands,
download and install software, and check what happened. It asks before doing anything that matters. It never needs your
passwords: when something needs signing in, it opens the page and waits for you. It comes as the Code tab in the Claude
desktop app, or in Terminal. Either will do.

## Can I use Claude chat instead?

Partly. The chat version is on the free plan.

**Claude chat**, on claude.ai or in the desktop app's Chat tab, can explain each step and write things for you to paste.
It cannot touch your Mac.

**Claude chat with an MCP server** gets much further. An MCP server is an add-on that lets Claude ask Indigo about your
devices. The desktop app can run one, and Anthropic offers these connections on every plan, though the free one is
limited. The app has to be on a Mac at home, or on your Tailscale. Do not open your MCP server to the internet so that
claude.ai can reach it.

**Claude Code** installs, builds and fixes. Every step below that says *install* or *build* needs it.

| | Claude chat | Chat + an MCP server | Claude Code + an MCP server |
|---|---|---|---|
| Plan | Free upwards | Free upwards | Pro upwards |
| Runs where | Anywhere | The desktop app, at home | On the Indigo Mac |
| Install the plugin, camera programs, Tailscale | Tells you how | Tells you how | Does it |
| See devices by name, read logs | No | Yes | Yes |
| Change rooms and cameras | You use the Settings page | Yes | Yes |
| Build or change a page | Writes it, you copy it in | The same | Does it |
| Fix something in the plugin itself | No | No | Yes |

## The path, step by step

Each step is useful on its own, so you need not do them all at once.

### 1. Install Claude Code on the Indigo Mac

Download the Claude desktop app from [claude.com/claude-code](https://claude.com/claude-code), sign in and open the Code
tab. Point it at any folder and say hello. If it answers, you are ready.

### 2. Ask it to install this plugin

**The short way** is to paste in the two sentences on [Let Claude or Codex set it up](set-up-for-me.md), which cover this step, the
rooms and the cameras together. What follows is the same thing by hand.

> *"Install the Dashboards plugin for Indigo from github.com/Highsteads/Dashboards. Get the latest release, and tell me
> what to click."*

Claude downloads it and opens the folder. You double-click the plugin, which is how Indigo installs one. Then get your
API key, as [Getting started](getting-started.md#an-indigo-api-key) describes, paste it into
**Plugins → Dashboards → Configure** and press **Save**.

Pair each device you will use, once. Choose **Plugins → Dashboards → Generate One-Time Setup Link (+QR)**. Indigo's log
gets a link, and a QR code (a square code) for a phone's camera. Open the link on the device, or scan the code. Then open
`http://192.168.1.10:8176/public/dashboards/`, with your Mac's own address in place of `192.168.1.10`.

### 3. Tell it about your rooms

> *"My rooms are the device folders Kitchen, Hall, Lounge and Bedroom. Set the dashboards up to use those."*

Without an MCP server, Claude talks you through the Settings page. With one, it does it for you.

### 4. Let Claude see Indigo

On its own, Claude Code cannot see Indigo. It does not know you have a light called Kitchen Light, what state it is in,
or what your event log said last night. An MCP server lets it ask.

| | Claude Code alone | With an Indigo MCP server |
|---|---|---|
| "Make the kitchen light a favourite on Home" | You have to find the device's number and tell it | It finds the device by name |
| "Why is the garden camera not showing?" | It can read the plugin's log | It can also read the event log and the camera's state, and run the setup check |
| "Which of my sensors have gone quiet?" | It cannot know | It asks Indigo |
| "Restart the plugin" | It tells you where the menu is | It does it |
| "Turn the landing light off" | It cannot | It can, if you let it |

Any of these three will do:

- [Claude Bridge](https://github.com/Highsteads/ClaudeBridge), which is mine
- [mlamoure's Indigo MCP Server](https://github.com/mlamoure/indigo-mcp-server)
- Simon's MCP Lite, in [Simon's plugins](https://github.com/simons-plugins)

Each one's front page (its README) says what it needs. Put the address of your choice in place of the brackets:

> *"Read the README at [GitHub address] and install that MCP server for me, then connect Claude Code to it."*

This plugin adds its own tools to the server. See [Claude Code and MCP tools](claude-code.md).

### 5. Cameras, if you have them

You need cameras with an address on your home network and a standard video stream. A camera that works only through its
maker's app will not do. [Cameras](cameras.md) has the makes.

> *"Install ffmpeg and go2rtc with Homebrew, then add my front door camera at 192.168.1.50. It is a Dahua."*

Then check two things, or ask Claude to talk you through them:

1. In **Plugins → Dashboards → Configure**, enter the camera's user name and password.
2. After adding the camera, press **Save** in Configure again and restart the plugin.
   [Setting them up](cameras.md#setting-them-up) says why.

### 6. Reach it from anywhere

> *"Install Tailscale on this Mac so I can open the dashboards from my phone when I am out. Then tell me how to set up
> the phone."*

Tailscale is free for personal use. You sign in on the Mac, install its app on your phone with the same account and leave
it switched on. Your phone then behaves as if it were at home, live cameras included where the connection is fast enough.
[Away from home](remote-access.md) explains it, and what the Indigo Reflector can and cannot do.

### 7. Now make it yours

> *"Add a page for the conservatory with its lights, the two window sensors and the temperature."*
>
> *"I do not have solar. Hide everything to do with energy."*
>
> *"Make the whole thing green instead of blue."*
>
> *"I want a page that shows the fish tank temperature and warns me if the filter stops."*

Say it, look at the result, and say what is wrong. You do not need any technical words.

## What Claude will ask you to do

- **Sign in** to your Claude account, Tailscale and anything else. It opens the page and you type the password.
- **Put your Indigo API key into Configure.** Claude can tell you where the box is.
- **Double-click the plugin.**
- **Say yes.** It shows you each command before it changes anything, and you can say no.

## Before you start

- **Keep Time Machine on.** Claude is careful, and it is still software changing your Mac.
- **Claude makes mistakes.** Say what is wrong and it tries again. It can put things back as they were.
- **Usage limits are real on the Pro plan.** A long evening of building can reach them. The app tells you, and your work
  is still there when the limit resets.
- **The dashboards never need Claude to run.** Once a page exists, it is an ordinary web page served by Indigo.
