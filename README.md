<p align="center">
  <img src="art/icons/256.png" width="128" alt="The Snow Pals snowman">
</p>

<h1 align="center">Snow Pals</h1>

<p align="center">Snow along your Dock or taskbar, with a pet to keep you company.<br>Free for Mac and Windows.</p>

<p align="center">
  <a href="https://github.com/4twenty42/SnowPals/releases/latest/download/Snow.Pals.dmg"><b>Download for Mac</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/4twenty42/SnowPals/releases/latest/download/Snow.Pals.Setup.exe"><b>Download for Windows</b></a>
</p>

<p align="center">
  <img src="docs/preview.webp" width="800" alt="Snow settles on the Dock, a pet throws a snowball at a snowman, and many pets stand in the snow">
</p>

## What it does

- **Snow you can play with.** Push it and it rolls into a ball. Stack three for a snowman. Throw one at your pet, and it may throw one back.
- **23 pets**, all in Christmas hats, or make your own with an AI.
- **It keeps out of the way.** It sits behind your windows, and stands still while they cover the desktop.
- **It is private.** It never uses the internet, and has no account, no updater and no tracking.

<p align="center"><img src="art/pack/all-pets.png" width="640" alt="All the pets in their Christmas hats"></p>

## Watch the one minute video

https://github.com/user-attachments/assets/63e5943d-ec71-4458-ba08-22ca23641749

## Install

Both downloads are on the [newest release](https://github.com/4twenty42/SnowPals/releases/latest).

**Windows:** double-click `Snow Pals Setup.exe`. It installs for you only, asks no administrator questions, and opens.
If you see "Windows protected your PC", press **More info**, then **Run anyway**.

**Mac:** open `Snow Pals.dmg` and drag Snow Pals into Applications. The first time:

1. Open Snow Pals. When the warning appears, press **Done**.
2. Open **System Settings > Privacy & Security**, scroll down and press **Open Anyway** (it is there for about an hour).
3. Type your Mac password.

The warnings are there because the app is not signed with a paid developer certificate.

## Using it

Right-click your pet, or the snowman by the clock (Windows, perhaps behind the little arrow) or in the menu bar (Mac):

- **Change pet:** Ember, the snowman and 21 more, all in Christmas hats.
- **Make your own pet...:** saves a zip to give to an AI along with a description of the pet you want.
- **Add a pet you made:** load what the AI sent back. Only numbers, colours and words are read, never code.
- **Snow and hats:** on by themselves from 1 December to 5 January.
- **Start with the computer**, and **Quit**.

To remove it: on Windows use **Installed apps**; on a Mac drag it from Applications to the Bin.

## Building it

Needs Node 22 or 24.

```
npm ci
npm run lint
npm test
npm run dist     # the installer for the computer you are on, in dist/out
```

Both installers are built and tried by GitHub Actions (`.github/workflows/build.yml`): run **build** by hand from the Actions
tab, or push a tag such as `v1.0.0`. Ordinary pushes and pull requests only run the tests, which costs far less.

| Folder | What is in it |
| --- | --- |
| `src/app/` | The app: its menu, its windows, the saved choices |
| `src/web/` | What is drawn: the pets, the hats and the snow |
| `art/` | The logo in every size (`art/icons`), the tray and menu pictures, the zip's examples |
| `pack/` | The words and template in the "make your own pet" zip |
| `build/`, `scripts/` | The installer's extras and the build scripts |
| `test/` | The tests |

## Changing the artwork

Every pet, and the logo, is drawn from plain data, so there are no separate design files. The shapes and colours are in
`src/web/craft-pets.js`, `src/web/pet-art.js`, and `src/web/pets.js` (the snowman, who is also the logo). After a change:

```
npm install --no-save playwright && npx playwright install chromium
npm run pets     # the clay, fur, knitted and glass pets; `npm run pets -- tuft` for one
npm run art      # the snowman, the logo, the tray and menu pictures, and the zip's examples
```

## Licence and credits

Snow Pals is free to use, share and change, but **not commercially**: the [PolyForm Noncommercial License 1.0.0](LICENSE)
has the exact words. Pass the licence on with any copy.

The typeface, Electron and other people's work are in [CREDITS.md](CREDITS.md).
