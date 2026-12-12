// Loads the price data from the data/ folder, and holds small helpers shared by every page.
// Each data file is one month, a CSV with the header: date,time,value
//   2025-10-01,00:00 - 00:15,5.0648
// The 13 files are 2025-10.csv ... 2026-10.csv. To use different files, edit DATA_FILES below.

const DATA_FOLDER = "data/";
const DATA_FILES = [];
for (let i = 0; i < 13; i++) {
  const year = 2025 + Math.floor((9 + i) / 12);
  const month = ((9 + i) % 12) + 1;
  DATA_FILES.push(year + "-" + String(month).padStart(2, "0") + ".csv"); // 2025-10.csv ... 2026-10.csv
}
const DATA_MONTH_KEYS = DATA_FILES.map(function (name) { return name.slice(0, 7); }); // "2025-10", ...

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function prettyDate(iso) {
  const p = iso.split("-");
  return parseInt(p[2], 10) + " " + MONTHS[parseInt(p[1], 10) - 1] + " " + p[0];
}

// "2025-10-01" -> "Wednesday"
function dayName(iso) {
  const p = iso.split("-");
  return DAY_NAMES[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()];
}

// "2025-10" -> "Oct 25"
function monthShort(key) {
  return MONTHS[parseInt(key.slice(5, 7), 10) - 1] + " " + key.slice(2, 4);
}

// "2025-10" -> "Oct 2025"
function monthLong(key) {
  return MONTHS[parseInt(key.slice(5, 7), 10) - 1] + " " + key.slice(0, 4);
}

// 0 -> "00:00 - 00:15", 95 -> "23:45 - 24:00" (same style as the data files)
function slotLabel(i) {
  function clock(min) {
    return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
  }
  return clock(i * 15) + " - " + clock(i * 15 + 15);
}

function parseCsv(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const rows = [];
  for (let i = 1; i < lines.length; i++) { // line 0 is the header
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split(",");
    if (parts.length < 3) continue;
    const date = parts[0].trim();
    const time = parts[1].trim();
    const price = parseFloat(parts[2]);
    const m = /^(\d+):(\d+)/.exec(time);
    if (isNaN(price) || !m) continue;
    rows.push({
      date: date,
      day: dayName(date), // used in the downloaded files only, never drawn on a graph
      slot: time.replace(" - ", " – "),
      slotIndex: parseInt(m[1], 10) * 4 + parseInt(m[2], 10) / 15, // 0 = 00:00 slot ... 95 = 23:45 slot
      dateText: prettyDate(date),
      price: price
    });
  }
  return rows;
}

// Returns { rows, missing } where missing lists files that could not be loaded.
async function loadAllData() {
  const results = await Promise.all(DATA_FILES.map(function (name) {
    return fetch(DATA_FOLDER + name)
      .then(function (res) {
        if (!res.ok) throw new Error(name + " (" + res.status + ")");
        return res.text();
      })
      .then(function (text) { return { name: name, rows: parseCsv(text) }; })
      .catch(function () { return { name: name, rows: null }; });
  }));

  let rows = [];
  const missing = [];
  results.forEach(function (r) {
    if (r.rows) rows = rows.concat(r.rows);
    else missing.push(r.name);
  });

  rows.sort(function (a, b) {
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; // stable sort keeps slot order within a day
  });
  return { rows: rows, missing: missing };
}

// ---- Download helpers (used by the Yearly Data and Analysis pages) ----

// Save a blob as a file download.
function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Save lines of text as a CSV file. The BOM makes Excel read it as UTF-8.
function saveCsv(lines, name) {
  saveFile(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), name);
}

// Save a canvas graph as a PNG picture with a white background and a title line on top.
function savePng(canvas, name, title) {
  const scale = canvas.width / (canvas.clientWidth || canvas.width);
  const band = title ? Math.round(40 * scale) : 0;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height + band;
  const c = out.getContext("2d");
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, out.width, out.height);
  if (title) {
    c.fillStyle = "#1c2333";
    c.font = "bold " + Math.round(15 * scale) + "px system-ui, sans-serif";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(title, Math.round(16 * scale), band / 2);
  }
  c.drawImage(canvas, 0, band);
  out.toBlob(function (blob) { if (blob) saveFile(blob, name); }, "image/png");
}
