// Savings page: the calculator, the Monthly Savings plot, and the Excel download (Daily + Monthly sheets).
// Uses helpers from data.js (monthShort, saveFile, savePng), so load data.js before this file.
//
//   Total landed cost = IEX price + Additional Cost            (₹/kWh)
//   Discom unit cost  = Discom Unit Price + Electricity Duty   (₹/kWh)
//   Electricity Duty is typed as a percent of the Discom Unit Price (8 means 8% of it).
//   Savings           = (Discom unit cost - Total landed cost) x Quantum Purchase   (₹)
//
// Nothing is bought at all unless IEX Price + Additional Cost is less than Discom Unit Price + Electricity Duty.
// When it is less, the IEX Price box works like "Max price" on the Analysis page: units are bought only in the 15-minute slots
// whose real price (from the data folder) is less than or equal to it. All other slots get 0 units and 0 savings.
// Quantum Purchase is the units bought in each of those slots.

const SV_DAYS = 365; // days in the plot and the Excel file, counted from the first date in the data

const sv = {};
["R", "A", "Landed", "D", "ED", "Discom", "Q", "Annual", "Chart", "Note", "PngBtn", "XlsxBtn"].forEach(function (id) {
  sv[id] = document.getElementById("sv" + id);
});

let svRows = [];   // the SV_DAYS x 96 slots used
let svResult = null; // { a, discom, q, months: [{ key, units, savings }], total }

// max is null when IEX is not cheaper than Discom (no purchase). Otherwise same rule as "Max price" in app.js.
function svBuys(r, max) {
  return max !== null && r.price <= max + 1e-9;
}

// The number typed in a box, or null when it is empty or not valid.
function svNum(input) {
  const v = parseFloat(input.value);
  return isFinite(v) && v >= 0 ? v : null;
}

function svMoney(v) {
  if (Math.abs(v) < 0.005) v = 0;
  return v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Savings are shown in crores with two decimals: 31997016.77 -> "3.20 Cr"
function svCrore(v) {
  let t = (v / 1e7).toFixed(2);
  if (t === "-0.00") t = "0.00";
  return t + " Cr";
}

function svRound(v) {
  return Math.round(v * 1e6) / 1e6; // removes floating-point noise like 5.0648100000000005
}

function setSavingsRows(rows) {
  const dates = [];
  rows.forEach(function (r) { if (dates[dates.length - 1] !== r.date) dates.push(r.date); });
  const keep = new Set(dates.slice(0, SV_DAYS));
  svRows = rows.filter(function (r) { return keep.has(r.date); });
  svUpdate();
}

function svUpdate() {
  const R = svNum(sv.R), A = svNum(sv.A), D = svNum(sv.D), ED = svNum(sv.ED), Q = svNum(sv.Q);
  const landed = R !== null && A !== null ? R + A : null;
  const discom = D !== null && ED !== null ? D + D * ED / 100 : null;
  sv.Landed.value = landed === null ? "" : svMoney(landed);
  sv.Discom.value = discom === null ? "" : svMoney(discom);

  svResult = null;
  if (svRows.length && R !== null && A !== null && discom !== null && Q !== null) {
    const max = svRound(R + A) < svRound(discom) ? R : null;
    const months = [];
    let total = 0, slots = 0;
    svRows.forEach(function (r) {
      const key = r.date.slice(0, 7);
      let m = months[months.length - 1];
      if (!m || m.key !== key) months.push(m = { key: key, units: 0, savings: 0 });
      const units = svBuys(r, max) ? Q : 0;
      const s = (discom - svRound(r.price + A)) * units;
      if (svBuys(r, max)) slots++;
      m.units += units;
      m.savings += s;
      total += s;
    });
    svResult = { a: A, discom: svRound(discom), q: Q, max: max, landed: R + A, slots: slots, months: months, total: total };
  }
  sv.Annual.value = svResult ? svCrore(svResult.total) : "";
  sv.PngBtn.disabled = !svResult || svResult.max === null;
  sv.XlsxBtn.disabled = !svResult;
  svDraw();
}

function svDraw() {
  const canvas = sv.Chart;
  const w = canvas.clientWidth || 600;
  const h = Math.round(Math.max(300, Math.min(460, w * 0.38)));
  canvas.style.height = h + "px";
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const fs = Math.round(Math.max(11, Math.min(14, w / 85)));
  ctx.font = fs + "px system-ui, sans-serif";

  if (!svResult) {
    sv.Note.textContent = "";
    ctx.fillStyle = "#6b7488";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const msg = svRows.length ? ["Fill in all the boxes", "to see the plot"] : ["Waiting for the price data…"];
    msg.forEach(function (t, i) { ctx.fillText(t, w / 2, h / 2 + i * (fs + 6)); });
    return;
  }

  if (svResult.max === null) {
    sv.Note.textContent = "IEX Price + Additional Cost (₹" + svMoney(svResult.landed) + "/kWh) is not less than Discom Unit Price + Electricity Duty (₹" +
      svMoney(svResult.discom) + "/kWh), so no power is bought from IEX and there are no savings.";
    ctx.fillStyle = "#6b7488";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No purchase from IEX. No savings.", w / 2, h / 2);
    return;
  }

  sv.Note.textContent = "Total savings: ₹" + svCrore(svResult.total) + " (" +
    svRows[0].dateText + " to " + svRows[svRows.length - 1].dateText +
    "). Units are bought only in the " + svResult.slots.toLocaleString("en-IN") + " slots where the IEX price is ₹" +
    svResult.max + " or less.";

  const months = svResult.months;
  const vals = months.map(function (m) { return Math.abs(m.savings) < 0.005 ? 0 : m.savings; });
  let lo = Math.min.apply(null, vals.concat([0]));
  let hi = Math.max.apply(null, vals.concat([0]));
  if (lo === hi) hi = 1;
  const raw = (hi - lo) / 5;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(function (k) { return k * p; }).filter(function (s) { return s >= raw; })[0] || 10 * p;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;

  const tick = svCrore;

  const pad = { left: w < 520 ? 76 : 90, right: 12, top: 20, bottom: 92 };
  const plotW = w - pad.left - pad.right, plotH = h - pad.top - pad.bottom;
  function yAt(v) { return pad.top + (hi - v) / (hi - lo) * plotH; }

  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0, n = Math.round((hi - lo) / step); i <= n; i++) {
    const v = lo + i * step, y = yAt(v);
    ctx.strokeStyle = Math.abs(v) < step / 1000 ? "#9aa3b5" : "#dfe4ee";
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
    ctx.fillStyle = "#6b7488";
    ctx.fillText(tick(v), pad.left - 8, y);
  }

  const slotW = plotW / months.length, barW = slotW * 0.65;
  months.forEach(function (m, i) {
    const v = vals[i], x = pad.left + i * slotW + (slotW - barW) / 2;
    const y0 = yAt(0), y1 = yAt(v);
    ctx.fillStyle = v < 0 ? "#d6342c" : "#2f6fed";
    ctx.fillRect(x, Math.min(y0, y1), barW, Math.abs(y1 - y0));

    const text = tick(v);
    if (ctx.measureText(text).width <= slotW - 2) {
      ctx.fillStyle = "#1c2333";
      ctx.textAlign = "center";
      ctx.textBaseline = v < 0 ? "top" : "bottom";
      ctx.fillText(text, x + barW / 2, y1 + (v < 0 ? 3 : -3));
    }
    ctx.save();
    ctx.translate(x + barW / 2, pad.top + plotH + 20);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = "#6b7488";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(monthShort(m.key), 0, 0);
    ctx.restore();
  });

  ctx.fillStyle = "#1c2333";
  ctx.font = "bold " + fs + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Month", pad.left + plotW / 2, h - 8);
  ctx.save();
  ctx.translate(fs + 2, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText("Savings (₹)", 0, 0);
  ctx.restore();
}

// ---- Excel file (.xlsx is a zip of XML files; written here directly, so no library is needed) ----

// "2025-10-01" -> Excel's day number
function svSerial(iso) {
  const p = iso.split("-");
  return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000 + 25569;
}

function svSlotText(i) {
  function clock(min) {
    return String(Math.floor(min / 60)).padStart(2, "0") + "." + String(min % 60).padStart(2, "0");
  }
  return clock(i * 15) + "-" + clock(i * 15 + 15);
}

function svSheets(res) {
  // Cell styles (see styles.xml below): 1 header, 2 date, 3 0.0000, 4 #,##0.00, 5 month, 6 bold, 7 bold #,##0.00
  function text(ref, t, s) {
    return '<c r="' + ref + '" t="inlineStr"' + (s ? ' s="' + s + '"' : "") + "><is><t>" + t + "</t></is></c>";
  }
  function num(ref, v, s, f) {
    return '<c r="' + ref + '" s="' + s + '">' + (f ? "<f>" + f + "</f>" : "") + "<v>" + v + "</v></c>";
  }
  function sheet(headers, widths, body) {
    const L = "ABCDEF";
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      widths.map(function (x, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + x + '" customWidth="1"/>'; }).join("") +
      '</cols><sheetData><row r="1">' +
      headers.map(function (t, i) { return text(L[i] + "1", t, 1); }).join("") +
      "</row>" + body + "</sheetData></worksheet>";
  }

  const daily = svRows.map(function (r, k) {
    const n = k + 2, landed = svRound(r.price + res.a);
    return '<row r="' + n + '">' + num("A" + n, svSerial(r.date), 2) + text("B" + n, svSlotText(r.slotIndex)) +
      num("C" + n, svBuys(r, res.max) ? res.q : 0, 4) + num("D" + n, landed, 3) + num("E" + n, res.discom, 3) +
      num("F" + n, (res.discom - landed) * (svBuys(r, res.max) ? res.q : 0), 4, "(E" + n + "-D" + n + ")*C" + n) + "</row>";
  }).join("");

  const last = svRows.length + 1;
  function sumifs(col, n) {
    return "SUMIFS(Daily!$" + col + "$2:$" + col + "$" + last + ",Daily!$A$2:$A$" + last + ',"&gt;="&amp;A' + n +
      ",Daily!$A$2:$A$" + last + ',"&lt;"&amp;EDATE(A' + n + ",1))";
  }
  let monthly = res.months.map(function (m, k) {
    const n = k + 2;
    return '<row r="' + n + '">' + num("A" + n, svSerial(m.key + "-01"), 5) +
      num("B" + n, m.units, 4, sumifs("C", n)) + num("C" + n, m.savings, 4, sumifs("F", n)) + "</row>";
  }).join("");
  const t = res.months.length + 2;
  monthly += '<row r="' + t + '">' + text("A" + t, "Total", 6) +
    num("B" + t, res.q * res.slots, 7, "SUM(B2:B" + (t - 1) + ")") +
    num("C" + t, res.total, 7, "SUM(C2:C" + (t - 1) + ")") + "</row>";

  return [
    sheet(["Date", "Time Slot", "IEX Purchased Units (kWh)", "Total Landed Cost (₹/kWh)", "Discom Unit Cost (₹/kWh)", "Savings (₹)"],
      [13, 14, 27, 29, 29, 17], daily),
    sheet(["Month", "Units Purchased (kWh)", "Savings (₹)"], [13, 25, 20], monthly)
  ];
}

const SV_CRC = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

async function svZip(files) {
  const enc = new TextEncoder();
  const parts = [], dir = [];
  let offset = 0, dirSize = 0;
  for (const file of files) {
    const name = enc.encode(file[0]), raw = enc.encode(file[1]);
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < raw.length; i++) crc = SV_CRC[(crc ^ raw[i]) & 255] ^ (crc >>> 8);
    crc = (crc ^ 0xFFFFFFFF) >>> 0;
    let data = raw, method = 0;
    try { // compress when the browser can; otherwise store as is
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
      method = 8;
    } catch (e) {}

    const head = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [8, method, 2], [12, 0x21, 2], [14, crc, 4], [18, data.length, 4], [22, raw.length, 4], [26, name.length, 2]]
      .forEach(function (x) { head["setUint" + x[2] * 8](x[0], x[1], true); });
    parts.push(head.buffer, name, data);

    const cen = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [10, method, 2], [14, 0x21, 2], [16, crc, 4], [20, data.length, 4], [24, raw.length, 4], [28, name.length, 2], [42, offset, 4]]
      .forEach(function (x) { cen["setUint" + x[2] * 8](x[0], x[1], true); });
    dir.push(cen.buffer, name);
    offset += 30 + name.length + data.length;
    dirSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, dirSize, 4], [16, offset, 4]]
    .forEach(function (x) { end["setUint" + x[2] * 8](x[0], x[1], true); });
  return new Blob(parts.concat(dir, [end.buffer]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function svWorkbook(res) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const P = "http://schemas.openxmlformats.org/package/2006/relationships";
  const C = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const sheets = svSheets(res);
  return svZip([
    ["[Content_Types].xml", X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + C + 'sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="' + C + 'styles+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + C + 'worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="' + C + 'worksheet+xml"/></Types>'],
    ["_rels/.rels", X + '<Relationships xmlns="' + P + '"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml", X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + R + '"><sheets>' +
      '<sheet name="Daily" sheetId="1" r:id="rId1"/><sheet name="Monthly" sheetId="2" r:id="rId2"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>'],
    ["xl/_rels/workbook.xml.rels", X + '<Relationships xmlns="' + P + '">' +
      '<Relationship Id="rId1" Type="' + R + '/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="' + R + '/worksheet" Target="worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId3" Type="' + R + '/styles" Target="styles.xml"/></Relationships>'],
    ["xl/styles.xml", X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="4"><numFmt numFmtId="164" formatCode="dd-mm-yyyy"/><numFmt numFmtId="165" formatCode="0.0000"/><numFmt numFmtId="166" formatCode="#,##0.00"/><numFmt numFmtId="167" formatCode="mmm yyyy"/></numFmts>' +
      '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A2552"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf/>' +
      '<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="166" applyNumberFormat="1"/><xf numFmtId="167" applyNumberFormat="1"/>' +
      '<xf fontId="2" applyFont="1"/><xf numFmtId="166" fontId="2" applyNumberFormat="1" applyFont="1"/>' +
      "</cellXfs></styleSheet>"],
    ["xl/worksheets/sheet1.xml", sheets[0]],
    ["xl/worksheets/sheet2.xml", sheets[1]]
  ]);
}

// ---- Events ----

["R", "A", "D", "ED", "Q"].forEach(function (id) {
  sv[id].addEventListener("input", svUpdate);
});

sv.PngBtn.addEventListener("click", function () {
  if (svResult) savePng(sv.Chart, "monthly-savings-plot.png", "Monthly Savings Plot");
});

sv.XlsxBtn.addEventListener("click", function () {
  if (!svResult) return;
  sv.XlsxBtn.disabled = true;
  svWorkbook(svResult)
    .then(function (blob) { saveFile(blob, "savings-daily-and-monthly.xlsx"); })
    .catch(function (e) { alert("Could not create the Excel file: " + e.message); })
    .finally(function () { sv.XlsxBtn.disabled = !svResult; });
});

if (window.ResizeObserver) {
  let lastSvW = 0;
  new ResizeObserver(function () {
    const w = sv.Chart.clientWidth;
    if (w !== lastSvW) { lastSvW = w; svDraw(); }
  }).observe(sv.Chart);
} else {
  window.addEventListener("resize", svDraw);
}

svDraw();
