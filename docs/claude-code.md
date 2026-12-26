---
title: Claude Code and MCP tools
nav_order: 11
---

# Claude Code and MCP tools

I built and look after these dashboards by talking to Claude Code, Anthropic's version of Claude that can do things on
your computer. **You do not need it to run them.** The pages need Indigo, an Indigo API key and a browser. Claude Code is
how you can change them, or get help when something is wrong. If all this is new to you, start with
[Start with nothing but Claude](no-coding-needed.md).

Claude Code needs a paid Claude plan (Pro is the cheapest) or an Anthropic Console account with pre-paid credit. It is
not on the free plan, and it shares your plan's usage limits.

## What each part adds

An **MCP server** is an add-on that lets Claude ask Indigo about your devices.

| You have | What Claude can do for the dashboards |
|---|---|
| **Claude Code alone** | Install the plugin, ffmpeg, go2rtc and Tailscale, read and change the pages, read the plugin's log and build pages you describe. It cannot see Indigo, so you have to look up a device's number and tell it |
| **+ an Indigo MCP server** | See your devices, variables, action groups and folders by name, read their states and the event log, run actions and restart plugins. "The kitchen light" is enough |
| **+ this plugin's own tools** | Run the setup check, list and change your rooms and cameras, list your alert rules and read the plugin's log. Nothing to set up |
| **+ Tailscale** | Use the dashboards on your phone when you are out. See [Away from home](remote-access.md) |

## Building on it

Some things you could ask:

- *"Add a page that shows all my thermostats, with how warm each room is and what each one is set to"*
- *"The garden camera is not showing. Check the camera settings and see what is wrong"*
- *"Put the garage door on the garage's page: relay device 12345 opens it when it is on for 2 seconds, and contact
  sensor 67890 says whether it is open or shut"*
- *"Create a room page for the conservatory with its lights, the patio contact sensor and the camera on 192.168.1.55"*
- *"Install ffmpeg and go2rtc on my Mac so the cameras work"*
- *"The weather on Home is not updating. Look at the event log and tell me what is going on"*

Claude Code can read the plugin's code, change pages, restart the plugin and check the result in one conversation.

**Which MCP server?** Any of these lets Claude see your server:

- [Claude Bridge](https://github.com/Highsteads/ClaudeBridge), which is mine
- [mlamoure's Indigo MCP Server](https://github.com/mlamoure/indigo-mcp-server)
- Simon's [MCP Lite](https://github.com/simons-plugins)

Each one's own front page says which Indigo and Mac it needs.
[Simon's Indigo skills](https://github.com/simons-plugins/indigo-claude-skill) give Claude Indigo's programming
reference, which saves time and usage.

## The plugin's own tools

The plugin brings its own list of tools for MCP servers. mlamoure's Indigo MCP Server from v2026.8.1, and Claude Bridge
from v2.26.0, find it by themselves.

| Tool | What it does |
|---|---|
| `dashboards_get_status` | The version, the dashboards' address, room folders, cameras, history, companion scripts and which features are on |
| `dashboards_run_setup_check` | The Test Dashboards Setup checks, each with its result |
| `dashboards_list_room_folders` | The folders that become rooms, every folder Indigo has, and any chosen name that does not exist |
| `dashboards_set_room_folders` | Replaces the room folders. Unknown names are refused and the real ones listed. It applies at once |
| `dashboards_list_cameras` | The saved cameras, which are on Home, whether logins are set and streams running, and whether a restart is needed |
| `dashboards_set_camera` | Adds or changes a camera. It says whether a restart is needed, and whether you must press Save in Configure to approve its address for the camera login |
| `dashboards_remove_camera` | Removes a camera, and takes it off Home |
| `dashboards_read_log` | The last lines of the plugin's own log, or those holding a phrase |
| `dashboards_list_alerts` | Your alert rules, which ways of sending are ready, and recent alerts. It changes nothing |

So "set my dashboard rooms to Kitchen, Hall and Lounge" is all you need to say.

Tools that change something are refused if your MCP server's "allow plugin-provided tools to make changes" setting is
off. Each change is checked in the same way as on the Settings page. No tool hands back a password or key. Without an MCP
server the list of tools does nothing.

If you write your own MCP server, the list is in `Contents/Resources/mcp-manifest.json` inside the plugin, and the code
is in `Server Plugin/mcp_tools.py`.
