# uPan

**Turn a GitHub repo into your own shareable cloud drive, on your own domain.**

uPan is a cloud drive that lives entirely inside a GitHub repository. Drop files into `files/`, push (or just upload them in the browser), and every visitor gets a clean browse-and-download page at your own URL. The file list is rebuilt by GitHub Actions on every push. No server, no database, no subscription, no build step.

**Fork this repo, enable Pages, point your domain at it — done.** Everyone who forks gets their own drive, their own URL and their own files.

![uPan screenshot](docs/screenshot.png)

## Features

- **Your own domain** — the whole site is path-relative, so any domain or subdomain works. One setting plus one DNS record, no `CNAME` file to manage
- **Storage you already have** — no new bucket and no new bill. Files up to 100 MB live in the repo, bigger assets ride along from GitHub Releases, everything in one list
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
| Your own domain | Yes, one setting + DNS | Yes | Usually |
| Where the files live | Your repo + GitHub Releases | Your disks | Repo only |
| Fork = your own drive | Yes, 3 steps | Self-deploy | Usually yes |
| Dependencies | None (one Node script) | Database, runtime | Varies |

The niche: **a real download page on a domain you own, that costs nothing to run.** Game mods and resource packs, course materials, ROM sets, software mirrors, the extras you have to hand to a community and want a clean link for instead of a Google Drive folder nobody can find.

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

## Your own domain

`https://<you>.github.io/<repo>/` works out of the box, but the whole point is a URL you can say out loud. The front end only uses relative paths, so it does not care what host or subpath it is served from. A custom domain is two things: one setting, one DNS record.

1. In your repo, **Settings > Pages > Custom domain**, enter `pan.example.com` (or `example.com`), click **Save**.
2. Add the record at your DNS provider.

| You want | Record | Name | Value |
|---|---|---|---|
| `pan.example.com` | `CNAME` | `pan` | `<your-username>.github.io` |
| `example.com` (apex) | `A` and `AAAA` | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, plus the `2606:50c0:8000::153` to `2606:50c0:8003::153` AAAA set if you want IPv6 |
| `www.example.com` | `CNAME` | `www` | `<your-username>.github.io` |

3. Wait for DNS (minutes to a day), then tick **Enforce HTTPS** on the same Pages screen.

Three things that save an hour:

- This repo deploys with a GitHub Actions workflow, so **you do not need a `CNAME` file**. If you add one, GitHub ignores it, and the custom domain in repository settings is what counts.
- Verify the domain in your account settings **before** you point DNS at GitHub. Unverified domains can be claimed by someone else.
- A custom domain on your user site (`<you>.github.io`) is inherited by all your project sites. Give uPan its own subdomain if you host other Pages sites, or set the domain per repository.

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

## Credits

The UI takes its cues from [ysepan](https://ygopro.ysepan.com/#/), the static file-list site plenty of game communities already use. This is the same idea rebuilt to be forkable and to run on a domain you own.

## License

[MIT](LICENSE) — fork it, remix it, share it.

### Integrity, previews and folder manifests

`node tools/generate.mjs` adds a SHA-256 digest for every repository file.
Use `node tools/generate.mjs --check-links` to check external downloads as
part of index generation. Malformed link entries and failed checks cause
the generator to exit with an error. External downloads have no generated
digest.

In a folder, **Preview** opens text, Markdown, supported raster images and
PDFs up to 20 MB. Markdown previews support headings and fenced code and
display other markup as text. On HTTPS or localhost, uPan verifies indexed
bytes before displaying them and reports changed or missing files.
**Export manifest** downloads the entire folder listing, including hashes.
Search and sorting apply to the full folder, with 100 files displayed per
page.
