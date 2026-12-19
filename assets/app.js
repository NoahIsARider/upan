/* uPan front-end: renders config.json + data/filelist.json (classic UI) */
(function () {
  "use strict";

  var state = {
    config: {},
    data: { categories: [] },
    route: { view: "home", catId: null },
    query: "",
    sort: { key: "date", dir: "desc" }
  };

  // ---------- helpers ----------
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function formatSize(bytes) {
    if (bytes == null) return "";
    var units = ["B", "KB", "MB", "GB", "TB"];
    var i = 0, n = Number(bytes);
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return (i === 0 ? n : n.toFixed(1)) + " " + units[i];
  }

  function formatDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toISOString().slice(0, 10);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 1800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Link copied!"); },
        function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast("Link copied!"); }
    catch (e) { toast("Copy failed"); }
    document.body.removeChild(ta);
  }

  // ---------- data ----------
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status + " " + url);
      return r.json();
    });
  }

  function getConfig() {
    return fetchJson("config.json").catch(function () { return {}; });
  }

  function getData() {
    return fetchJson("data/filelist.json").catch(function () {
      return { generatedAt: null, categories: [] };
    });
  }

  // ---------- routing ----------
  function parseRoute() {
    var h = location.hash.replace(/^#\/?/, "");
    if (h.indexOf("c/") === 0) {
      return { view: "category", catId: decodeURIComponent(h.slice(2)) };
    }
    return { view: "home", catId: null };
  }

  function findCategory(id) {
    var cats = state.data.categories || [];
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === id) return cats[i];
    }
    return null;
  }

  function getFileUrl(catId, f) {
    if (f.external) {
      try {
        var external = new URL(f.path);
        if (["http:", "https:"].includes(external.protocol) && !external.username && !external.password) {
          return external.href;
        }
      } catch (_) {}
      return null;
    }
    var parts = String(f.path || "").split("/");
    if (parts[0] !== "files" || parts.some(function (part) {
      return !part || part === "." || part === "..";
    })) return null;
    var base = location.pathname.replace(/\/[^/]*$/, "/");
    return location.origin + base + parts.map(encodeURIComponent).join("/");
  }

  var previewController;
  var previewObjectUrl;
  var previewLimit = 20 * 1024 * 1024;
  var pageSize = 100;
  var page = 0;

  function closePreview() {
    if (previewController) previewController.abort();
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }

  function exportManifest(cat) {
    var objectUrl = URL.createObjectURL(new Blob([JSON.stringify(cat, null, 2)], {
      type: "application/json"
    }));
    var link = document.createElement("a");
    link.href = objectUrl;
    link.download = cat.id + "-manifest.json";
    link.click();
    setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
  }

  function renderMarkdown(text, body) {
    var code;
    text.split(/\r?\n/).forEach(function (line) {
      if (/^`{3}/.test(line)) {
        if (code) code = null;
        else {
          code = document.createElement("pre");
          body.append(code);
        }
        return;
      }
      if (code) {
        code.append(line + "\n");
        return;
      }
      if (!line.trim()) return;
      var heading = /^(#{1,6})\s+(.+)$/.exec(line);
      var element = document.createElement(heading ? "h" + heading[1].length : "p");
      element.textContent = heading ? heading[2] : line;
      body.append(element);
    });
  }

  async function openPreview(file, url) {
    closePreview();
    var controller = new AbortController();
    previewController = controller;
    var dialog = $("#filePreview"), status = $("#previewStatus"), body = $("#previewBody");
    $("#previewTitle").textContent = file.name;
    status.textContent = "Loading…";
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    try {
      if (file.size > previewLimit) throw new Error("Preview limit is 20 MB.");
      var response = await fetch(url, { signal: controller.signal, redirect: "error" });
      if (!response.ok) throw new Error("File unavailable (HTTP " + response.status + ").");
      var reader = response.body.getReader(), chunks = [], bytesRead = 0;
      while (true) {
        var item = await reader.read();
        if (item.done) break;
        bytesRead += item.value.byteLength;
        if (bytesRead > previewLimit) {
          await reader.cancel();
          throw new Error("Preview limit is 20 MB.");
        }
        chunks.push(item.value);
      }
      var buffer = await new Blob(chunks).arrayBuffer();
      if (controller.signal.aborted) return;
      var verified = false;
      if (file.sha256 && window.crypto.subtle) {
        var digest = await window.crypto.subtle.digest("SHA-256", buffer);
        if (controller.signal.aborted) return;
        var hash = Array.from(new Uint8Array(digest), function (byte) {
          return byte.toString(16).padStart(2, "0");
        }).join("");
        if (hash !== file.sha256) throw new Error("SHA-256 mismatch. Preview withheld.");
        verified = true;
      }
      status.textContent = verified ? "SHA-256 verified: " + file.sha256
        : file.sha256 ? "Expected SHA-256: " + file.sha256 : "No indexed SHA-256.";
      var ext = file.name.toLowerCase().split(".").pop();
      var images = { png: "png", jpg: "jpeg", jpeg: "jpeg", gif: "gif", webp: "webp", avif: "avif" };
      if (images[ext] || ext === "pdf") {
        var media = document.createElement(ext === "pdf" ? "object" : "img");
        var type = ext === "pdf" ? "application/pdf" : "image/" + images[ext];
        if (ext === "pdf" && new TextDecoder().decode(buffer.slice(0, 5)) !== "%PDF-") {
          throw new Error("File does not have a PDF signature.");
        }
        previewObjectUrl = URL.createObjectURL(new Blob([buffer], { type: type }));
        if (ext === "pdf") {
          media.type = type;
          media.data = previewObjectUrl;
          media.textContent = "This browser cannot preview PDFs.";
        } else {
          media.src = previewObjectUrl;
          media.alt = file.name;
        }
        body.append(media);
      } else if (ext === "md" || ext === "markdown") {
        renderMarkdown(new TextDecoder().decode(buffer), body);
      } else {
        var text = document.createElement("pre");
        text.textContent = new TextDecoder().decode(buffer);
        body.append(text);
      }
    } catch (error) {
      if (!controller.signal.aborted) status.textContent = error.message;
    }
  }

  function sortFiles(files) {
    var key = state.sort.key, dir = state.sort.dir === "asc" ? 1 : -1;
    return files.slice().sort(function (a, b) {
      var r = 0;
      if (key === "name") r = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      else if (key === "size") r = (a.size || 0) - (b.size || 0);
      else r = (a.modified || "").localeCompare(b.modified || "");
      return r * dir;
    });
  }

  function sortMark(key) {
    if (state.sort.key !== key) return "";
    return state.sort.dir === "asc" ? " ↑" : " ↓";
  }

  function sumBytes(files) {
    var b = 0;
    (files || []).forEach(function (f) { b += f.size || 0; });
    return b;
  }

  // ---------- render ----------
  function applyConfig() {
    var c = state.config;
    var name = c.siteName || "uPan";
    var accent = c.accentColor || "#1f4a8f";
    document.documentElement.style.setProperty("--accent", accent);
    document.title = name;
    $("#brandName").textContent = name;
    $("#mobileBrand").textContent = name;
    $("#brandSub").textContent = c.tagline || "";
    $("#pageFooter").innerHTML =
      (c.footerText ? esc(c.footerText) + " · " : "") +
      'Powered by <a href="https://github.com/' +
      esc((c.github && (c.github.owner + "/" + c.github.repo)) || "") +
      '" target="_blank" rel="noopener">uPan</a> · hosted on GitHub Pages';
    $("#githubLink").href = (c.github && c.github.url) || "https://github.com/";
    if (c.notice) {
      $("#noticeBox").hidden = false;
      $("#noticeBody").textContent = c.notice;
    } else {
      $("#noticeBox").hidden = true;
    }
  }

  function renderNav() {
    var nav = $("#nav");
    var cats = state.data.categories || [];
    var html = "";
    html += '<a class="nav-item' + (state.route.view === "home" ? " active" : "") +
      '" href="#/"><span>Home</span></a>';
    cats.forEach(function (cat) {
      var active = state.route.view === "category" && state.route.catId === cat.id;
      html += '<a class="nav-item' + (active ? " active" : "") + '" href="#/c/' +
        encodeURIComponent(cat.id) + '"><span>' +
        esc(cat.name) + '</span><span class="nav-count">' +
        (cat.files ? cat.files.length : 0) + "</span></a>";
    });
    nav.innerHTML = html;
  }

  function renderStats() {
    var cats = state.data.categories || [];
    var files = 0, bytes = 0;
    cats.forEach(function (cat) {
      files += (cat.files || []).length;
      bytes += sumBytes(cat.files);
    });
    $("#stats").innerHTML =
      "Categories: " + cats.length + "<br>" +
      "Files: " + files + "<br>" +
      "Total: " + formatSize(bytes) +
      (state.data.generatedAt
        ? "<br>Updated: " + esc(formatDate(state.data.generatedAt))
        : "");
  }

  function setChrome(crumbText, statusText) {
    $("#crumb").textContent = crumbText;
    $("#statusbar").textContent = statusText;
  }

  function renderHome() {
    var cats = state.data.categories || [];
    setChrome("Home",
      "Total " + cats.length + " folder(s), " +
      cats.reduce(function (n, c) { return n + (c.files || []).length; }, 0) + " file(s)");

    if (!cats.length) {
      $("#content").innerHTML =
        '<div class="empty">No categories yet.<br>Add folders under <code>files/</code>, ' +
        'list them in <code>config.json</code>, then push.</div>';
      return;
    }
    var html = '<div class="cat-header"><h2>Please select a folder:</h2></div><div class="cat-grid">';
    cats.forEach(function (cat) {
      var count = (cat.files || []).length;
      html += '<a class="cat-card" href="#/c/' + encodeURIComponent(cat.id) + '">' +
        '<span class="cat-text"><h3>' + esc(cat.name) + "</h3>" +
        "<p>" + esc(cat.description || "") + "</p></span>" +
        '<span class="cat-meta">' + count + " file(s) · " + formatSize(sumBytes(cat.files)) + "</span>" +
        "</a>";
    });
    $("#content").innerHTML = html + "</div>";
  }

  function renderCategory(cat) {
    var content = $("#content");
    if (!cat) {
      setChrome("Not found", "");
      content.innerHTML = '<div class="empty">Category not found.</div>';
      return;
    }

    var q = state.query.trim().toLowerCase();
    var all = cat.files || [];
    var files = all.filter(function (f) {
      if (!q) return true;
      return f.name.toLowerCase().indexOf(q) !== -1;
    });
    files = sortFiles(files);

    setChrome(cat.name,
      (q ? files.length + " of " : "") + all.length + " file(s), total " +
      formatSize(sumBytes(files)));

    var html =
      '<div class="cat-header"><h2>' + esc(cat.name) +
      '</h2><span class="desc">' + esc(cat.description || "") +
      '</span> <button class="btn" data-manifest>Export manifest</button></div>';

    if (!files.length) {
      html += '<div class="empty">' + (q ? "No files match your search." :
        "This folder is empty.") + "</div>";
      content.innerHTML = html;
      content.querySelector("[data-manifest]").onclick = function () { exportManifest(cat); };
      return;
    }

    var pageCount = Math.ceil(files.length / pageSize);
    page = Math.min(page, pageCount - 1);
    var visible = files.slice(page * pageSize, (page + 1) * pageSize);
    html += '<table class="file-table"><thead><tr>' +
      '<th class="sortable" data-key="name">Filename' + sortMark("name") + "</th>" +
      '<th class="sortable" data-key="size" style="width:90px">Size' + sortMark("size") + "</th>" +
      '<th class="sortable" data-key="date" style="width:95px">Date' + sortMark("date") + "</th>" +
      '<th style="width:150px">Actions</th>' +
      "</tr></thead><tbody>";

    visible.forEach(function (f, index) {
      var url = getFileUrl(cat.id, f);
      if (!url) {
        html += '<tr><td colspan="4">' + esc(f.name) + ' · invalid link</td></tr>';
        return;
      }
      var previewable = !f.external && /\.(txt|md|markdown|pdf|png|jpe?g|gif|webp|avif)$/i.test(f.name);
      html += "<tr><td><div class=\"file-name\"><span>" +
        '<a href="' + esc(url) + '" target="_blank" rel="noopener">' +
        esc(f.name) + "</a>" +
        (f.external ? '<span class="file-sub">external link</span>' :
          '<span class="file-sub">' + esc(f.relDir ? f.relDir + "/" : "") + "</span>") +
        "</span></div></td>" +
        '<td class="cell-right">' + formatSize(f.size) + "</td>" +
        '<td class="cell-right">' + formatDate(f.modified) + "</td>" +
        '<td class="cell-right">' +
        '<a class="btn primary" href="' + esc(url) + '" ' +
        (f.external ? 'target="_blank" rel="noopener">Download' : 'download>Download') +
        "</a> " +
        (previewable ? '<button class="btn" data-preview="' + index + '">Preview</button> ' : '') +
        '<button class="btn" data-copy="' + esc(url) + '">Copy link</button>' +
        "</td></tr>";
    });

    content.innerHTML = html + "</tbody></table>" + (pageCount > 1
      ? '<p><button class="btn" data-page="-1"' + (page === 0 ? ' disabled' : '') +
        '>Previous</button> ' + (page + 1) + ' / ' + pageCount +
        ' <button class="btn" data-page="1"' + (page + 1 === pageCount ? ' disabled' : '') + '>Next</button></p>'
      : '');
    content.querySelector("[data-manifest]").onclick = function () { exportManifest(cat); };
    content.querySelectorAll("[data-preview]").forEach(function (btn) {
      btn.onclick = function () {
        var file = visible[Number(btn.dataset.preview)];
        openPreview(file, getFileUrl(cat.id, file));
      };
    });
    content.querySelectorAll("[data-page]").forEach(function (btn) {
      btn.onclick = function () {
        page += Number(btn.dataset.page);
        renderCategory(cat);
      };
    });

    content.querySelectorAll("[data-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        copyText(btn.getAttribute("data-copy"));
      });
    });
    content.querySelectorAll("th.sortable").forEach(function (th) {
      th.addEventListener("click", function () {
        var key = th.getAttribute("data-key");
        if (state.sort.key === key) {
          state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
        } else {
          state.sort = { key: key, dir: key === "name" ? "asc" : "desc" };
        }
        renderCategory(cat);
      });
    });
  }

  function render() {
    state.route = parseRoute();
    renderNav();
    renderStats();
    if (state.route.view === "category") {
      renderCategory(findCategory(state.route.catId));
    } else {
      renderHome();
    }
  }

  // ---------- boot ----------
  function init() {
    $("#filePreview").addEventListener("close", closePreview);
    Promise.all([getConfig(), getData()]).then(function (res) {
      state.config = res[0] || {};
      state.data = res[1] || { categories: [] };
      applyConfig();
      render();
    }).catch(function (err) {
      $("#content").innerHTML = '<div class="empty">Failed to load: ' +
        esc(err.message) + "</div>";
    });

    window.addEventListener("hashchange", function () {
      $("#search").value = "";
      state.query = "";
      page = 0;
      render();
    });

    $("#search").addEventListener("input", function (e) {
      state.query = e.target.value;
      page = 0;
      if (state.route.view === "category") {
        renderCategory(findCategory(state.route.catId));
      }
    });

    $("#searchForm").addEventListener("submit", function () {
      state.query = $("#search").value;
      if (state.route.view !== "category" && state.data.categories.length) {
        location.hash = "#/c/" + encodeURIComponent(state.data.categories[0].id);
        return;
      }
      renderCategory(findCategory(state.route.catId));
    });

    $("#menuBtn").addEventListener("click", function () {
      $("#sidebar").classList.toggle("open");
    });
    $("#nav").addEventListener("click", function () {
      $("#sidebar").classList.remove("open");
    });
  }

  init();
})();
