
// ============================================================
// SolarIQ API CONNECTIONS
// ============================================================

// Existing ML API - Random Forest forecasting.
const API_URL = "https://solariq-ml-api.onrender.com";

// New Database API - FastAPI + TiDB Cloud.
const DATABASE_API_URL = "https://solariq-database.onrender.com";


// ============================================================
// ML API DATA
// ============================================================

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


// ============================================================
// COMMON RESPONSE HANDLER
// ============================================================

async function handleApiResponse(response, endpoint, apiName) {
  const rawBody = await response.text();

  let body = {};

  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch (error) {
      body = { detail: rawBody.slice(0, 1200) };
    }
  }

  if (!response.ok) {
    let detail =
      body.detail ||
      body.message ||
      body.error ||
      rawBody ||
      "HTTP " + response.status;

    if (typeof detail !== "string") {
      detail = JSON.stringify(detail);
    }

    throw new Error(
      apiName + " HTTP " + response.status +
      " from " + endpoint + ": " + detail
    );
  }

  return body;
}


// ============================================================
// ML API GET REQUEST
// ============================================================

async function apiGet(endpoint) {
  let response;

  try {
    response = await fetch(API_URL + endpoint, {
      method: "GET",
      headers: {
        "Accept": "application/json"
      }
    });
  } catch (error) {
    throw new Error(
      "Network/CORS error contacting ML API: " +
      (error && error.message
        ? error.message
        : "request failed")
    );
  }

  return handleApiResponse(response, endpoint, "ML API");
}


// ============================================================
// ML API POST REQUEST
// ============================================================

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
    throw new Error(
      "Network/CORS error contacting ML API: " +
      (error && error.message
        ? error.message
        : "request failed")
    );
  }

  return handleApiResponse(response, endpoint, "ML API");
}


// ============================================================
// DATABASE API REQUEST
// ============================================================

// Handles GET, POST, PATCH, PUT and DELETE requests.
// All database operations go to the Database API,
// never to the ML API.

async function apiSend(endpoint, method = "GET", payload) {
  let response;

  const requestOptions = {
    method: method.toUpperCase(),
    headers: {
      "Accept": "application/json",
      "Content-Type": "application/json"
    }
  };

  // Add a request body only when a payload is provided.
  if (payload !== undefined && payload !== null) {
    requestOptions.body = JSON.stringify(payload);
  }

  try {
    response = await fetch(
      DATABASE_API_URL + endpoint,
      requestOptions
    );
  } catch (error) {
    throw new Error(
      "Network/CORS error contacting Database API: " +
      (error && error.message
        ? error.message
        : "request failed")
    );
  }

  return handleApiResponse(
    response,
    endpoint,
    "Database API"
  );
}


// ============================================================
// DATABASE API SHORTCUT FUNCTIONS
// ============================================================

// Retrieve database records.
async function databaseGet(endpoint) {
  return apiSend(endpoint, "GET");
}

// Insert database records.
async function databasePost(endpoint, payload) {
  return apiSend(endpoint, "POST", payload);
}

// Update database records.
async function databasePatch(endpoint, payload) {
  return apiSend(endpoint, "PATCH", payload);
}

// Delete database records.
async function databaseDelete(endpoint) {
  return apiSend(endpoint, "DELETE");
}


// ============================================================
// DATABASE CONNECTION CHECK
// ============================================================

async function checkDatabaseConnection() {
  try {
    const result = await databaseGet("/db-check");

    console.log("SolarIQ Database API connection:", result);

    return {
      status: "connected",
      message: "Connected to SolarIQ Database API",
      data: result
    };

  } catch (error) {
    console.error(
      "SolarIQ Database API connection failed:",
      error.message
    );

    return {
      status: "disconnected",
      message: error.message
    };
  }
}


// ============================================================
// SAFE ML API REQUEST
// ============================================================

// Keep one failed optional endpoint from stopping other requests.
async function safeApiGet(endpoint, fallback) {
  try {
    return await apiGet(endpoint);
  } catch (error) {
    apiData.endpointErrors.push(
      endpoint + ": " + error.message
    );

    console.warn(
      "SolarIQ ML API request failed",
      endpoint,
      error.message
    );

    return fallback;
  }
}


// ============================================================
// LOAD ML API INFORMATION
// ============================================================

// Load information used by Dashboard, Forecasting,
// Health and Analysis pages.

async function loadForecasts() {
  apiConnection = {
    status: "connecting",
    message: "Connecting to SolarIQ ML API..."
  };

  apiData.endpointErrors = [];

  if (typeof renderApp === "function") {
    renderApp();
  }

  const results = await Promise.all([
    safeApiGet("/health", null),
    safeApiGet("/model-info", null),
    safeApiGet("/metrics", []),
    safeApiGet(
      "/anomalies?unusual_only=false&limit=5000",
      null
    ),
    safeApiGet("/analysis/deviations", null),
    safeApiGet("/analysis/associations", null)
  ]);

  apiData.health = results[0];
  apiData.modelInfo = results[1];

  apiData.metrics = Array.isArray(results[2])
    ? results[2]
    : [];

  apiData.anomalies = results[3];
  apiData.deviationSummary = results[4];
  apiData.associations = results[5];

  if (
    apiData.health &&
    apiData.health.status === "healthy"
  ) {
    const failedCount = apiData.endpointErrors.length;

    apiConnection = {
      status: "connected",
      message: failedCount
        ? "ML API reachable; " +
          failedCount +
          " optional request(s) unavailable"
        : "Connected to SolarIQ ML API"
    };

  } else {
    apiConnection = {
      status: "disconnected",
      message: "Could not confirm that the ML API is healthy"
    };
  }

  if (typeof renderApp === "function") {
    renderApp();
  }

  return apiConnection;
}




// ============================================================
// GENERATION RECORDS
// ============================================================

async function loadGenerationRecords(plantId, limit = 500) {
  const query = new URLSearchParams();
  if (plantId !== undefined && plantId !== null) query.set("plant_id", plantId);
  query.set("limit", String(limit));
  return databaseGet("/generation-records?" + query.toString());
}

async function saveGenerationRecord(record) {
  return databasePost("/generation-records", record);
}

async function deleteGenerationRecord(recordId) {
  return databaseDelete("/generation-records/" + encodeURIComponent(recordId));
}


// ============================================================
// FORECAST RECORDS
// ============================================================

async function loadForecastRecords(plantId, limit = 500) {
  const query = new URLSearchParams();
  if (plantId !== undefined && plantId !== null) query.set("plant_id", plantId);
  query.set("limit", String(limit));
  return databaseGet("/forecast-records?" + query.toString());
}

async function saveForecastRecord(record) {
  return databasePost("/forecast-records", record);
}

async function deleteForecastRecord(forecastId) {
  return databaseDelete("/forecast-records/" + encodeURIComponent(forecastId));
}

// Save a prediction only after an explicit forecast action.
// Database failure is reported separately and does not erase the ML result.
async function persistForecastPrediction(plant, prediction) {
  const plantId = getBackendPlantId(plant);
  if (!plantId || !prediction) return null;

  const forecastTimestamp = prediction.forecast_timestamp ||
    prediction.timestamp ||
    new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const inputTimestamp = prediction.input_timestamp ||
    new Date().toISOString();

  const predictedPower = Number(prediction.predicted_ac_power);
  if (!Number.isFinite(predictedPower)) return null;

  const modelName = (apiData.modelInfo && apiData.modelInfo.model) ||
    "Random Forest";

  return saveForecastRecord({
    plant_id: plantId,
    input_timestamp: inputTimestamp,
    forecast_timestamp: forecastTimestamp,
    predicted_ac_power: predictedPower,
    model_name: modelName
  });
}


// ============================================================
// PLANT ID MAPPING
// ============================================================

// Map frontend plants to the existing trained ML plant IDs.

function getBackendPlantId(plant) {
  if (!plant) return null;

  if (
    plant.backendId !== undefined &&
    plant.backendId !== null
  ) {
    return Number(plant.backendId);
  }

  if (
    plant.plantId !== undefined &&
    plant.plantId !== null
  ) {
    return Number(plant.plantId);
  }

  if (plant.id === "plant-1") return 4135001;
  if (plant.id === "plant-2") return 4136001;

  return null;
}


// ============================================================
// DATABASE PLANT MAPPING
// ============================================================

// Convert a database plant record into frontend plant format.

function mapBackendPlant(row) {
  const backendId = Number(row.plant_id);

  const isPlantOne = backendId === 4135001;
  const isPlantTwo = backendId === 4136001;

  return {
    id: isPlantOne
      ? "plant-1"
      : (isPlantTwo
          ? "plant-2"
          : "plant-db-" + backendId),

    backendId: backendId,

    name: row.name,

    location: row.location || "Not provided",

    capacity: row.capacity_mw == null
      ? ""
      : Number(row.capacity_mw) * 1000,

    commissioningDate: row.commissioning_date || "",

    inverterCount: row.inverter_count == null
      ? ""
      : row.inverter_count,

    panelCount: row.panel_count == null
      ? ""
      : row.panel_count,

    tiltAngle: row.tilt_angle == null
      ? ""
      : row.tilt_angle,

    azimuthAngle: row.azimuth_angle == null
      ? ""
      : row.azimuth_angle,

    consumers: [],

    status: row.status || "Active"
  };
}


// ============================================================
// FETCH PLANTS FROM DATABASE
// ============================================================

async function loadDatabasePlants() {
  const response = await databaseGet("/plants");
  const rows = Array.isArray(response) ? response : (response.plants || []);
  const previous = Array.isArray(state.plants) ? state.plants : [];
  const mapped = rows.map(function (row) {
    const plant = mapBackendPlant(row);
    const old = previous.find(function (item) {
      return Number(item.backendId) === Number(plant.backendId);
    });
    // Consumer profiles are not part of the current SQL schema.
    // Preserve them during this browser session rather than inventing DB fields.
    plant.consumers = old && Array.isArray(old.consumers) ? old.consumers : [];
    return plant;
  });

  if (typeof setPlants === "function") {
    const selected = state.selectedPlantId;
    setPlants(mapped, false);
    if (mapped.some(function (p) { return p.id === selected; })) {
      state.selectedPlantId = selected;
    } else if (mapped.length) {
      state.selectedPlantId = mapped[0].id;
    } else {
      state.selectedPlantId = "";
    }
    if (typeof renderApp === "function") renderApp();
  }
  return mapped;
}


// ============================================================
// ML EVALUATION METRICS
// ============================================================

// Find evaluation metrics for the selected trained plant.

function getPlantMetrics(plant) {
  const id = getBackendPlantId(plant);

  if (!id || !Array.isArray(apiData.metrics)) {
    return null;
  }

  return apiData.metrics.find(function (row) {
    return Number(row.PLANT_ID) === Number(id);
  }) || null;
}


// ============================================================
// ML ANOMALY DATA
// ============================================================

// Fetch historical unusual-deviation records for one plant.

async function loadAnomalies(plant) {
  const id = getBackendPlantId(plant);

  if (!id) return null;

  return safeApiGet(
    "/anomalies?plant_id=" +
    encodeURIComponent(id) +
    "&unusual_only=false&limit=5000",
    null
  );
}


// ============================================================
// SAMPLE PREDICTION
// ============================================================

// Demonstration prediction using bundled historical data.
// This is not a live sensor reading.

async function getSamplePrediction(plant) {
  const id = getBackendPlantId(plant);

  if (!id) {
    throw new Error(
      "This plant is not linked to a trained ML model."
    );
  }

  return apiGet(
    "/predict/sample/" + encodeURIComponent(id)
  );
}


// ============================================================
// TIME-BASED FORECAST
// ============================================================

// Request a forecast for a selected 15-minute slot.

async function getPredictionAtTime(
  plant,
  minutes,
  requestedDate = new Date()
) {
  const id = getBackendPlantId(plant);

  if (!id) {
    throw new Error(
      "This plant is not linked to a trained ML model."
    );
  }

  if (
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > 1425 ||
    minutes % 15 !== 0
  ) {
    throw new Error(
      "Forecast time must be selected in 15-minute intervals."
    );
  }

  const hh = String(
    Math.floor(minutes / 60)
  ).padStart(2, "0");

  const mm = String(
    minutes % 60
  ).padStart(2, "0");

  const yyyy = requestedDate.getFullYear();

  const month = String(
    requestedDate.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    requestedDate.getDate()
  ).padStart(2, "0");

  const date = `${yyyy}-${month}-${day}`;

  return apiGet(
    "/predict/time/" +
    encodeURIComponent(id) +
    "?date=" + encodeURIComponent(date) +
    "&time=" + encodeURIComponent(hh + ":" + mm)
  );
}


// ============================================================
// OPTIMIZATION DATASET DATES
// ============================================================

async function getOptimizationDatasetDates(plant) {
  const id = getBackendPlantId(plant);

  if (!id) {
    throw new Error(
      "This plant is not linked to a trained ML model."
    );
  }

  return apiGet(
    "/dataset/dates/" + encodeURIComponent(id)
  );
}


// ============================================================
// OPTIMIZATION DAY FORECAST
// ============================================================

async function getOptimizationDayForecast(plant, date) {
  const id = getBackendPlantId(plant);

  if (!id) {
    throw new Error(
      "This plant is not linked to a trained ML model."
    );
  }

  return apiGet(
    "/predict/day/" +
    encodeURIComponent(id) +
    "?date=" + encodeURIComponent(date)
  );
}
