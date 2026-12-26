---
title: Let Claude or Codex set it up
nav_order: 3
---

# Let Claude or Codex set it up

If you have Claude Code or Codex on your Indigo Mac, it can do most of the setting up for you. It looks at your Indigo
devices, finds the cameras on your home network, shows you a plan, and does it once you say yes. Then it checks that the pages work.

## Start it

Open Claude Code or Codex **on the Mac that runs Indigo**, and paste this in:

> Download https://highsteads.github.io/Dashboards/dashboards-setup.zip into a new folder called Dashboards-setup in my home folder and unpack it.
> Read dashboards-setup/SKILL.md in it, and follow it to set up my dashboards.

It is meant for a Mac that has nothing on it but Indigo 2025.2 or later.

## What it does, and what you do

| It does | You do |
|---|---|
| Checks the Mac and Indigo, and looks through your devices | Say which folders are rooms, and put its list right |
| Finds cameras on your home network. It never tries a password | Say which camera is which |
| Downloads the plugin | Double-click it, and let Indigo install it |
| Installs the camera programs | Install Homebrew first, which asks for your Mac's password |
| Sets up the rooms, the cameras and the buttons on Home | Type your key and camera password into Terminal, where the assistant does not see them |
| Checks the main pages and every camera, and says what does not work | Pair each phone and tablet, and sign in to Tailscale if you want the pages away from home |

It switches nothing in your house, and moves, renames and deletes nothing in Indigo. It can put the dashboards' settings back as they were, unless you have changed them since.

**Do not give it your key or a password in the chat**, even to save time. It is told to refuse them, and the script that takes them will not run for an assistant.

## What it cannot do

- **Cameras that only work through their maker's own app** cannot be added, and nor can most that run on batteries. [What a camera needs](#what-a-camera-needs) is below.
- **A house with no room folders** has to have them first. Make a device folder for each room in Indigo and put its devices in it.
- **An Intel Mac** may not be able to have cameras, because Homebrew no longer supports it.
- **A device that is not in Indigo yet** does not appear. Add it to Indigo first.
- **Your device names and the addresses of your cameras** go to Anthropic or OpenAI as part of the conversation, as anything the assistant reads does. Your key and passwords do not.

## What a camera needs

If your camera has its own address on your home network (four numbers, such as `192.168.1.50`), it should work, whoever made it, as long as it
has these as well:

- **Its video stream switched on.** Makers call it **RTSP**, often beside a setting called ONVIF, and it is in the camera's own settings or its app. Many
  cameras have it switched off to begin with.
- **A user name and password for the camera itself.** With some makes, such as Tapo, that is not the login for the app, and you make one in the app.
- **An address that does not change.** Your router can keep one for it, usually called a fixed or reserved address. If it changes, the picture stops.
- **Video in the H.264 form** for live pictures. If it is set to H.265, change it in the camera's settings, because many browsers cannot play that live.
- **To be on the same network as the Indigo Mac**, or one that the Mac can reach.

The plugin already knows the stream address for Dahua, Hikvision, Amcrest, Lorex, Annke, Reolink, Tapo, Axis, Foscam and Uniview. For any other
make you need the address of its stream, which starts `rtsp://` and is usually on the maker's support pages. **Dahua and Hikvision are the only two
I have proved**, as they are what I have, so if yours is another make please tell me how it went.

## What it costs

The plugin and the camera programs are free. Claude Code needs a paid Claude plan. OpenAI lists Codex with all its ChatGPT plans, with only small
jobs on the free one, so look at [OpenAI's page](https://developers.openai.com/codex/pricing) for what yours allows.

## How far it has been tried

I have run it from start to finish with Claude Code and with Codex, on a spare Mac with Indigo 2026.1, a small made-up house and a pretend camera. I have not yet
tried it on Indigo 2025.2, on an Intel Mac, on a Mac without Homebrew, or with a real camera's password.
In those runs I copied the plugin in rather than double-clicking it, and I did not press Save in Configure to approve a camera. If you try one of those, please tell me how it went.

## Without either of them

The Claude or ChatGPT chat window cannot run anything on your Mac, but it can guide you. Follow [Getting started](getting-started.md), and ask it about anything that is not clear. If it needs to know
what is on your Mac, download and unpack [the same zip](https://highsteads.github.io/Dashboards/dashboards-setup.zip) into a folder called Dashboards-setup in your home
folder, paste this into Terminal, and give the assistant the file that it makes:

```bash
/bin/sh "$HOME/Dashboards-setup/dashboards-setup/scripts/run" check.py --report
```

The file holds your device names and camera addresses. It holds no password and no key.
