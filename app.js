// Analysis page: choose Max / Exact price, submit, see the counts and graph, download the matching slots as CSV.
// Also loads the data and describes it on the Yearly Data page.

let allRows = [];
let filtered = [];
let applied = null; // { type: "max" | "exact", value: number } once Submit is pressed

const el = {
  form: document.getElementById("filterForm"),
  type: document.getElementById("filterType"),
  value: document.getElementById("priceValue"),
  clear: document.getElementById("clearBtn"),
  download: document.getElementById("downloadBtn"),
  downloadRow: document.getElementById("downloadRow"),
  hint: document.getElementById("analysisHint"),
  chartCard: document.getElementById("resultChartCard"),
  total: document.getElementById("totalRows"),
  match: document.getElementById("matchRows"),
  percent: document.getElementById("matchPercentage"),
  percentLabel: document.getElementById("percentLabel"),
  status: document.getElementById("status")
};

function showStatus(text, type) {
  el.status.textContent = text;
  el.status.className = "message " + type;
  el.status.hidden = !text;
}

function appliedText() {
  return (applied.type === "max" ? "Max price ₹" : "Exact price ₹") + applied.value;
}

// "Percentage of ₹4": shows the value typed in the Price box, updating as the person types.
function updatePercentLabel() {
  const text = el.value.value.trim();
  el.percentLabel.textContent = text === "" ? "Percentage" : "Resulted Percentage for ₹" + text;
}

function applyFilter() {
  const value = parseFloat(el.value.value);
  if (isNaN(value) || value < 0) {
    showStatus("Please enter a valid price.", "error");
    return;
  }
  showStatus("", "");

  const type = el.type.value;
  applied = { type: type, value: value };

  // Max price: a slot counts when its price is less than or equal to the value, compared exactly
  // (so 4.003 is NOT counted for "Max 4", same as Excel's <=4).
  // Exact price: compared with 2 decimals, so "4" finds every slot at 4.00 even if the stored value is 4.0012.
  const target = Math.round(value * 100);
  filtered = allRows.filter(function (r) {
    if (type === "exact") return Math.round(r.price * 100) === target;
    return r.price <= value + 1e-9; // 1e-9 only protects against tiny floating-point errors
  });

  render();
}

function clearFilter() {
  applied = null;
  el.value.value = "";
  el.type.value = "max"; // Max price is the default
  updatePercentLabel();
  filtered = allRows;
  showStatus("", "");
  render();
}

function render() {
  // Counts and percentage (resulted slots as a share of total slots)
  const percentage = allRows.length === 0 ? 0 : (filtered.length / allRows.length) * 100;
  el.total.textContent = allRows.length.toLocaleString("en-IN");
  el.match.textContent = filtered.length.toLocaleString("en-IN");
  el.percent.textContent = percentage.toFixed(2);

  // The graph and the download button only appear once a price has been submitted.
  el.chartCard.hidden = !applied;
  el.downloadRow.hidden = !applied;
  el.hint.hidden = !!applied;
  document.querySelectorAll(".after-submit").forEach(function (s) { s.hidden = !applied; }); // counts show after Submit
  el.download.disabled = !applied || filtered.length === 0;

  if (applied) {
    setChartCaption(appliedText());
    updateChart(filtered); // redraw the graph from the filtered data
  }
}

// Download every resulted slot as a CSV file, with the name of the day next to each date.
function downloadCsv() {
  if (!applied || filtered.length === 0) return;

  const lines = ["Date,Day,Time duration,Price (INR)"];
  filtered.forEach(function (r) {
    lines.push(r.date + "," + r.day + ',"' + slotLabel(r.slotIndex) + '",' + r.price.toFixed(2));
  });

  saveCsv(lines, "electricity-prices-" + applied.type + "-" + applied.value + ".csv");
}

el.form.addEventListener("submit", function (e) {
  e.preventDefault();
  applyFilter();
});
el.value.addEventListener("input", updatePercentLabel);
el.clear.addEventListener("click", clearFilter);
el.download.addEventListener("click", downloadCsv);

// Start
render();
showStatus("Loading data…", "");

loadAllData().then(function (result) {
  allRows = result.rows;
  filtered = allRows;
  drawRateChart(allRows); // Yearly Data graph (always uses all data)
  setSavingsRows(allRows); // Savings page: monthly plot and Excel file

  if (allRows.length > 0) { // describe the data that was actually loaded
    const days = allRows.length / 96;
    document.getElementById("subtitle").textContent =
      "15-minute slots from " + allRows[0].dateText + " to " + allRows[allRows.length - 1].dateText +
      " (" + Math.round(days).toLocaleString("en-IN") + " days). Price in ₹ per unit.";
    document.getElementById("description").textContent =
      "Prices are tracked in 15-minute slots: 96 per day and " + allRows.length.toLocaleString("en-IN") + " in total.";
  }

  if (allRows.length === 0) {
    showStatus(
      "No data could be loaded from the data folder. If you opened index.html by double-clicking it, " +
      "the browser blocks file loading. Run a local server (e.g. python -m http.server) or upload the site to a host.",
      "error"
    );
  } else if (result.missing.length) {
    showStatus("Could not load: " + result.missing.join(", "), "error");
  } else {
    showStatus("", "");
  }
  render();
});