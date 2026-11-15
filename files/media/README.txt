Sample placeholder - replace the files in this folder with your own.

Serving a file bigger than 100 MB? Do not commit it: put it in a GitHub
Release, then add files/media/_links.json:

  [
    { "name": "big-pack.zip",
      "url": "https://github.com/YOU/YOUR_REPO/releases/download/v1.0/big-pack.zip",
      "size": 1536000000,
      "date": "2026-11-01" }
  ]

See the README for details.
