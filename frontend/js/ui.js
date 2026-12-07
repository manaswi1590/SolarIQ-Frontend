// Small shared helpers + HTML building blocks (Panel, Tile, Chip).
// Every function that builds HTML returns a string; pages put it in innerHTML.
function $(selector, root) {
  if (!root) { root = document; }
  return root.querySelector(selector);
}

// All matching elements as a plain array (so we can use a normal for loop).
function $$(selector, root) {
  if (!root) { root = document; }
  let found = root.querySelectorAll(selector);
  let list = [];
  for (let i = 0; i < found.length; i++) { list.push(found[i]); }
  return list;
}

// Escape text typed by the user (plant names, notes, CSV cells) before it goes into innerHTML.
function esc(value) {
  let s = String(value === undefined || value === null ? "" : value);
  let result = "";
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (c === "&") { result += "&amp;"; }
    else if (c === "<") { result += "&lt;"; }
    else if (c === ">") { result += "&gt;"; }
    else if (c === '"') { result += "&quot;"; }
    else if (c === "'") { result += "&#39;"; }
    else { result += c; }
  }
  return result;
}

function fmt(v, d) {
  if (d === undefined) { d = 0; }
  return Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
}
function signed(v) { return (v >= 0 ? "+" : "-") + fmt(Math.abs(v)); }
let COLORS = { gen: "#6fa21d", pred: "#1f2421", house: "#6f9fbf", school: "#e2a63b", hospital: "#d2584c", demand: "#262826" };

function panel(title, action, body, className) {
  if (!className) { className = ""; }
  let heading = "";
  if (title || action) {
    heading = '<div class="panel-heading">' + (title ? "<h3>" + title + "</h3>" : "") + (action || "") + "</div>";
  }
  return '<section class="panel ' + className + '">' + heading + body + "</section>";
}

// 'o' is an object (call by reference); we only read its fields.
function tile(o) {
  let tone = o.tone || "";
  return '<div class="tile ' + tone + '">' +
    '<div class="k"><span>' + o.label + "</span>" + (o.iconName ? '<span class="tile-icon">' + icon(o.iconName, 15) + "</span>" : "") + "</div>" +
    '<div class="v">' + o.value + (o.unit ? "<small>" + o.unit + "</small>" : "") + "</div>" +
    (o.note ? '<div class="n">' + o.note + "</div>" : "") +
    "</div>";
}

function chip(tone, content) {
  return '<span class="chip ' + (tone || "") + '">' + content + "</span>";
}

// Shared empty state used when no real plant records have been configured.
// It keeps navigation and the rest of the application available without
// presenting fabricated measurements as if they were live data.
function hasLivePlantData(plant) {
  return !!(plant && state.model[plant.id] && Array.isArray(state.model[plant.id].day) && state.model[plant.id].day.length > 0);
}

function renderNoPlantState(root, title, description) {
  let content = "";
  if (title === "Dashboard") {
    content = '<div class="grid cols-4">' +
      tile({ iconName: "sun", label: "Solar generation", value: "—", unit: "kW", note: "Waiting for real readings" }) +
      tile({ iconName: "activity", label: "Consumer demand", value: "—", unit: "kW", note: "No demand data received" }) +
      tile({ iconName: "scale", label: "Supply-demand balance", value: "—", note: "Requires live data" }) +
      tile({ iconName: "factory", label: "Registered plants", value: state.plants.length, note: "Plant profiles" }) +
      '</div>' +
      '<div class="grid cols-main">' +
      panel("Generation vs demand", "", '<div class="chart-wrap tall" style="display:grid;place-items:center"><p class="muted">Chart will populate when real time-series data is available.</p></div>') +
      panel("Plant overview", "", '<p class="muted">No live plant readings available yet. Register a plant to begin configuration.</p>') +
      '</div>' + panel("Notifications", "", '<p class="muted">No live alerts received.</p>');
  } else if (title === "Forecasting & Generation Analysis") {
    content = '<div class="grid cols-4">' +
      tile({ iconName: "sun", label: "Generation today", value: "—", unit: "kWh" }) +
      tile({ iconName: "target", label: "MAE", value: "—", unit: "kW" }) +
      tile({ iconName: "sigma", label: "RMSE", value: "—", unit: "kW" }) +
      tile({ iconName: "gauge", label: "R²", value: "—" }) +
      '</div>' + panel("Actual vs predicted generation", "", '<div class="chart-wrap tall" style="display:grid;place-items:center"><p class="muted">Waiting for actual and Random Forest prediction rows from the API.</p></div>') +
      '<div class="grid cols-main">' + panel("Model comparison", "", '<p class="muted">Model metrics will appear when the API returns them.</p>') + panel("Next 4 intervals", "", '<p class="muted">No forecast intervals received.</p>') + '</div>';
  } else if (title === "Plant Health & Predictive Maintenance") {
    content = '<div class="grid cols-4">' +
      tile({ iconName: "cpu", label: "Inverters", value: "—" }) + tile({ iconName: "triangle-alert", label: "Abnormal now", value: "—" }) +
      tile({ iconName: "scan-search", label: "Energy lost today", value: "—", unit: "kWh" }) + tile({ iconName: "circle-check", label: "Open alerts", value: "—" }) +
      '</div><div class="grid cols-main">' + panel("Expected vs actual output", "", '<div class="chart-wrap" style="display:grid;place-items:center"><p class="muted">Inverter telemetry has not been connected.</p></div>') +
      panel("Maintenance alerts", "", '<p class="muted">No live alerts received.</p>') + '</div>' +
      panel("Inverter performance", "", '<p class="muted">Inverter readings will appear when telemetry is available.</p>') +
      panel("Inspection records", "", '<p class="muted">No inspection records have been added.</p>');
  } else if (title === "Energy Optimization") {
    content = '<div class="grid cols-4">' + tile({ iconName: "sun", label: "Solar generation", value: "—", unit: "kW" }) +
      tile({ iconName: "building-2", label: "Consumer demand", value: "—", unit: "kW" }) + tile({ iconName: "activity", label: "Demand forecast", value: "—", unit: "kW" }) +
      tile({ iconName: "gauge", label: "Supply-demand balance", value: "—" }) + '</div>' +
      '<div class="grid cols-main">' + panel("Consumer demand", "", '<p class="muted">Real consumer-demand data is required for this analysis.</p>') +
      panel("Detected conditions & recommendations", "", '<p class="muted">Recommendations will be generated only after real generation and demand data are available.</p>') + '</div>' +
      panel("Generation vs demand", "", '<div class="chart-wrap tall" style="display:grid;place-items:center"><p class="muted">No time-series data received.</p></div>') +
      panel("Case comparison", "", '<p class="muted">Scenario comparisons are unavailable until demand data is connected.</p>');
  } else {
    content = '<div class="grid cols-4">' + tile({ iconName: "sun", label: "Total generation", value: "—", unit: "kWh" }) +
      tile({ iconName: "activity", label: "Total demand", value: "—", unit: "kWh" }) + tile({ iconName: "trending-up", label: "Peak generation", value: "—" }) +
      tile({ iconName: "trending-up", label: "Peak demand", value: "—" }) + '</div>' +
      panel("Interactive analysis", "", '<div class="chart-wrap tall" style="display:grid;place-items:center"><p class="muted">Connect the API or upload a real CSV dataset to populate analysis.</p></div>') +
      panel("Data source", "", '<p class="muted">No fabricated rows are loaded. CSV upload and export controls become available when a plant dataset is supplied.</p>');
  }
  root.innerHTML = '<div class="page-content">' +
    '<div class="page-title"><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div>' +
    '<div class="panel" style="padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;gap:10px">' +
      '<span class="status-dot" style="background:#d69b35"></span><span class="muted small">' + esc(apiConnection.message || "No live data connected") + '</span>' +
      '<span style="margin-left:auto"><button class="button button-outline button-small" id="empty-refresh">Retry connection</button></span>' +
    '</div>' + content +
    '<section class="panel" style="margin-top:16px"><p class="muted small" style="margin-bottom:10px">' + esc(description) + '</p><button class="button button-primary" id="empty-add-plant">' + icon("plus", 15) + ' Register a plant</button></section>' +
    '</div>';
  let add = $("#empty-add-plant", root);
  if (add) { add.addEventListener("click", () => navigate("/plants/new")); }
  let refresh = $("#empty-refresh", root);
  if (refresh) { refresh.addEventListener("click", () => { if (typeof loadForecasts === "function") { loadForecasts(); } }); }
}
