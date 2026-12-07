// Energy Optimization & Management
// Solar supply comes from the Random Forest API. Consumer demand is estimated
// from the peak kW and units entered in Plant Management.
// Demand profiles are planning assumptions, not ML predictions or meter readings.

const OPT_SCENARIOS = [
  { id: "normal", name: "Normal day", short: "Normal operating pattern", note: "Usual household, school and hospital demand." },
  { id: "hospital", name: "Case 1 · Hospital surge", short: "Higher hospital demand", note: "Hospital demand is increased by 30% for surge planning." },
  { id: "school", name: "Case 2 · School holiday", short: "Reduced school demand", note: "School demand is reduced to 12% of its normal active-day level." },
  { id: "combined", name: "Case 3 · Combined", short: "Hospital surge + school holiday", note: "Hospital surge and school holiday occur on the same day." }
];

const OPT_TYPES = ["house", "school", "hospital"];
const OPT_LABELS = { house: "Houses", school: "School", hospital: "Hospital" };

let optimizationState = {
  scenario: "normal",
  minutes: 0,
  date: "",
  prediction: null,
  predictionError: "",
  loading: false,
  cache: {},               // "plantId|minutes" -> API result, so revisiting a time is instant
  requestId: 0             // lets us ignore a slow reply for a time the user has left
};

function initOptimization() {
  const now = new Date();
  optimizationState.scenario = "normal";
  optimizationState.minutes = now.getHours() * 60 + Math.floor(now.getMinutes() / 15) * 15;
  optimizationState.date = optToday();
  optimizationState.prediction = null;
  optimizationState.predictionError = "";
  optimizationState.loading = false;
  optimizationState.cache = {};
  loadOptimizationPrediction();
}

function optToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function optFormatTime(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" +
    String(minutes % 60).padStart(2, "0");
}

function optNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function optConsumers(plant) {
  const totals = { house: 0, school: 0, hospital: 0 };
  const counts = { house: 0, school: 0, hospital: 0 };
  const list = plant && Array.isArray(plant.consumers) ? plant.consumers : [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (totals[c.type] === undefined) continue;
    totals[c.type] += Math.max(0, optNumber(c.peakKw)) * Math.max(1, optNumber(c.units) || 1);
    counts[c.type] += 1;
  }
  return { totals: totals, counts: counts, total: totals.house + totals.school + totals.hospital };
}

function optDemandFactor(type, minutes, date, scenario) {
  const hour = minutes / 60;
  let factor = 0;

  if (type === "house") {
    if (hour >= 5 && hour < 9) factor = 0.78;
    else if (hour >= 9 && hour < 16) factor = 0.48;
    else if (hour >= 16 && hour < 22) factor = 0.92;
    else factor = 0.58;
  } else if (type === "school") {
    const day = new Date(date + "T12:00:00").getDay();
    const weekday = day >= 1 && day <= 5;
    factor = weekday && hour >= 8 && hour < 16 ? 0.88 : 0.12;
    if (scenario === "school" || scenario === "combined") factor = Math.min(factor, 0.12);
  } else {
    factor = hour >= 7 && hour < 22 ? 0.78 : 0.88;
    if (scenario === "hospital" || scenario === "combined") factor *= 1.30;
  }

  return factor;
}

function optDemandBreakdown(plant, scenario, minutes, date) {
  const consumers = optConsumers(plant);
  const result = {};
  let total = 0;
  for (let i = 0; i < OPT_TYPES.length; i++) {
    const type = OPT_TYPES[i];
    const factor = optDemandFactor(type, minutes, date, scenario);
    const demand = consumers.totals[type] * factor;
    result[type] = { peak: consumers.totals[type], factor: factor, demand: demand, count: consumers.counts[type] };
    total += demand;
  }
  result.total = total;
  result.peakTotal = consumers.total;
  return result;
}

function optPredictionValue() {
  if (!optimizationState.prediction) return null;
  // Solar dataset AC_POWER is recorded in watts; consumer peak loads are entered in kW.
  const value = Number(optimizationState.prediction.predicted_ac_power);
  return Number.isFinite(value) ? Math.max(0, value / 1000) : null;
}

// Load the ML forecast for the time currently chosen on the slider.
// The API goes to the dataset for that clock time and runs the model on it.
async function loadOptimizationPrediction() {
  const plant = getSelectedPlant();
  if (!plant || typeof getBackendPlantId !== "function" || !getBackendPlantId(plant)) {
    optimizationState.prediction = null;
    optimizationState.loading = false;
    optimizationState.predictionError = "This plant is not connected to a trained ML model.";
    return;
  }
  const key = String(plant.id);
  const minutes = optimizationState.minutes;
  const cacheKey = key + "|" + minutes;
  const requestId = ++optimizationState.requestId;
  const stillCurrent = function () {
    const p = getSelectedPlant();
    return requestId === optimizationState.requestId && p && String(p.id) === key;
  };
  const refresh = function () {
    if (typeof renderApp === "function" && location.hash.indexOf("/optimization") >= 0 && stillCurrent()) renderApp();
  };

  optimizationState.predictionError = "";
  if (optimizationState.cache[cacheKey]) {
    optimizationState.prediction = optimizationState.cache[cacheKey];
    optimizationState.loading = false;
    refresh();
    return;
  }

  // Do not leave the previous time's prediction visible while this request runs.
  optimizationState.prediction = null;
  optimizationState.loading = true;
  refresh();
  try {
    const result = await getPredictionAtTime(plant, minutes);
    if (!stillCurrent()) return;
    optimizationState.cache[cacheKey] = result;
    optimizationState.prediction = result;
    optimizationState.predictionError = "";
  } catch (error) {
    if (!stillCurrent()) return;
    optimizationState.prediction = null;
    optimizationState.predictionError = error.message || "ML forecast unavailable.";
  }
  optimizationState.loading = false;
  refresh();
}

// Small panel showing what the dataset/ML says around the chosen time.
function optForecastDetail(minutes) {
  const p = optimizationState.prediction;
  if (!p) return "";
  const kw = function (w) { return w === null || w === undefined ? "—" : (Math.max(0, Number(w))).toFixed(1) + " kW"; };
  const hhmm = function (iso) { return String(iso).slice(11, 16); };
  const forecastTime = p.forecast_timestamp ? hhmm(p.forecast_timestamp) : optFormatTime(minutes);
  const selected = '<div class="opt-slot selected"><span>' + forecastTime + ' forecast</span><strong>' +
    kw(p.predicted_ac_power) + '</strong><small>' + (p.actual_ac_power === null || p.actual_ac_power === undefined ? "no actual reading" : "dataset actual " + kw(p.actual_ac_power)) + '</small></div>';
  return '<div class="opt-slots">' + selected + '</div>' +
    '<p class="opt-note">Historical dataset day <b>' + esc(p.dataset_date || "—") + '</b>. The model uses the 97 readings ending 15 minutes before the forecast time. Dataset actual = recorded AC power at the forecast time, shown for comparison only.</p>';
}

function optSvgBars(demand, supply) {
  const types = ["house", "school", "hospital"];
  const colors = { house: "#6d9fca", school: "#e4b34f", hospital: "#d97870" };
  const max = Math.max(1, demand.total, supply || 0);
  const width = 520;
  const baseY = 118;
  let bars = "";
  for (let i = 0; i < types.length; i++) {
    const type = types[i];
    const value = demand[type].demand;
    const h = value / max * 88;
    const x = 36 + i * 166;
    bars += '<rect x="' + x + '" y="' + (baseY - h) + '" width="82" height="' + h + '" rx="5" fill="' + colors[type] + '"/>' +
      '<text x="' + (x + 41) + '" y="139" text-anchor="middle" font-size="11" fill="currentColor">' + OPT_LABELS[type] + '</text>' +
      '<text x="' + (x + 41) + '" y="' + Math.max(12, baseY - h - 7) + '" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">' + value.toFixed(1) + '</text>';
  }
  const supplyY = supply === null ? null : baseY - supply / max * 88;
  const supplyLine = supplyY === null ? "" :
    '<line x1="18" y1="' + supplyY + '" x2="500" y2="' + supplyY + '" stroke="#5c963b" stroke-width="2" stroke-dasharray="6 4"/>' +
    '<text x="500" y="' + Math.max(11, supplyY - 5) + '" text-anchor="end" font-size="10" fill="#47772f">ML supply ' + supply.toFixed(1) + ' kW</text>';
  return '<svg viewBox="0 0 ' + width + ' 150" role="img" aria-label="Estimated demand by consumer type and ML supply forecast" style="width:100%;height:auto;display:block">' +
    '<line x1="18" y1="' + baseY + '" x2="502" y2="' + baseY + '" stroke="currentColor" opacity=".25"/>' +
    supplyLine + bars + '</svg>';
}

function renderOptimization(root) {
  const plant = getSelectedPlant();
  if (!plant) return renderNoPlantState(root);
  const consumers = optConsumers(plant);
  const scenario = optimizationState.scenario;
  const selectedScenario = OPT_SCENARIOS.find(function (item) { return item.id === scenario; }) || OPT_SCENARIOS[0];
  const minutes = optimizationState.minutes;
  const date = optimizationState.date || optToday();
  const demand = optDemandBreakdown(plant, scenario, minutes, date);
  const supply = optPredictionValue();
  const balance = supply === null ? null : supply - demand.total;
  const supplyLabel = optimizationState.loading ? "Loading…" : supply === null ? "Not available" : supply.toFixed(1) + " kW";
  const demandLabel = demand.total.toFixed(1) + " kW";
  const balanceLabel = balance === null ? "Not available" : Math.abs(balance).toFixed(1) + " kW " + (balance >= 0 ? "surplus" : "deficit");
  const scenarioButtons = OPT_SCENARIOS.map(function (item) {
    return '<button type="button" class="opt-scenario ' + (item.id === scenario ? "active" : "") + '" data-opt-scenario="' + item.id + '">' +
      '<b>' + esc(item.name) + '</b><small>' + esc(item.short) + '</small></button>';
  }).join("");
  const consumerCards = OPT_TYPES.map(function (type) {
    return '<div class="opt-consumer"><div><span class="opt-dot ' + type + '"></span><b>' + OPT_LABELS[type] + '</b></div>' +
      '<strong>' + demand[type].demand.toFixed(1) + ' <small>kW</small></strong>' +
      '<small>' + demand[type].peak.toFixed(1) + ' kW peak · ' + demand[type].count + ' entries · ' + Math.round(demand[type].factor * 100) + '% profile</small></div>';
  }).join("");
  const timeValue = optFormatTime(minutes);
  const predictionNote = optimizationState.loading
    ? "Running the Random Forest forecast…"
    : optimizationState.prediction
      ? "Random Forest · historical dataset · forecast time " + (optimizationState.prediction.forecast_timestamp || "not supplied")
      : optimizationState.predictionError || "No ML forecast returned.";
  const demandMessage = consumers.total > 0
    ? "Demand is estimated from consumer peak kW × units, adjusted by the selected time profile."
    : "No connected consumers are configured. Add Houses, Schools and Hospitals in Plant Management to calculate demand.";
  const balanceClass = balance === null ? "" : balance >= 0 ? "surplus" : "deficit";


  root.innerHTML = '<div class="page-content opt-page">' +
    '<style>' +
      '.opt-page .opt-scenarios{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.opt-page .opt-scenario{border:1px solid var(--border,#e5e9e3);border-radius:9px;padding:12px;text-align:left;background:var(--surface,#fff);color:inherit;cursor:pointer;min-height:70px}.opt-page .opt-scenario.active{border:2px solid var(--primary,#5b8d43);background:var(--surface-soft,#f2f7ee)}.opt-page .opt-scenario small,.opt-page .opt-consumer small{display:block;color:var(--muted,#718078);font-size:11px;margin-top:5px}.opt-page .opt-time-row{display:flex;align-items:center;gap:12px}.opt-page .opt-time-row input{flex:1}.opt-page .opt-time-value{font-size:19px;font-weight:800;min-width:58px}.opt-page .opt-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.opt-page .opt-metric,.opt-page .opt-consumer{border:1px solid var(--border,#e5e9e3);border-radius:10px;padding:13px;background:var(--surface,#fff)}.opt-page .opt-metric span{display:block;color:var(--muted,#718078);font-size:12px}.opt-page .opt-metric strong{display:block;font-size:24px;margin:7px 0 2px}.opt-page .opt-metric small{color:var(--muted,#718078)}.opt-page .opt-metric.balance{background:#fff8f5}.opt-page .opt-metric.balance.surplus{background:#f3f8f0}.opt-page .opt-consumers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.opt-page .opt-consumer strong{display:block;font-size:23px;margin:10px 0 4px}.opt-page .opt-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px}.opt-page .opt-dot.house{background:#6d9fca}.opt-page .opt-dot.school{background:#e4b34f}.opt-page .opt-dot.hospital{background:#d97870}.opt-page .opt-charts{display:grid;grid-template-columns:1fr 1fr;gap:14px}.opt-page .opt-note{font-size:12px;color:var(--muted,#718078);line-height:1.55}.opt-page .opt-tag{display:inline-block;border-radius:20px;padding:4px 8px;font-size:11px;background:#edf5e9;color:#426b37}.opt-page .opt-warning{padding:10px 12px;border-radius:8px;background:#fff7e8;color:#76551d;font-size:12px;line-height:1.5}.opt-page .opt-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.opt-page .opt-chart-panel{min-width:0}.opt-page .opt-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:10px}.opt-page .opt-slot{border:1px solid var(--border,#e5e9e3);border-radius:8px;padding:9px 10px;background:var(--surface,#fff)}.opt-page .opt-slot.selected{border:2px solid var(--primary,#5b8d43);background:var(--surface-soft,#f2f7ee)}.opt-page .opt-slot span{display:block;font-size:11px;color:var(--muted,#718078)}.opt-page .opt-slot strong{display:block;font-size:18px;margin:3px 0}.opt-page .opt-slot small{display:block;font-size:11px;color:var(--muted,#718078)}@media(max-width:850px){.opt-page .opt-scenarios{grid-template-columns:repeat(2,minmax(0,1fr))}.opt-page .opt-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.opt-page .opt-charts{grid-template-columns:1fr}}@media(max-width:560px){.opt-page .opt-consumers{grid-template-columns:1fr}.opt-page .opt-time-row{flex-wrap:wrap}}' +
    '</style>' +
    '<div class="page-title"><h1>Energy Optimization</h1><p>Plan solar supply against house, school and hospital demand for ' + esc(plant.name) + '.</p></div>' +

    '<section class="panel"><div class="panel-head"><div><h2>Day scenarios</h2><p class="muted small">Choose a planning case and demand date. Solar prediction uses the latest historical dataset day.</p></div><span class="opt-tag">Selected: ' + esc(selectedScenario.name) + '</span></div>' +
      '<div class="opt-scenarios">' + scenarioButtons + '</div>' +
      '<p class="opt-note" style="margin-top:10px">' + esc(selectedScenario.note) + '</p>' +
      '<div class="opt-time-row" style="margin-top:12px"><label for="opt-date">Demand date</label><input id="opt-date" type="date" value="' + esc(date) + '" style="max-width:160px"><label for="opt-time">Forecast time</label><input id="opt-time" type="range" min="0" max="1425" step="15" value="' + minutes + '"><strong class="opt-time-value" id="opt-time-value">' + timeValue + '</strong><button type="button" class="button button-outline button-small" id="opt-now">Now</button></div>' +
    '</section>' +

    '<section class="opt-metrics">' +
      '<div class="opt-metric"><span>Solar generation · ML forecast @ ' + timeValue + '</span><strong>' + supplyLabel + '</strong><small>' + (optimizationState.loading ? "Running prediction…" : supply === null ? "Unavailable" : "Random Forest forecast for " + timeValue) + '</small></div>' +
      '<div class="opt-metric"><span>Total consumer demand</span><strong>' + demandLabel + '</strong><small>Estimated from registered consumer loads</small></div>' +
      '<div class="opt-metric"><span>Demand forecast</span><strong>' + demandLabel + '</strong><small>For ' + timeValue + ' · scenario-adjusted</small></div>' +
      '<div class="opt-metric balance ' + balanceClass + '"><span>Supply-demand balance</span><strong>' + balanceLabel + '</strong><small>' + (balance === null ? "Needs an ML forecast" : balance >= 0 ? "Estimated supply exceeds demand" : "Estimated demand exceeds supply") + '</small></div>' +
    '</section>' +

    '<section class="panel"><div class="panel-head"><div><h2>Consumer demand</h2><p class="muted small">Demand split at ' + timeValue + '</p></div></div>' +
      '<div class="opt-consumers">' + consumerCards + '</div><p class="opt-note" style="margin-top:10px">' + esc(demandMessage) + '</p></section>' +

    '<div class="opt-charts">' +
      '<section class="panel opt-chart-panel"><h2>Generation vs demand</h2><p class="muted small">One ML forecast point compared with scenario-based consumer demand.</p>' +
        optSvgBars(demand, supply) +
        '<p class="opt-note">' + esc(predictionNote) + '</p>' + optForecastDetail(minutes) + '</section>' +
      '<section class="panel opt-chart-panel"><h2>Predicted conditions</h2><div class="cond"><span class="note-icon ok">' + icon("sun", 15) + '</span><div><b>Solar generation</b><small>' + esc(supplyLabel) + ' · Random Forest</small></div></div>' +
        '<div class="cond"><span class="note-icon info">' + icon("users", 15) + '</span><div><b>Consumer demand</b><small>' + esc(demandLabel) + ' · time-profile estimate</small></div></div>' +
        '<div class="cond"><span class="note-icon ' + (balance !== null && balance < 0 ? "warn" : "ok") + '">' + icon(balance !== null && balance < 0 ? "alert-triangle" : "activity", 15) + '</span><div><b>' + (balance !== null && balance < 0 ? "Potential deficit" : "Supply position") + '</b><small>' + esc(balanceLabel) + '</small></div></div>' +
        '<p class="opt-note">The ML model forecasts plant AC power only. Consumer demand is calculated from the peak kW and unit counts entered in Plant Management; it is not an ML demand forecast.</p>' +
      '</section>' +
    '</div>' +

    '<section class="panel"><div class="panel-head"><div><h2>Case comparison at ' + timeValue + '</h2><p class="muted small">All four scenarios use the same registered consumer loads and selected time.</p></div></div>' +
      '<div class="table-scroll"><table><thead><tr><th>Scenario</th><th class="num">House kW</th><th class="num">School kW</th><th class="num">Hospital kW</th><th class="num">Total demand</th><th class="num">Balance vs ML supply</th></tr></thead><tbody>' +
      OPT_SCENARIOS.map(function (item) {
        const row = optDemandBreakdown(plant, item.id, minutes, date);
        const bal = supply === null ? null : supply - row.total;
        return '<tr' + (item.id === scenario ? ' class="selected-model-row"' : '') + '><td><b>' + esc(item.name) + '</b></td>' +
          '<td class="num">' + row.house.demand.toFixed(1) + '</td><td class="num">' + row.school.demand.toFixed(1) + '</td><td class="num">' + row.hospital.demand.toFixed(1) + '</td>' +
          '<td class="num"><b>' + row.total.toFixed(1) + '</b></td><td class="num">' + (bal === null ? "—" : (bal >= 0 ? "+" : "") + bal.toFixed(1) + " kW") + '</td></tr>';
      }).join("") +
      '</tbody></table></div><p class="opt-note">Scenario comparisons are planning estimates. Only the solar supply value is returned by the connected Random Forest API.</p></section>' +

    '<p class="opt-warning">Forecast note: solar generation is predicted for the selected 15-minute time using the most recent available historical dataset day and the 97 preceding readings. The demand date controls the consumer time profiles; it does not turn historical readings into live data. This is a historical-data model forecast, not a live sensor forecast.</p>' +
  '</div>';

  const timeSlider = root.querySelector("#opt-time");
  const timeValueEl = root.querySelector("#opt-time-value");
  timeSlider.addEventListener("input", function () {
    optimizationState.minutes = Number(this.value);
    timeValueEl.textContent = optFormatTime(optimizationState.minutes);
  });
  // On release: request the historical-data model forecast for this 15-minute time.
  timeSlider.addEventListener("change", function () {
    optimizationState.minutes = Number(this.value);
    loadOptimizationPrediction();
  });
  root.querySelector("#opt-date").addEventListener("change", function () {
    optimizationState.date = this.value || optToday();
    renderOptimization(root);
  });
  root.querySelector("#opt-now").addEventListener("click", function () {
    const now = new Date();
    optimizationState.minutes = now.getHours() * 60 + Math.floor(now.getMinutes() / 15) * 15;
    optimizationState.date = optToday();
    loadOptimizationPrediction();
  });
  root.querySelectorAll("[data-opt-scenario]").forEach(function (button) {
    button.addEventListener("click", function () {
      optimizationState.scenario = this.getAttribute("data-opt-scenario");
      renderOptimization(root);
    });
  });
}
