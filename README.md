# uPan

An open-source, self-hostable **file share / cloud drive** powered by **GitHub Pages** — inspired by [ysepan](https://ygopro.ysepan.com/#/), but 100% static, free and forkable.

**Fork this repo, enable Pages, drop your files in — done.** Everyone who forks gets their own personal cloud drive.

![uPan screenshot](docs/screenshot.png)

## Features

- Zero backend — pure static site hosted free on GitHub Pages
- Easy uploads & deletes — copy files into (or out of) a folder and `git push`. The file index is rebuilt automatically by GitHub Actions
- **Big files welcome** — files over the 100 MB Pages limit can live on GitHub Releases (2 GB each) and still show up in the same list via a simple `_links.json` manifest
- Categories with names and descriptions — fully customizable in one config file
- Live search, clickable column sorting, file sizes, dates, one-click download & copy direct link
- Uploads possible **without git** — use GitHub's web upload in your browser
- Themeable — site name, header color, notice banner, footer: all in `config.json`
- Responsive — works on phones
- No build tools, no npm install — one dependency-free Node script generates the index

## Why uPan?

| | uPan | Alist / FileBrowser | Typical static file-list repos |
|---|---|---|---|
| Hosting cost | Free (GitHub Pages) | Needs a VPS/server | Free |
| Add a file | Drop into `files/` + push (or web upload) | Web UI | Edit JSON by hand |
| Index maintenance | Automatic on every push | Automatic | **Manual** |
| Files > 100 MB | Via GitHub Releases manifest | Native | No |
| Fork = your own drive | Yes, 3 steps | Self-deploy | Usually yes |
| Dependencies | None (one Node script) | Database, runtime | Varies |

The niche: **a zero-maintenance, zero-cost personal download page that anyone can fork** — good for game communities, software mirrors, course materials, resource packs.

## Quick start (3 steps)

Requirements: a GitHub account. For local previews, Node.js 18+ (no `npm install` — there are zero dependencies).

### 1. Fork this repository

Click **Fork** at the top right. (Optionally rename it, e.g. `pan`.)

### 2. Enable GitHub Pages

In your fork: **Settings > Pages > Build and deployment > Source: GitHub Actions**.

That's it. Every push now automatically rebuilds the file index and deploys the site to:

```
https://<your-username>.github.io/<repo-name>/
```

### 3. Make it yours

Edit **`config.json`**:

```jsonc
{
  "siteName": "My Drive",          // site title
  "tagline": "Files & goodies",    // small subtitle under the site name
  "accentColor": "#1f4a8f",        // header color (any hex)
  "notice": "Welcome to my drive!",// red notice shown in the sidebar
  "github": {
    "owner": "you",                // your GitHub username
    "repo": "pan",                 // your fork's name
    "url": "https://github.com/you/pan"
  },
  "categories": [
    {
      "id": "games",               // must match the folder name in files/
      "name": "Games",             // display name
      "description": "Stuff to play with"
    }
  ]
}
```

## Adding / removing files

This is the whole workflow:

```
files/
|-- games/        <- one folder per category (folder name = category id)
|   |-- chess.zip
|   `-- cards/
|       `-- deck.ydk     <- subfolders are fine, shown as file subtitle
`-- software/
    `-- setup.exe
```

- **Upload**: put a file into `files/<category>/...`, commit & push.
- **Delete**: remove the file, commit & push.
- **Rename a category**: change the folder name + the `id` in `config.json`.

### Uploading without git

In your fork on github.com, browse into `files/<category>/`, click **Add file > Upload files**, drag your files in, and commit. GitHub Actions rebuilds the index and deploys automatically — no command line ever needed.

### Files larger than 100 MB (GitHub Releases)

GitHub Pages refuses files over 100 MB, but GitHub **Releases** allow attachments up to 2 GB each. To mix big files into a normal category, create a file `files/<category>/_links.json`:

```json
[
  {
    "name": "big-resource-pack.zip",
    "url": "https://github.com/YOU/YOUR_REPO/releases/download/v1.0/big-resource-pack.zip",
    "size": 1536000000,
    "date": "2026-11-01"
  }
]
```

The entry appears in the same list with an "external link" note and downloads straight from the release. `size` (bytes, optional) and `date` (optional) are used for display and sorting.

This repo ships one working example so you can see the feature rather than trust it. `files/media/_links.json` points at [`v1.0.0`](https://github.com/NoahIsARider/upan/releases/tag/v1.0.0), whose asset is **not** in the repo — open the **Media** folder on the demo site and it downloads from the release page.

The GitHub Action regenerates `data/filelist.json` on every push — **you never edit the index by hand**.

Prefer to preview locally? (Node.js required, no dependencies)

```bash
node tools/generate.mjs   # rebuilds data/filelist.json
```

Then serve the folder with any static server, e.g. `python -m http.server`.

> Tip: a category listed in `config.json` appears even when empty; a folder in `files/` that is *not* in `config.json` is auto-discovered with default settings.

## Limits of GitHub Pages

| Limit | Value |
|---|---|
| Max file size | **100 MB** (hard limit by GitHub) |
| Recommended repo size | keep under ~1 GB (soft quota) |
| Bandwidth | 100 GB/month soft limit per repo |

Git LFS files are **not** downloadable via Pages, so avoid committing large binaries through LFS. For very large distributions, upload to a release and link to it from your notice.

## How it works

```
index.html + assets/     the single-page front-end (vanilla JS)
config.json              site config — edit this to customize
files/                   your actual files, organized by category
tools/generate.mjs       scans files/ -> writes data/filelist.json
.github/workflows/       rebuilds the index & deploys on every push
```

No frameworks, no build step, ~850 lines total (72 HTML, 341 JS, 304 CSS, 140 generator). Easy to read, easy to hack on — PRs welcome!

## License

[MIT](LICENSE) — fork it, remix it, share it.
