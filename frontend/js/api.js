// SolarIQ API connection.
// All ML requests go directly to the deployed SolarIQ ML API.
const API_URL = "https://solariq-ml-api.onrender.com";

// Data received from the deployed Random Forest API.
const apiData = {
  health: null,
  modelInfo: null,
  metrics: [],
  anomalies: null,
  deviationSummary: null,
  associations: null,
  endpointErrors: []
};

let apiConnection = {
  status: "disconnected",
  message: "Waiting for ML API connection"
};

// Send a GET request and return its JSON response.
async function apiGet(endpoint) {
  let response;
  try {
    response = await fetch(API_URL + endpoint, {
      method: "GET",
      headers: { "Accept": "application/json" }
    });
  } catch (error) {
    throw new Error("Network/CORS error contacting " + API_URL + ": " +
      (error && error.message ? error.message : "request failed"));
  }

  const rawBody = await response.text();
  let body = {};
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch (parseError) {
      body = { detail: rawBody.slice(0, 1200) };
    }
  }

  if (!response.ok) {
    let detail = body.detail || body.message || body.error || rawBody || "HTTP " + response.status;
    if (typeof detail !== "string") {
      try { detail = JSON.stringify(detail); }
      catch (error) { detail = String(detail); }
    }
    throw new Error("HTTP " + response.status + " from " + endpoint + ": " + detail);
  }
  return body;
}

// POST JSON to an ML endpoint when needed.
async function apiPost(endpoint, payload) {
  let response;
  try {
    response = await fetch(API_URL + endpoint, {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload || {})
    });
  } catch (error) {
    throw new Error("Network/CORS error contacting " + API_URL + ": " +
      (error && error.message ? error.message : "request failed"));
  }

  const rawBody = await response.text();
  let body = {};
  if (rawBody) {
    try { body = JSON.parse(rawBody); }
    catch (parseError) { body = { detail: rawBody.slice(0, 1200) }; }
  }
  if (!response.ok) {
    let detail = body.detail || body.message || body.error || rawBody || "HTTP " + response.status;
    if (typeof detail !== "string") detail = JSON.stringify(detail);
    throw new Error("HTTP " + response.status + " from " + endpoint + ": " + detail);
  }
  return body;
}

// This ZIP has the SQL schema only, not a deployed SQL backend.
// Do not accidentally send database CRUD requests to the ML service.
async function apiSend(endpoint, method, payload) {
  throw new Error(
    "SQL database API is not connected in this ML-only package. " +
    "The ML API cannot handle database operation " + method + " " + endpoint + "."
  );
}

// Keep one failed optional endpoint from stopping the other requests.
async function safeApiGet(endpoint, fallback) {
  try {
    return await apiGet(endpoint);
  } catch (error) {
    apiData.endpointErrors.push(endpoint + ": " + error.message);
    console.warn("SolarIQ ML API request failed", endpoint, error.message);
    return fallback;
  }
}

// Load the information used by Dashboard, Forecasting, Health and Analysis.
async function loadForecasts() {
  apiConnection = { status: "connecting", message: "Connecting to SolarIQ ML API..." };
  apiData.endpointErrors = [];
  if (typeof renderApp === "function") renderApp();

  const results = await Promise.all([
    safeApiGet("/health", null),
    safeApiGet("/model-info", null),
    safeApiGet("/metrics", []),
    safeApiGet("/anomalies?unusual_only=false&limit=5000", null),
    safeApiGet("/analysis/deviations", null),
    safeApiGet("/analysis/associations", null)
  ]);

  apiData.health = results[0];
  apiData.modelInfo = results[1];
  apiData.metrics = Array.isArray(results[2]) ? results[2] : [];
  apiData.anomalies = results[3];
  apiData.deviationSummary = results[4];
  apiData.associations = results[5];

  if (apiData.health && apiData.health.status === "healthy") {
    const failedCount = apiData.endpointErrors.length;
    apiConnection = {
      status: "connected",
      message: failedCount
        ? "ML API reachable; " + failedCount + " optional request(s) unavailable"
        : "Connected to SolarIQ ML API"
    };
  } else {
    apiConnection = {
      status: "disconnected",
      message: "Could not confirm that the ML API is healthy"
    };
  }

  if (typeof renderApp === "function") renderApp();
  return apiConnection;
}

// Map the two trained dataset IDs to their plant profiles.
function getBackendPlantId(plant) {
  if (!plant) return null;
  if (plant.backendId !== undefined && plant.backendId !== null) return Number(plant.backendId);
  if (plant.plantId !== undefined && plant.plantId !== null) return Number(plant.plantId);
  if (plant.id === "plant-1") return 4135001;
  if (plant.id === "plant-2") return 4136001;
  return null;
}

// Retained for compatibility with existing frontend state code.
// This mapping does not create or retrieve SQL records.
function mapBackendPlant(row) {
  const backendId = Number(row.id);
  const isPlantOne = backendId === 4135001;
  const isPlantTwo = backendId === 4136001;
  return {
    id: isPlantOne ? "plant-1" : (isPlantTwo ? "plant-2" : "plant-db-" + backendId),
    backendId: backendId,
    name: row.name,
    location: row.location || "Not provided",
    capacity: row.capacity_mw == null ? "" : Number(row.capacity_mw) * 1000,
    commissioningDate: row.commissioning_date || "",
    inverterCount: row.inverter_count == null ? "" : row.inverter_count,
    panelCount: row.panel_count == null ? "" : row.panel_count,
    tiltAngle: row.tilt_angle == null ? "" : row.tilt_angle,
    azimuthAngle: row.azimuth_angle == null ? "" : row.azimuth_angle,
    consumers: [],
    status: row.status || "Active"
  };
}

// Find evaluation metrics for the selected trained plant.
function getPlantMetrics(plant) {
  const id = getBackendPlantId(plant);
  if (!id || !Array.isArray(apiData.metrics)) return null;
  return apiData.metrics.find(function (row) {
    return Number(row.PLANT_ID) === Number(id);
  }) || null;
}

// Fetch historical unusual-deviation records for one trained plant.
async function loadAnomalies(plant) {
  const id = getBackendPlantId(plant);
  if (!id) return null;
  return safeApiGet(
    "/anomalies?plant_id=" + encodeURIComponent(id) + "&unusual_only=false&limit=5000",
    null
  );
}

// Ask the ML API for a sample prediction using its bundled historical dataset.
// This is a demonstration prediction, not a live sensor reading.
async function getSamplePrediction(plant) {
  const id = getBackendPlantId(plant);
  if (!id) throw new Error("This plant is not linked to a trained ML model.");
  return apiGet("/predict/sample/" + encodeURIComponent(id));
}

// Request a forecast for the next 15-minute slot on the current local date.
// The API independently selects the historical reference data for this plant.
async function getPredictionAtTime(plant, minutes, requestedDate = new Date()) {
  const id = getBackendPlantId(plant);
  if (!id) throw new Error("This plant is not linked to a trained ML model.");
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1425 || minutes % 15 !== 0) {
    throw new Error("Forecast time must be selected in 15-minute intervals.");
  }

  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  const yyyy = requestedDate.getFullYear();
  const month = String(requestedDate.getMonth() + 1).padStart(2, "0");
  const day = String(requestedDate.getDate()).padStart(2, "0");
  const date = `${yyyy}-${month}-${day}`;

  return apiGet(
    "/predict/time/" + encodeURIComponent(id) +
    "?date=" + encodeURIComponent(date) +
    "&time=" + encodeURIComponent(hh + ":" + mm)
  );
}

// Optional endpoints supported by the deployed ML API.
async function getOptimizationDatasetDates(plant) {
  const id = getBackendPlantId(plant);
  if (!id) throw new Error("This plant is not linked to a trained ML model.");
  return apiGet("/dataset/dates/" + encodeURIComponent(id));
}

async function getOptimizationDayForecast(plant, date) {
  const id = getBackendPlantId(plant);
  if (!id) throw new Error("This plant is not linked to a trained ML model.");
  return apiGet(
    "/predict/day/" + encodeURIComponent(id) + "?date=" + encodeURIComponent(date)
  );
}
