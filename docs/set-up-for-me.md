---
title: Let Claude or Codex set it up
nav_order: 3
---

# Let Claude or Codex set it up

If you have Claude Code or Codex on your Indigo Mac, it can do most of the setting up for you. It looks at your Indigo
devices, finds the cameras on your home network, shows you a plan, and does it once you say yes. Then it checks that the pages work.

## Start it

Open Claude Code or Codex **on the Mac that runs Indigo**, and paste this in:

> Download https://github.com/Highsteads/Dashboards/archive/refs/heads/main.tar.gz into a new folder called Dashboards-setup in my home folder and unpack it.
> Read skills/dashboards-setup/SKILL.md in it, and follow it to set up my dashboards.

It is meant for a Mac that has nothing on it but Indigo 2025.2 or later. When it asks you to double-click the plugin, use the one in the folder it opens.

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

- **Cameras that only work through their maker's own app** cannot be added. Dahua and Hikvision are the two makes I have proved.
- **A house with no room folders** has to have them first. Make a device folder for each room in Indigo and put its devices in it.
- **An Intel Mac** may not be able to have cameras, because Homebrew no longer supports it.
- **A device that is not in Indigo yet** does not appear. Add it to Indigo first.
- **Your device names and the addresses of your cameras** go to Anthropic or OpenAI as part of the conversation, as anything the assistant reads does. Your key and passwords do not.

## What it costs

The plugin and the camera programs are free. Claude Code needs a paid Claude plan. OpenAI lists Codex with all its ChatGPT plans, with only small
jobs on the free one, so look at [OpenAI's page](https://developers.openai.com/codex/pricing) for what yours allows.

## How far it has been tried

I have run it from start to finish with Claude Code and with Codex, on a spare Mac with Indigo 2026.1, a small made-up house and a pretend camera. I have not yet
tried it on Indigo 2025.2, on an Intel Mac, on a Mac without Homebrew, or with a real camera's password.
In those runs I copied the plugin in rather than double-clicking it, and I did not press Save in Configure to approve a camera. If you try one of those, please tell me how it went.

## Without either of them

The Claude or ChatGPT chat window cannot run anything on your Mac, but it can guide you. Follow [Getting started](getting-started.md), and ask it about anything that is not clear. If it needs to know
what is on your Mac, paste this into Terminal, with the folder you unpacked in place of the first part, and give it the file that it makes:

```bash
/bin/sh "$HOME/Dashboards-setup/Dashboards-main/skills/dashboards-setup/scripts/run" check.py --report
```

The file holds your device names and camera addresses. It holds no password and no key.
