#!/usr/bin/env node
/**
 * uPan index generator (zero dependencies).
 *
 * Scans the `files/` directory and writes `data/filelist.json`,
 * which the front-end reads. Categories mirror config.json.
 *
 * Run locally:   node tools/generate.mjs
 * Also runs automatically in GitHub Actions before deploy.
 */

import { createHash } from "node:crypto";
import { createReadStream, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const FILES_DIR = join(ROOT, "files");
const CONFIG_PATH = join(ROOT, "config.json");
const OUT_PATH = join(ROOT, "data", "filelist.json");
const LINKS_FILE = "_links.json";

function readConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    console.warn("⚠  Could not read config.json, using defaults.");
    return {};
  }
}

function walk(dir, baseDir) {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === LINKS_FILE) continue; // external-link manifest, not a download
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out = out.concat(walk(full, baseDir));
    } else if (entry.isFile()) {
      if (entry.name.startsWith(".")) continue; // skip hidden files
      const rel = relative(baseDir, full).split(sep).join("/");
      // Web path must include the category folder, e.g. files/software/setup.exe
      const webRel = relative(FILES_DIR, full).split(sep).join("/");
      const st = statSync(full);
      out.push({
        path: "files/" + webRel, // web path relative to site root
        relDir: dirname(rel) === "." ? "" : dirname(rel).split(sep).join("/"),
        name: entry.name,
        size: st.size,
        modified: st.mtime.toISOString(),
      });
    }
  }
  return out;
}

/**
 * Read optional external-link manifest (files/<cat>/_links.json):
 *   [ { "name": "big-pack.zip", "url": "https://github.com/...", "size": 1536000000 } ]
 * Lets users serve files larger than the 100 MB Pages limit by hosting
 * them on GitHub Releases (2 GB each) or any other URL.
 */
function readExternalLinks(catDir) {
  try {
    const raw = JSON.parse(readFileSync(join(catDir, LINKS_FILE), "utf8"));
    if (!Array.isArray(raw)) throw new Error("expected a JSON array");
    return raw
      .filter((l) => {
        if (l && typeof l.name === "string" && l.name && validExternal(l.url)) return true;
        console.warn("Invalid external link in", join(catDir, LINKS_FILE));
        process.exitCode = 1;
        return false;
      })
      .map((l) => ({
        path: l.url, // absolute URL, used directly by the front-end
        relDir: "",
        name: l.name,
        size: l.size || 0,
        modified: l.date || "",
        external: true,
      }));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn(join(catDir, LINKS_FILE), error.message);
      process.exitCode = 1;
    }
    return [];
  }
}

function validExternal(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

const config = readConfig();
const configured = config.categories || [];

// Categories come from config.json; keep their declared order.
// A configured category with no matching folder still appears (empty).
// Any folder in files/ NOT listed in config is appended automatically,
// so dropping a new folder "just works".
const categories = [];
const seen = new Set();

for (const c of configured) {
  if (!c || !c.id) continue;
  seen.add(c.id);
  categories.push({
    id: c.id,
    name: c.name || c.id,
    icon: c.icon || "",
    description: c.description || "",
    files: walk(join(FILES_DIR, c.id), join(FILES_DIR, c.id))
      .concat(readExternalLinks(join(FILES_DIR, c.id))),
  });
}

try {
  for (const entry of readdirSync(FILES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || seen.has(entry.name)) continue;
    categories.push({
      id: entry.name,
      name: entry.name,
      icon: "",
      description: "(auto-discovered — describe it in config.json)",
      files: walk(join(FILES_DIR, entry.name), join(FILES_DIR, entry.name))
        .concat(readExternalLinks(join(FILES_DIR, entry.name))),
    });
  }
} catch {
  console.warn('⚠  No "files/" directory found yet — creating an empty one.');
  mkdirSync(FILES_DIR, { recursive: true });
}

for (const category of categories) {
  for (const file of category.files) {
    if (file.external) {
      if (process.argv.includes("--check-links")) {
        try {
          const response = await fetch(file.path, {
            headers: { Range: "bytes=0-0" },
            signal: AbortSignal.timeout(10000),
          });
          await response.body?.cancel();
          if (!response.ok) throw new Error("HTTP " + response.status);
        } catch (error) {
          console.warn(file.path, error.message);
          process.exitCode = 1;
        }
      }
      continue;
    }
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(join(ROOT, file.path))) hash.update(chunk);
    file.sha256 = hash.digest("hex");
  }
}

if (process.exitCode) process.exit();

const totalFiles = categories.reduce((n, c) => n + c.files.length, 0);
const out = {
  generatedAt: new Date().toISOString(),
  categories,
};

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + "\n", "utf8");

console.log(`✔ Wrote ${OUT_PATH}`);
console.log(`  ${categories.length} categories, ${totalFiles} files`);
for (const c of categories) {
  console.log(`   - ${c.id}: ${c.files.length} file(s)`);
}
