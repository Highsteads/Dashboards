---
title: Away from home
nav_order: 10
---

# Away from home

At home there is nothing to do. Away from home there are two ways in, and you can have both:

- **Tailscale**, which I recommend. It does everything, live cameras included.
- **The Indigo Reflector**, which is fine for a quick look or to switch something. Please keep it away from the cameras.

Do not open a port on your router for the dashboards. Neither of these needs one.

## Tailscale

[Tailscale](https://tailscale.com) is a free app that joins your own devices together privately, wherever they are.
With it on, your phone behaves as if it were at home. The free plan is for personal use and allows any number of your
own devices. I have checked on the house from Perth in Australia, and watched the cameras from an aeroplane over the Indian Ocean.

**On the Indigo Mac**

1. Install Tailscale from [its website](https://tailscale.com/download) and sign in. It needs macOS 13 or later.
2. Tell it to start when you log in. If the Mac restarts and Tailscale does not, you cannot get in from outside.

**On each phone, tablet or laptop**

1. Install the Tailscale app and sign in with the same account.
2. Leave it switched on. It uses little battery, and turning it on each time is slow.

**Then open the dashboards**

1. Find the Mac's name in the Tailscale app.
2. Open `http://that-name:8176/public/dashboards/` in the browser, and make a bookmark of it.
3. If the browser has not been paired, use a [one-time setup link](getting-started.md#pairing-a-browser).

A bookmark like that works at home and away. If the name does not work, turn on **MagicDNS** in your Tailscale account,
or use the Mac's Tailscale address, which starts with `100.`

**If the pages work and the cameras stay as still pictures**, do the next step too. Live video is offered at the Mac's home address, and I have
only tried it with that step done.

### Using your usual home address everywhere

You can also keep the address you use at home, such as `http://192.168.1.10:8176/public/dashboards/`. For that,
one device at home has to tell Tailscale about your home network, which Tailscale calls a **subnet router**. The
Indigo Mac can do it. [Tailscale's own guide](https://tailscale.com/kb/1019/subnets) has the steps. This is how my house runs.

If you would sooner not do it by hand, Claude Code can do the Mac's part, see
[Start with nothing but Claude](no-coding-needed.md).

## The Indigo Reflector

The Reflector is Indigo's own way in from outside. It gives you an address like `https://myhouse.indigodomo.net`, with
nothing to install on the phone, and it comes with an active Indigo Up-to-Date subscription.

**To set it up**

1. In Indigo choose **Indigo → Start Local Server**.
2. Tick **Allow remote access**, with a user name and a good password.
3. Tick **Enable secure internet access via Indigo Reflector**, and press **Activate Reflector**. Sign in and choose a name.
4. Press **Start Server**, or **Restart Server**.
5. On the phone, open `https://myhouse.indigodomo.net/public/dashboards/`. A browser that is not paired needs a
   [one-time setup link](getting-started.md#pairing-a-browser). Indigo's log gives one for the Reflector too.

**It is good for a quick look, or for switching something. It is not meant for large amounts of data, and cameras are
large amounts of data.** Everything you open goes through Indigo's own servers, and they pay for it. Indigo's
guidance is about 200 MB a day on average, and above that they may slow your Reflector or limit it for a time.

I learned this myself. A phone at home had been paired with the Reflector address, and another was away, both with
camera pictures open. Indigo wrote to me twice in a week, and turned my Reflector off.

**To keep well inside it**

- Close the page when you have finished with it. A page left open goes on asking for readings.
- Do not leave Cameras open, or Home on a tablet.
- At home, use your home address and not the Reflector one, or every reading goes out to Indigo and back.
- A page can be about 1 MB the first time a device opens it. After that the browser keeps most of it.

**What works over it, and what does not**

| Works | Does not work |
|---|---|
| Home, the rooms, heating, energy, money, history and the settings | Live video |
| Switching things, on a paired device | Recordings |
| Pairing with a one-time setup link | Guest devices, and pairing by itself |
| Camera stills, slowed down | The maps on Trips, because they show where somebody has been |

**What the plugin does to help**

- It never sends live video that way.
- It asks for far fewer camera pictures: every 15 seconds on Home and a room's page, and on Cameras every 3 seconds for the
  large one and every 10 for the others.
- It stops the pictures after ten minutes with nobody touching the page. Tap to start them again.
- It writes a line in Indigo's log when a device comes in that way, at most once an hour for each, with the address to use at home.

### Turning it off for the dashboards

If you have Tailscale, you can tick **Refuse the reflector** in **Plugins → Dashboards → Configure**. The dashboards
then send no readings that way and show your home address instead. It is off unless you tick it.

Be clear about what that leaves. Indigo's web server still gives the page files to anybody who has your Reflector
address. Those files have the name of your house, your favourites, and the names and network addresses of your cameras.
They also say what your rooms are called and what is in them, and what the weather is. They have no password and nothing about whether a door is open or a light is on.
The one time they hold your key is while a one-time setup link is waiting to be used, which is ten minutes at most. So do not send or post such a link. Anybody who holds your API key can still use Indigo itself that way. To close
all of it, switch the Reflector off in Indigo, which is what I have done.

Think before you do that. Alexa through Indigo stops without a Reflector, and Indigo says that the keys from your Indigo account need an activated one. You
would use a [key of your own](getting-started.md#an-indigo-api-key) instead.

### Who can see the camera pictures

The still pictures are kept in a folder with a long secret name, which only a paired browser is told. Anybody who had that
name could see them. If you think it has got out, choose **Plugins → Dashboards → Rotate Guest Link and Camera-Stills
Folder**, and then reload any page that is open. It also un-pairs every guest device.

## Guest devices

A guest device can look and not touch. It suits a tablet on the wall, or a visitor's phone. It works at home and over
Tailscale, and not over the Reflector.

**A guest needs an invitation**, which is a web address with a code at the end. Open the whole address on the guest's device. There are two:

- **For one device, once:** **Plugins → Dashboards → Show Guest Access Info** writes an address in Indigo's log. It lets in one
  device and stops working after ten minutes. This is the one for a visitor.
  If Indigo cannot tell the Mac's own network address it says so, and you put that address in place of `127.0.0.1`.
- **For your own tablets:** **Settings**, under **Guests**, has an address with a copy button. It goes on working until you rotate it,
  for anybody on your network who has it, so keep it to yourself.

**It cannot switch anything**, because it is never given the key that switches things. **It does see a lot**: the name and
state of every device, their history, who is home, which doors and windows are open, when the house is empty, and the live cameras. It
does not see recordings, passwords, PINs or keys. It sees Indigo's variables only if you name them in `guestVariables`, in
Settings, under All the settings as text.

**Rotate Guest Link and Camera-Stills Folder**, in the plugin's menu, cuts off every guest device at once, and every guest address given out
before then stops working. To let a device back in, give it a new one. A camera already playing live on a guest's device can go on until its page is closed or reloaded.

Every guest holds the same pass, so somebody who knows how could hand it to another device on your network. Rotate the link when a
visitor should no longer be able to look.

Guest devices make sense only while **Auto-seed the API key to LAN browsers** is off in Configure, as it is on a new
install. With it on, any device on your network can be given the full key.

## Notifications and install need HTTPS

Browsers allow two things only on an address that starts `https://`:

- notifications that the browser itself puts up
- the **Install app** button in Chrome and Edge

The dashboards usually have an `http://` address, so neither is offered. Most people can do without them:

- Alerts by Pushover and by email work whatever the address.
- On an iPhone or iPad, **Share → Add to Home Screen** in Safari works, and so does **File → Add to Dock** on a Mac.

If you want browser notifications, the Mac needs a certificate for its own name. Tailscale can give you one, and Indigo's
web server can be set to use it. Both are done outside this plugin, and their own guides say how. The Reflector's
address does start `https://`, but a page left open there all day is what it is not meant for. On an iPhone or iPad, a notification also needs
the dashboards opened from the Home Screen.

## Ports

You need this only if you run a firewall inside your home.

| Port | What uses it | Who can reach it |
|---|---|---|
| 8176 | Indigo's web server, which hands out the pages | Your network, Tailscale and the Reflector |
| 8177 | The plugin: starting live video, pairing, guests, recordings and trip maps | The Mac, its own network, Tailscale and any network you add |
| 8555 | Live video itself | Your network and Tailscale |
| 1984 and 8554 | The camera program go2rtc | The Mac only |

Port 8177 starts live video only for a device with your key or a guest's pass. Port 8555 asks for nothing, and carries only video that 8177 has started. Both rely on your network being private, so never open them to the internet.
