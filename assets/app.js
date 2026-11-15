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
    if (f.external) return f.path; // absolute URL (e.g. GitHub Releases)
    var base = location.pathname.replace(/\/[^/]*$/, "/");
    return location.origin + base + f.path;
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
      '</h2><span class="desc">' + esc(cat.description || "") + "</span></div>";

    if (!files.length) {
      html += '<div class="empty">' + (q ? "No files match your search." :
        "This folder is empty.") + "</div>";
      content.innerHTML = html;
      return;
    }

    html += '<table class="file-table"><thead><tr>' +
      '<th class="sortable" data-key="name">Filename' + sortMark("name") + "</th>" +
      '<th class="sortable" data-key="size" style="width:90px">Size' + sortMark("size") + "</th>" +
      '<th class="sortable" data-key="date" style="width:95px">Date' + sortMark("date") + "</th>" +
      '<th style="width:150px">Actions</th>' +
      "</tr></thead><tbody>";

    files.forEach(function (f) {
      var url = getFileUrl(cat.id, f);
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
        '<button class="btn" data-copy="' + esc(url) + '">Copy link</button>' +
        "</td></tr>";
    });

    content.innerHTML = html + "</tbody></table>";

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
      render();
    });

    $("#search").addEventListener("input", function (e) {
      state.query = e.target.value;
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
