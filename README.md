# Retro Collect

A desktop app for managing a personal retro game ROM collection: scan and catalog your ROMs, enrich them with metadata and cover art, organize them into collections, and (soon) sync them to your emulation devices.

Built with [Tauri](https://tauri.app/) (Rust + WebView), React, TypeScript, and SQLite.

## Features

- **Library** — browse your collection grouped by system (Home Console / Portable / Arcade / Personal Computer), each with a description and card art
- **Import** — scan a folder for ROMs; files are matched to a system by folder name (with common aliases, e.g. `ps1`, `psx`, `playstation` all resolve to the same system) and hashed to skip duplicates. Scanned folders are remembered and can be re-synced anytime, including automatically on app start
- **Metadata scraping** — bulk-fetch genre, publisher, year, description, and box art for whole systems at once. Tries [ScreenScraper](https://www.screenscraper.fr/) first (matched by file hash, most accurate), falling back to [TheGamesDB](https://thegamesdb.net/) by title
- **Console card art** — real per-system artwork via ScreenScraper's media API, or installed on demand from community art packs (currently [Art Book Next](https://github.com/anthonycaccese/art-book-next-es-de)), fetched directly from the pack author's repo the same way EmulationStation-DE and Batocera's theme downloaders work — never bundled with this app
- **Collections** — group ROMs across systems into custom sets, reorderable, independent of your library organization
- **Systems catalog** — aligned to [Batocera's official systems list](https://wiki.batocera.org/systems), with an in-app action to sync further against ScreenScraper's own list

### Not yet built

- Export/sync to a USB drive or SD card for emulation devices

## Tech Stack

- [Tauri v2](https://tauri.app/) — native shell, small footprint
- React + TypeScript + Vite
- SQLite via `tauri-plugin-sql`
- Rust for filesystem scanning/hashing; everything else in TypeScript

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) and npm
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- On Windows: [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (Desktop development with C++ workload) and [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) (preinstalled on most Windows 10/11 systems)

### Setup

```bash
npm install
npm run tauri dev
```

### Optional: metadata sources

Both are optional — the app works without them, just without scraped metadata/art. Configure in **Settings**:

- **ScreenScraper**: requires a free user account (username/password) plus a developer ID/password pair, which ScreenScraper issues separately to registered applications via their forum.
- **TheGamesDB**: requires a free API key from your account page.

## Usage

_A full walkthrough is coming soon._

## License

[MIT](LICENSE)

## Acknowledgements

- Systems catalog based on [Batocera's official systems list](https://wiki.batocera.org/systems)
- Metadata from [ScreenScraper](https://www.screenscraper.fr/) and [TheGamesDB](https://thegamesdb.net/)
- Brand icons from [Simple Icons](https://simpleicons.org/) (CC0)
- Console card art available via [Art Book Next](https://github.com/anthonycaccese/art-book-next-es-de)
