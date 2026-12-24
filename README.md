# Snow Pals

Snow along your Dock or taskbar, with a pet to keep you company. It sits behind your windows.

It never uses the internet, has no account, no updater and no tracking.

## Install

Both downloads are on the newest release.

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
| `art/`, `pack/` | Pictures, and what goes in the "make your own pet" zip |
| `build/`, `scripts/` | The installer's extras and the build scripts |
| `test/` | The tests |

The Geist font is under the SIL Open Font License (`src/web/fonts/OFL.txt`).
