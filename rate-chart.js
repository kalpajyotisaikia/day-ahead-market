// Overview graph above the filter, like the Excel chart:
// average, minimum and maximum rate (₹/kWh) for each 15-minute slot of the day, over the whole data period.
// The tick boxes show or hide each line.
// It always uses ALL the data (the filter does not change it).
// Every day of every month is used. A day that does not exist in a month (like the 31st of April)
// is simply absent: it adds nothing to the sum and is not counted, so it never counts as 0.
//
// Uses MONTHS and slotLabel from data.js, so load data.js before this file.
// The graph fits the width of its card: height, text size and labels all scale with the screen.

const rateCanvas = document.getElementById("rateChart");
const rateNote = document.getElementById("rateNote");
const rateShowAvg = document.getElementById("showAvg");
const rateShowMin = document.getElementById("showMin");
const rateShowMax = document.getElementById("showMax");
const ratePngBtn = document.getElementById("rateDownloadPng");
const rateMenuBtn = document.getElementById("rateMenuBtn");
const rateMenuList = document.getElementById("rateMenuList");

const RATE_COLORS = {
  grid: "#dfe4ee",
  muted: "#6b7488",
  text: "#1c2333",
  avg: "#d6342c",
  avgFill: "rgba(214, 52, 44, 0.32)",
  min: "#1f5aa6",
  minFill: "rgba(31, 90, 166, 0.38)",
  max: "#1a8f4a",
  maxFill: "rgba(26, 143, 74, 0.26)",
  period: "#2f6fed"
};

let rateRows = [];

function rateClamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function rateStep(x) {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// "2025-10-01" -> "Oct 25"
function ratePeriodLabel(iso) {
  return MONTHS[parseInt(iso.slice(5, 7), 10) - 1] + " " + iso.slice(2, 4);
}

// "2025 - 2026", from the first and last date in the data
function ratePeriod() {
  return rateRows[0].date.slice(0, 4) + " - " + rateRows[rateRows.length - 1].date.slice(0, 4);
}

// Average, minimum and maximum price for each of the 96 slots (null where a slot has no rows).
function rateStats(rows) {
  const sum = new Array(96).fill(0);
  const count = new Array(96).fill(0);
  const min = new Array(96).fill(Infinity);
  const max = new Array(96).fill(-Infinity);
  rows.forEach(function (r) {
    const i = r.slotIndex;
    sum[i] += r.price;
    count[i]++;
    if (r.price < min[i]) min[i] = r.price;
    if (r.price > max[i]) max[i] = r.price;
  });
  return {
    avg: sum.map(function (s, i) { return count[i] ? s / count[i] : null; }),
    min: min.map(function (m, i) { return count[i] ? m : null; }),
    max: max.map(function (m, i) { return count[i] ? m : null; })
  };
}

// One filled line series. Gaps (null values) split it into separate pieces.
function rateSeries(ctx, values, xAt, yAt, baseY, lineColor, fillColor, dot) {
  let seg = [];

  function flush() {
    if (seg.length === 0) return;

    ctx.beginPath();
    ctx.moveTo(xAt(seg[0]), baseY);
    seg.forEach(function (i) { ctx.lineTo(xAt(i), yAt(values[i])); });
    ctx.lineTo(xAt(seg[seg.length - 1]), baseY);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.beginPath();
    seg.forEach(function (i, k) {
      if (k === 0) ctx.moveTo(xAt(i), yAt(values[i]));
      else ctx.lineTo(xAt(i), yAt(values[i]));
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = lineColor;
    seg.forEach(function (i) {
      ctx.beginPath();
      ctx.arc(xAt(i), yAt(values[i]), dot, 0, Math.PI * 2);
      ctx.fill();
    });
    seg = [];
  }

  values.forEach(function (v, i) {
    if (v === null) flush();
    else seg.push(i);
  });
  flush();
}

function drawRateChart(rows) {
  if (rows) rateRows = rows;
  ratePngBtn.disabled = rateMenuBtn.disabled = rateRows.length === 0; // downloads need data

  const w = rateCanvas.clientWidth || 600;
  const h = Math.round(rateClamp(w * 0.46, 360, 660)); // height follows the width, within limits
  const fs = Math.round(rateClamp(w / 85, 11, 14));    // text size for numbers and axis titles
  rateCanvas.style.height = h + "px";

  const dpr = window.devicePixelRatio || 1;
  rateCanvas.width = Math.round(w * dpr);
  rateCanvas.height = Math.round(h * dpr);

  const ctx = rateCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = fs + "px system-ui, sans-serif";

  rateNote.textContent = "Average, minimum and maximum rate for each 15-minute slot, using every day of every month. Use the tick boxes to show or hide a line. This graph does not change with the filter.";

  if (rateRows.length === 0) {
    ctx.fillStyle = RATE_COLORS.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Loading data…", w / 2, h / 2);
    return;
  }

  const stats = rateStats(rateRows);
  const period = ratePeriod();

  // The lines to draw, from the tick boxes. Listed back to front so the lower lines stay visible.
  const series = [];
  if (rateShowMax.checked) series.push({ name: "Max unit rate (₹/kWh)", values: stats.max, color: RATE_COLORS.max, fill: RATE_COLORS.maxFill });
  if (rateShowAvg.checked) series.push({ name: "Average unit rate (₹/kWh)", values: stats.avg, color: RATE_COLORS.avg, fill: RATE_COLORS.avgFill });
  if (rateShowMin.checked) series.push({ name: "Min unit rate (₹/kWh)", values: stats.min, color: RATE_COLORS.min, fill: RATE_COLORS.minFill });

  if (series.length === 0) {
    ctx.fillStyle = RATE_COLORS.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Tick at least one box: Average, Min or Max", w / 2, h / 2);
    return;
  }

  // Legend: laid out first, because on a narrow screen it wraps onto more than one line.
  const legendFs = fs + 1;
  ctx.font = legendFs + "px system-ui, sans-serif";
  const gap = 24;
  const legendRows = [[]];
  let rowW = 0;
  series.forEach(function (s) {
    const itemW = 18 + ctx.measureText(s.name).width;
    const cur = legendRows[legendRows.length - 1];
    if (cur.length > 0 && rowW + gap + itemW > w - 16) {
      legendRows.push([]);
      rowW = 0;
    }
    const target = legendRows[legendRows.length - 1];
    rowW += (target.length > 0 ? gap : 0) + itemW;
    target.push({ text: s.name, color: s.color, width: itemW });
  });
  const lineH = legendFs + 10;

  // Plot area. Time labels are as big as fit (7 to 12 px) and skip some on a narrow screen.
  const small = w < 520;
  const padLeft = small ? 50 : 88;
  const padRight = small ? 10 : 14;
  const slotW0 = (w - padLeft - padRight) / 96;
  const labelFs = rateClamp(Math.floor(slotW0 * 0.95), 7, 12);
  const skip = [1, 2, 4, 8, 12, 24].filter(function (s) { return s * slotW0 >= labelFs; })[0] || 24;
  ctx.font = labelFs + "px system-ui, sans-serif";
  const labelLen = ctx.measureText(slotLabel(0)).width;

  const pad = {
    left: padLeft,
    right: padRight,
    top: legendRows.length * lineH + 14,
    bottom: Math.ceil(labelLen) + 38
  };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  // The y axis fits the lines that are showing.
  let present = [];
  series.forEach(function (s) { present = present.concat(s.values); });
  present = present.filter(function (v) { return v !== null; });
  const maxVal = Math.max.apply(null, present.concat([0.5]));
  const step = rateStep(maxVal / 5);
  const top = step * Math.ceil(maxVal / step);

  // Horizontal grid lines and y-axis numbers
  ctx.font = fs + "px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const lines = Math.round(top / step);
  for (let i = 0; i <= lines; i++) {
    const v = i * step;
    const y = pad.top + plotH - (v / top) * plotH;
    ctx.strokeStyle = RATE_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.fillStyle = RATE_COLORS.muted;
    ctx.fillText(v.toFixed(1), pad.left - 8, y);
  }

  const slotW = plotW / 96;
  const baseY = pad.top + plotH;
  function xAt(i) { return pad.left + (i + 0.5) * slotW; }
  function yAt(v) { return baseY - (v / top) * plotH; }

  const dot = rateClamp(slotW * 0.2, 1, 2.4);
  series.forEach(function (s) {
    rateSeries(ctx, s.values, xAt, yAt, baseY, s.color, s.fill, dot);
  });

  // X-axis labels, turned sideways
  ctx.fillStyle = RATE_COLORS.muted;
  ctx.font = labelFs + "px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 96; i += skip) {
    ctx.save();
    ctx.translate(xAt(i), baseY + 8);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(slotLabel(i), 0, 0);
    ctx.restore();
  }

  // Axis titles
  ctx.font = fs + "px system-ui, sans-serif";
  ctx.fillStyle = RATE_COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "bold " + fs + "px system-ui, sans-serif";
  ctx.fillText("Time slot", pad.left + plotW / 2, h - 8);
  ctx.save();
  ctx.translate(0, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  if (small) {
    ctx.fillText("Rate (₹/kWh)", 0, fs + 2);
  } else {
    ctx.fillText("Annual rate (₹/kWh)", 0, fs);          // first line
    ctx.fillStyle = RATE_COLORS.period;                   // second line, other colour
    ctx.fillText("[" + period + "]", 0, fs * 2.5);
  }
  ctx.restore();

  // Legend (top, each line centred)
  ctx.font = legendFs + "px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  legendRows.forEach(function (row, r) {
    const totalW = row.reduce(function (a, it) { return a + it.width; }, 0) + gap * (row.length - 1);
    let x = (w - totalW) / 2;
    const y = 4 + lineH * r + lineH / 2;
    row.forEach(function (it) {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(x + 5, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = RATE_COLORS.text;
      ctx.fillText(it.text, x + 18, y);
      x += it.width + gap;
    });
  });
}

// ---- Downloads ----

// Download the graph as a picture.
ratePngBtn.addEventListener("click", function () {
  if (rateRows.length === 0) return;
  savePng(rateCanvas, "yearly-rate-graph.png", "Average, minimum and maximum rate by 15-minute slot [" + ratePeriod() + "]");
});

function rateNum(v) {
  return v === null ? "" : v.toFixed(4);
}

// Average data: the numbers behind the graph, one row for each of the 96 slots (all three lines, whatever is ticked).
function rateAverageLines() {
  const stats = rateStats(rateRows);
  const lines = ["Time duration,Average rate (INR/kWh),Min rate (INR/kWh),Max rate (INR/kWh)"];
  for (let i = 0; i < 96; i++) {
    lines.push('"' + slotLabel(i) + '",' + rateNum(stats.avg[i]) + "," + rateNum(stats.min[i]) + "," + rateNum(stats.max[i]));
  }
  return lines;
}

const RATE_BLANK_COLUMNS = 2; // empty columns between two months in the Year data file

// One month as a list of rows: [date, day, time duration, price].
function rateMonthRows(key) {
  return rateRows
    .filter(function (r) { return r.date.slice(0, 7) === key; })
    .map(function (r) { return [r.date, r.day, '"' + slotLabel(r.slotIndex) + '"', r.price.toFixed(4)]; });
}

// Year data: all the months side by side. Each month has its own 4 columns
// (Date, Day, Time duration, Price), then a few blank columns, then the next month.
function rateYearLines() {
  const months = DATA_MONTH_KEYS
    .map(function (key) { return { key: key, rows: rateMonthRows(key) }; })
    .filter(function (m) { return m.rows.length > 0; });

  const gap = new Array(RATE_BLANK_COLUMNS).fill("");
  const empty = ["", "", "", ""];
  const longest = Math.max.apply(null, months.map(function (m) { return m.rows.length; }));
  const lines = [];

  // Row 1: the month name above each block. Row 2: the column names.
  let top = [];
  let head = [];
  months.forEach(function (m, i) {
    if (i > 0) { top = top.concat(gap); head = head.concat(gap); }
    top = top.concat([monthLong(m.key), "", "", ""]);
    head = head.concat(["Date", "Day", "Time duration", "Price (INR)"]);
  });
  lines.push(top.join(","));
  lines.push(head.join(","));

  for (let i = 0; i < longest; i++) {
    let line = [];
    months.forEach(function (m, k) {
      if (k > 0) line = line.concat(gap);
      line = line.concat(m.rows[i] || empty);
    });
    lines.push(line.join(","));
  }
  return lines;
}

// Month data: only the chosen month (for example "2025-10"), with the name of the day next to each date.
function rateMonthLines(key) {
  const lines = ["Date,Day,Time duration,Price (INR)"];
  rateMonthRows(key).forEach(function (row) { lines.push(row.join(",")); });
  return lines;
}

// The "Download graph data (CSV)" drop-down menu.
function closeRateMenu() {
  rateMenuList.hidden = true;
  const sub = document.getElementById("rateMonthList");
  if (sub) sub.hidden = true;
  rateMenuBtn.setAttribute("aria-expanded", "false");
}

rateMenuBtn.addEventListener("click", function (e) {
  e.stopPropagation();
  const opening = rateMenuList.hidden;
  rateMenuList.hidden = !opening;
  rateMenuBtn.setAttribute("aria-expanded", String(opening));
});

// The months list inside "Month data": one button for each month of the data.
const rateMonthList = document.getElementById("rateMonthList");
DATA_MONTH_KEYS.forEach(function (key) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("role", "menuitem");
  btn.setAttribute("data-month", key);
  btn.textContent = monthLong(key);
  rateMonthList.appendChild(btn);
});

rateMenuList.addEventListener("click", function (e) {
  const item = e.target.closest("button");
  if (!item || rateRows.length === 0) return;
  const kind = item.getAttribute("data-kind");
  const month = item.getAttribute("data-month");

  if (kind === "monthToggle") { // open or close the months list, keep the menu open
    e.stopPropagation();
    const open = rateMonthList.hidden;
    rateMonthList.hidden = !open;
    item.setAttribute("aria-expanded", String(open));
    return;
  }
  if (kind === "average") saveCsv(rateAverageLines(), "yearly-average-data.csv");
  else if (kind === "year") saveCsv(rateYearLines(), "yearly-year-data.csv");
  else if (month) saveCsv(rateMonthLines(month), "monthly-data-" + month + ".csv");
  closeRateMenu();
});

document.addEventListener("click", closeRateMenu); // click anywhere else closes the menu
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeRateMenu(); });

[rateShowAvg, rateShowMin, rateShowMax].forEach(function (box) {
  box.addEventListener("change", function () { drawRateChart(); });
});

// Redraw whenever the card changes width (window resize, rotating a phone, scrollbar appearing).
if (window.ResizeObserver) {
  let lastRateW = 0;
  new ResizeObserver(function () {
    const w = rateCanvas.clientWidth;
    if (w !== lastRateW) { lastRateW = w; drawRateChart(); }
  }).observe(rateCanvas);
} else {
  window.addEventListener("resize", function () { drawRateChart(); });
}

drawRateChart([]);
