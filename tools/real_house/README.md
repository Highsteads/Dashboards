# Pictures

Every picture in `docs/screenshots` but one is of my own house, taken from the live server by this tool. The one is
`trips.png`, from `tools/guide_house`: a real map says where the house is and when nobody was in it. The names, the
readings and what the cameras see are real.

## Taking the pictures

```bash
node tools/real_house/shoot.mjs --host 192.168.1.10 --out docs/screenshots                 # all of them
node tools/real_house/shoot.mjs --host 192.168.1.10 --out docs/screenshots money index     # only these
```

It needs node 22 or newer, Google Chrome (or `CHROME=/path/to/it`) and `python3`, and no packages. With
`WORDS=/some/folder` it also writes down the words of each page, to be searched. It says of each picture its size
and anything that was refused or went wrong. **Look at every picture at full size before it is published**: a camera
sees whoever is there.

## What it does not do, and what it hides

- Everything the pages ask goes through `proxy.py`, which lets questions through and refuses every command.
- Network addresses and MACs are swapped before the page sees them. A field that holds a key, a token or a PIN is
  masked.
- Automation and Health end above the schedules that run while the house is empty.
- It does not hide money. In the published pictures every amount is blurred, and so is what a thing cost in pence.
  The prices of a unit stay. Do the same by hand to any new picture that shows an amount, and look at it again after.
- It hides nothing else.

The device numbers in `shots.mjs` are this house's: the chart, the one meter and the access point.

