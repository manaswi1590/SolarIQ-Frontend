// Data utilities only. The previous client-side simulation has been removed.
// Measured generation, predictions, demand and inverter telemetry must come
// from the API or a user-uploaded dataset; this file never fabricates readings.
let SLOTS = 96;
let TYPES = ["house", "school", "hospital"];
let TYPE_LABEL = { house: "Houses", school: "School", hospital: "Hospital" };

function slotLabel(i) {
  return pad2(Math.floor(i / 4)) + ":" + pad2((i % 4) * 15);
}

function currentSlot() {
  let d = new Date();
  return d.getHours() * 4 + Math.floor(d.getMinutes() / 15);
}

function kwh(day, key) {
  if (!Array.isArray(day) || !day.length) { return null; }
  return sumOf(day, key) * 0.25;
}

function kw(v) { return Math.round(Math.abs(v)) + " kW"; }
function buildDay() { return []; }
function dailyTotals() { return []; }
function inverterRows() { return []; }
function highGenWindows() { return []; }
function healthFactor() { return null; }
function metrics() { return null; }
function analyse() { return null; }
