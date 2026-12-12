// Draws the graph for the filtered slots on a <canvas>. No library needed.
// Uses MONTHS, DATA_MONTH_KEYS, monthShort and slotLabel from data.js, so load data.js before this file.
//
// In every view the y axis is the NUMBER OF SLOTS and the x axis is time.
// Views (chosen in the "Group by" dropdown):
//   slot  - slots for each 15-minute time of the day (96 points)
//   month - slots per month
//   hour  - slots per hour of the day
//
// The graph fits the width of its card: height, text size and labels all scale with the screen.

const chartCanvas = document.getElementById("priceChart");
const chartGroup = document.getElementById("chartGroup");
const chartTitle = document.getElementById("chartTitle");
const chartNote = document.getElementById("chartNote");
const chartPngBtn = document.getElementById("chartDownloadPng");

let chartRows = [];

const COLORS = {
  grid: "#dfe4ee",
  muted: "#6b7488",
  text: "#1c2333",
  bar: "#2f6fed",
  line: "#2f6fed",
  fill: "rgba(47, 111, 237, 0.28)"
};

const TITLES = {
  slot: "Number of slots by 15-minute time of day",
  month: "Number of slots by month",
  hour: "Number of slots by hour of day"
};

const NOTES = {
  slot: "Each point counts the resulted slots at that 15-minute time across all days. The points add up to Resulted Slots.",
  month: "",
  hour: ""
};

function clampNum(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hourLabel(h) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(h)}.00 - ${pad(h + 1)}.00`;
}

// Number of rows in each group: 96 time slots, 24 hours or one per month of the data.
function countRows(rows, mode) {
  const size = mode === "slot" ? 96 : mode === "hour" ? 24 : DATA_MONTH_KEYS.length;
  const counts = new Array(size).fill(0);
  rows.forEach(function (r) {
    let i;
    if (mode === "slot") i = r.slotIndex;
    else if (mode === "hour") i = Math.floor(r.slotIndex / 4);
    else i = DATA_MONTH_KEYS.indexOf(r.date.slice(0, 7));
    if (i >= 0) counts[i]++;
  });
  const labels = counts.map(function (_, i) {
    if (mode === "slot") return slotLabel(i);
    if (mode === "hour") return hourLabel(i);
    return monthShort(DATA_MONTH_KEYS[i]);
  });
  return { labels: labels, counts: counts };
}

// A tidy step for the y axis: 1, 2, 5, 10, 20, 50 ... (never below 1, since slots are whole numbers).
function niceStep(x) {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p);
}

// Horizontal grid lines with y-axis numbers.
function drawGrid(ctx, pad, w, plotH, top, step, fs) {
  ctx.font = fs + "px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const n = Math.round(top / step);
  for (let i = 0; i <= n; i++) {
    const v = i * step;
    const y = pad.top + plotH - (v / top) * plotH;
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(v.toLocaleString("en-IN"), pad.left - 8, y);
  }
}

// Axis titles: "Time" under the x axis, "No. of slots" beside the y axis.
function drawAxisTitles(ctx, pad, w, h, plotW, plotH, xTitle, fs) {
  ctx.fillStyle = COLORS.text;
  ctx.font = "bold " + fs + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(xTitle, pad.left + plotW / 2, h - 8);
  ctx.save();
  ctx.translate(fs + 2, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText("No. of slots", 0, 0);
  ctx.restore();
}

// 15-minute view: filled line, 96 points.
function drawSlots(ctx, w, h, fs) {
  const data = countRows(chartRows, "slot");
  const small = w < 520;
  const plotW0 = w - (small ? 56 : 74) - (small ? 10 : 14);
  const slotW0 = plotW0 / 96;

  // Time labels: as big as fits (7 to 12 px), skipping some on a narrow screen (every 2nd, 4th, 8th...).
  const labelFs = clampNum(Math.floor(slotW0 * 0.95), 7, 12);
  const skip = [1, 2, 4, 8, 12, 24].filter(function (s) { return s * slotW0 >= labelFs; })[0] || 24;
  ctx.font = labelFs + "px system-ui, sans-serif";
  const labelLen = ctx.measureText(slotLabel(0)).width;

  const pad = { left: small ? 56 : 74, right: small ? 10 : 14, top: 20, bottom: Math.ceil(labelLen) + 38 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxCount = Math.max(Math.max.apply(null, data.counts), 1);
  const step = niceStep(maxCount / 5);
  const top = step * Math.ceil(maxCount / step);

  drawGrid(ctx, pad, w, plotH, top, step, fs);

  const slotW = plotW / 96;
  const baseY = pad.top + plotH;
  function xAt(i) { return pad.left + (i + 0.5) * slotW; }
  function yAt(v) { return baseY - (v / top) * plotH; }

  // Filled area
  ctx.beginPath();
  ctx.moveTo(xAt(0), baseY);
  data.counts.forEach(function (c, i) { ctx.lineTo(xAt(i), yAt(c)); });
  ctx.lineTo(xAt(95), baseY);
  ctx.closePath();
  ctx.fillStyle = COLORS.fill;
  ctx.fill();

  // Line
  ctx.beginPath();
  data.counts.forEach(function (c, i) {
    if (i === 0) ctx.moveTo(xAt(i), yAt(c));
    else ctx.lineTo(xAt(i), yAt(c));
  });
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Points (smaller when the screen is narrow)
  const dot = clampNum(slotW * 0.2, 1, 2.4);
  ctx.fillStyle = COLORS.line;
  data.counts.forEach(function (c, i) {
    ctx.beginPath();
    ctx.arc(xAt(i), yAt(c), dot, 0, Math.PI * 2);
    ctx.fill();
  });

  // X-axis labels, turned sideways
  ctx.fillStyle = COLORS.muted;
  ctx.font = labelFs + "px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  data.labels.forEach(function (label, i) {
    if (i % skip !== 0) return;
    ctx.save();
    ctx.translate(xAt(i), baseY + 8);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  drawAxisTitles(ctx, pad, w, h, plotW, plotH, "Time", fs);
}

// Month and hour views: bars.
function drawBars(ctx, w, h, mode, fs) {
  const data = countRows(chartRows, mode);
  const small = w < 520;
  const vertical = mode === "hour"; // hour view: sideways labels, one under every bar
  const labelFs = fs; // same size as the other text, so the measured label length matches what is drawn
  ctx.font = labelFs + "px system-ui, sans-serif";
  const labelLen = vertical
    ? Math.ceil(Math.max.apply(null, data.labels.map(function (l) { return ctx.measureText(l).width; })))
    : 0;
  const pad = { left: small ? 56 : 74, right: small ? 10 : 14, top: 20, bottom: vertical ? labelLen + 38 : fs + 44 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxCount = Math.max(Math.max.apply(null, data.counts), 1);
  const step = niceStep(maxCount / 4);
  const top = step * Math.ceil(maxCount / step);

  drawGrid(ctx, pad, w, plotH, top, step, fs);

  const slotW = plotW / data.counts.length;
  const barW = slotW * 0.7;
  ctx.font = fs + "px system-ui, sans-serif";

  // Show every 2nd, 3rd... label when they would not fit side by side.
  const widest = Math.max.apply(null, data.labels.map(function (l) { return ctx.measureText(l).width; }));
  const skip = vertical ? 1 : Math.max(1, Math.ceil((widest + 6) / slotW));

  data.counts.forEach(function (count, i) {
    const x = pad.left + i * slotW + (slotW - barW) / 2;
    const barH = (count / top) * plotH;
    const y = pad.top + plotH - barH;

    ctx.fillStyle = COLORS.bar;
    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = COLORS.muted;
    if (vertical) {
      ctx.save();
      ctx.translate(x + barW / 2, pad.top + plotH + 8);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(data.labels[i], 0, 0);
      ctx.restore();
    } else if (i % skip === 0) {
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(data.labels[i], x + barW / 2, pad.top + plotH + 8);
    }

    const valueText = count.toLocaleString("en-IN");
    if (count > 0 && ctx.measureText(valueText).width + 4 <= barW) { // value above the bar when there is room
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(valueText, x + barW / 2, y - 3);
    }
  });

  drawAxisTitles(ctx, pad, w, h, plotW, plotH, mode === "hour" ? "Time (hour of day)" : "Time (month)", fs);
}

function drawChart() {
  const mode = chartGroup.value;
  const w = chartCanvas.clientWidth || 600;

  // Height follows the width (same shape on every screen), within sensible limits.
  const h = mode === "slot"
    ? Math.round(clampNum(w * 0.44, 340, 640))
    : mode === "hour"
      ? Math.round(clampNum(w * 0.40, 320, 560))
      : Math.round(clampNum(w * 0.28, 240, 420));
  const fs = Math.round(clampNum(w / 85, 11, 14)); // text size for numbers and axis titles

  chartCanvas.style.height = h + "px";
  chartTitle.textContent = TITLES[mode];
  chartNote.textContent = NOTES[mode];

  const dpr = window.devicePixelRatio || 1;
  chartCanvas.width = Math.round(w * dpr);
  chartCanvas.height = Math.round(h * dpr);

  const ctx = chartCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = fs + "px system-ui, sans-serif";

  if (chartRows.length === 0) {
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No slots to show", w / 2, h / 2);
    return;
  }

  if (mode === "slot") drawSlots(ctx, w, h, fs);
  else drawBars(ctx, w, h, mode, fs);
}

// Words about the filter (like "Max price ₹4") added to the title of the downloaded picture.
let chartCaption = "";
function setChartCaption(text) {
  chartCaption = text;
}

// Download the graph as a picture.
chartPngBtn.addEventListener("click", function () {
  if (chartRows.length === 0) return;
  const mode = chartGroup.value;
  const tag = chartCaption.replace(/[^A-Za-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
  savePng(chartCanvas, "analysis-graph-" + mode + (tag ? "-" + tag : "") + ".png",
    TITLES[mode] + (chartCaption ? " (" + chartCaption + ")" : ""));
});

// Call this with the filtered rows whenever they change.
function updateChart(rows) {
  chartRows = rows;
  drawChart();
}

chartGroup.addEventListener("change", drawChart);

// Redraw whenever the card changes width (window resize, rotating a phone, scrollbar appearing).
if (window.ResizeObserver) {
  let lastChartW = 0;
  new ResizeObserver(function () {
    const w = chartCanvas.clientWidth;
    if (w !== lastChartW) { lastChartW = w; drawChart(); }
  }).observe(chartCanvas);
} else {
  window.addEventListener("resize", drawChart);
}