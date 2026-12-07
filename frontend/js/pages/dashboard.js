
// SolarIQ Dashboard

let dashboardData = {
  predictions: {},
  readings: {},
  errors: {},
  readingErrors: {},
  loading: false
};

let dashboardClock;
let dashboardForecastTimer;


// Initialize dashboard
function initDashboard() {
  clearInterval(dashboardClock);
  clearTimeout(dashboardForecastTimer);
  updateDashboardClock();
  dashboardClock = setInterval(updateDashboardClock, 1000);

  loadDashboardStatus();
  loadDashboardData();
  scheduleDashboardForecastRefresh();
}


// Refresh forecasts at the next 15-minute boundary so the dashboard always
// targets the next quarter-hour instead of keeping a historical sample value.
function scheduleDashboardForecastRefresh() {
  clearTimeout(dashboardForecastTimer);

  const now = new Date();
  const next = new Date(now);
  next.setSeconds(0, 0);
  next.setMinutes(Math.floor(now.getMinutes() / 15) * 15 + 15);

  const delay = Math.max(1000, next.getTime() - now.getTime() + 1500);
  dashboardForecastTimer = setTimeout(() => {
    loadDashboardData();
    scheduleDashboardForecastRefresh();
  }, delay);
}


// Round up to the next 15-minute slot. If it is exactly 18:00,
// the forecast target is 18:15 (not the already-current time).
function dashboardNextForecastTime(now = new Date()) {
  const target = new Date(now);
  target.setSeconds(0, 0);
  target.setMinutes(Math.floor(now.getMinutes() / 15) * 15 + 15);
  return target;
}

function dashboardTimeMinutes(date) {
  return date.getHours() * 60 + date.getMinutes();
}


// Basic helpers
function dashboardPlants() {
  return (state.plants || []).filter(p => getBackendPlantId(p));
}

function dashboardNumber(value) {
  const n = Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString(undefined, { maximumFractionDigits: 2 })
    : "N/A";
}

function dashboardDate(value) {
  return value ? new Date(value).toLocaleDateString("en-IN") : "N/A";
}

function updateDashboardClock() {
  const now = new Date();
  const date = document.getElementById("dashboard-date");
  const time = document.getElementById("dashboard-time");

  if (date) date.textContent = now.toLocaleDateString("en-IN");
  if (time) time.textContent = now.toLocaleTimeString("en-IN");
}


// API and model status.
// Use the shared API adapter so the dashboard calls the deployed ML API URL,
// not a relative URL on the user's local computer.
async function loadDashboardStatus() {
  try {
    const health = await apiGet("/health");
    dashboardData.api = health && health.status === "healthy"
      ? "Connected"
      : "Unavailable";
  } catch (error) {
    dashboardData.api = "Disconnected";
    dashboardData.errors.status = error.message;
  }

  try {
    const info = await apiGet("/model-info");
    dashboardData.model = info && (info.model || info.model_name || info.name)
      ? (info.model || info.model_name || info.name)
      : "Available";
  } catch (error) {
    dashboardData.model = "Unavailable";
    dashboardData.errors.model = error.message;
  }

  if (typeof renderApp === "function" && currentPath === "/dashboard") {
    renderApp();
  }
}


// Load forecasts from the ML API and historical generation readings
// from the separate SolarIQ Database API.
async function loadDashboardData() {
  if (dashboardData.loading) return;

  const plants = dashboardPlants();
  if (!plants.length) return;

  dashboardData.loading = true;
  dashboardData.predictions = {};
  dashboardData.readings = {};
  dashboardData.errors = {};
  dashboardData.readingErrors = {};

  if (typeof renderApp === "function" && currentPath === "/dashboard") {
    renderApp();
  }

  // Both plants are requested independently. Each plant ID is sent to the
  // time-matched forecast endpoint, so Plant 1 never reuses Plant 2's result.
  const forecastTarget = dashboardNextForecastTime(new Date());
  const targetMinutes = dashboardTimeMinutes(forecastTarget);

  await Promise.all(plants.map(async plant => {
    const id = getBackendPlantId(plant);

    // Forecasts continue to come from the existing Random Forest ML API.
    const forecastRequest = (async function () {
      try {
        const result = await getPredictionAtTime(plant, targetMinutes, forecastTarget);
        dashboardData.predictions[id] = result
          ? {
              ...result,
              dashboard_target_timestamp: forecastTarget.toISOString(),
              dashboard_target_local: forecastTarget.toLocaleString("en-IN")
            }
          : null;
      } catch (error) {
        dashboardData.predictions[id] = null;
        dashboardData.errors[id] = error.message;
      }
    })();

    // Historical readings come from TiDB through the Database API.
    const readingsRequest = (async function () {
      try {
        const records = await loadGenerationRecords(id, 5000);
        dashboardData.readings[id] = Array.isArray(records) ? records : [];
        if (!Array.isArray(records)) {
          dashboardData.readingErrors[id] = "The Database API returned an unexpected response.";
        }
      } catch (error) {
        dashboardData.readings[id] = [];
        dashboardData.readingErrors[id] = error.message;
      }
    })();

    await Promise.all([forecastRequest, readingsRequest]);
  }));

  dashboardData.loading = false;

  if (typeof renderApp === "function" && currentPath === "/dashboard") {
    renderApp();
  }
}


// Calculate energy for the latest available historical day
function dashboardEnergy(readings) {
  if (!readings || !readings.length) return null;

  const sorted = readings
    .filter(r => r.timestamp && Number.isFinite(Number(r.ac_power)))
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  if (!sorted.length) return null;

  const latest = new Date(sorted[sorted.length - 1].timestamp);
  const day = latest.toLocaleDateString("en-CA");

  const rows = sorted.filter(r =>
    new Date(r.timestamp).toLocaleDateString("en-CA") === day
  );

  let total = 0;
  const points = [];

  rows.forEach((row, i) => {
    if (i > 0) {
      const previous = rows[i - 1];
      const minutes =
        (new Date(row.timestamp) - new Date(previous.timestamp)) / 60000;

      if (minutes > 0 && minutes <= 15.01) {
        total += (
          (Number(previous.ac_power) + Number(row.ac_power)) / 2 / 1000
        ) * minutes / 60;
      }
    }

    points.push(total);
  });

  return {
    date: latest,
    rows,
    points,
    total,
    time: rows.length
      ? new Date(rows[rows.length - 1].timestamp).toLocaleTimeString("en-IN")
      : "N/A"
  };
}


// Simple cumulative energy graph
function dashboardGraph(data) {
  if (!data || !data.points.length) {
    return '<p class="muted">No historical readings available.</p>';
  }

  const width = 500, height = 135;
  const max = Math.max(1, ...data.points);
  const coords = data.points.map((v, i) => {
    const x = data.points.length === 1
      ? 10
      : 10 + i / (data.points.length - 1) * 480;
    const y = 10 + 95 - (v / max) * 95;
    return `${x},${y}`;
  });

  const line = coords.join(" ");
  const last = coords[coords.length - 1].split(",");

  return `
    <div class="dash-chart">
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <polygon points="10,105 ${line} 490,105"
          fill="#3B82F6" opacity=".13"/>
        <polyline points="${line}" fill="none"
          stroke="#3B82F6" stroke-width="3"
          stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="#2563EB"/>
      </svg>
      <div class="dash-chart-labels">
        <span>Start of day</span>
        <span>Latest: ${data.time}</span>
      </div>
    </div>`;
}


// Dashboard styles
function dashboardStyles() {
  if (document.getElementById("dashboard-custom-style")) return;

  const style = document.createElement("style");
  style.id = "dashboard-custom-style";

  style.textContent = `
    .dashboard-hero {
      display:flex;
      justify-content:space-between;
      align-items:center;
      gap:24px;
      flex-wrap:wrap;
      min-height:210px;
    }

    .dash-info {
      display:grid;
      grid-template-columns:repeat(2,minmax(150px,1fr));
      gap:12px;
      width:min(440px,100%);
    }

    .dash-info-box {
      background:rgba(255,255,255,.85);
      border:1px solid rgba(30,50,40,.12);
      border-radius:12px;
      padding:18px;
      min-height:100px;
    }

    .dash-info-title {
      font-size:13px;
      color:#526052;
      margin-bottom:12px;
    }

    .dash-info-value {
      font-size:23px;
      font-weight:700;
      color:#1d2939;
    }

    .dash-connected { color:#16834a; }

    .dash-clock {
      margin-top:18px;
      font-size:14px;
      font-weight:600;
    }

    .dash-energy {
      margin-top:18px;
      padding-top:15px;
      border-top:1px solid #e5e9e5;
    }

    .dash-energy-total {
      font-size:25px;
      font-weight:700;
      margin:8px 0 3px;
    }

    .dash-muted {
      color:#758075;
      font-size:12px;
    }

    .dash-chart {
      margin-top:12px;
      width:100%;
    }

    .dash-chart svg {
      width:100%;
      height:135px;
      display:block;
    }

    .dash-chart-labels {
      display:flex;
      justify-content:space-between;
      font-size:11px;
      color:#788078;
      margin-top:5px;
    }

    .dash-card-heading {
      display:flex;
      justify-content:space-between;
      align-items:center;
      gap:10px;
    }

    .dash-prediction {
      background:#f1f8f3;
      border:1px solid #d9eade;
      border-radius:10px;
      padding:15px;
      margin-top:12px;
    }

    .dash-prediction-value {
      font-size:30px;
      font-weight:700;
      color:#07836f;
      margin-top:5px;
    }

    @media(max-width:650px) {
      .dashboard-hero { align-items:stretch; }
      .dash-info { width:100%; }
      .dash-info-box { padding:12px; }
    }
  `;

  document.head.appendChild(style);
}


// Render dashboard
function renderDashboard(root) {
  dashboardStyles();

  const plants = dashboardPlants();

  const cards = plants.map(plant => {
    const id = getBackendPlantId(plant);
    const prediction = dashboardData.predictions[id];
    const energy = dashboardEnergy(dashboardData.readings[id]);

    return `
      <div class="plant-card dashboard-prediction-card">

        <div class="dash-card-heading">
          <strong>${icon("sun", 16)} ${esc(plant.name)}</strong>
          <span class="dashboard-sample-badge">
            Plant ID: ${esc(String(id))}
          </span>
        </div>

        <div class="dash-prediction">
          <div class="muted">Predicted AC power · Next 15 minutes</div>
          <div class="dash-prediction-value">
            ${prediction && prediction.predicted_ac_power !== null && prediction.predicted_ac_power !== undefined
              ? dashboardNumber(prediction.predicted_ac_power)
              : dashboardData.loading ? "Loading..." : "N/A"}
          </div>
          <div class="dash-muted">
            ${esc(prediction?.units || "Dataset AC_POWER units")}
          </div>
          <div class="dash-muted">
            Target time: ${esc(prediction?.dashboard_target_local || "Waiting for forecast")}
          </div>
          ${dashboardData.errors[id] ? `
            <div class="dash-muted" role="status">
              Forecast unavailable: ${esc(dashboardData.errors[id])}
            </div>
          ` : ""}
        </div>

        <div class="dash-energy">
          <div><strong>Energy generated</strong></div>

          ${energy ? `
            <div class="dash-energy-total">
              ${dashboardNumber(energy.total)} kWh
            </div>
            <div class="dash-muted">
              Historical date: ${esc(dashboardDate(energy.date))}
            </div>
            ${dashboardGraph(energy)}
            <div class="dash-muted">
              Latest available reading: ${esc(energy.time)}
            </div>
          ` : `
            <p class="dash-muted">
              ${dashboardData.loading
                ? "Loading readings..."
                : (dashboardData.readingErrors[id]
                    ? "Could not load historical readings: " + esc(dashboardData.readingErrors[id])
                    : "No historical generation records are available for this plant.")}
            </p>
          `}
        </div>

        <div class="dashboard-card-footer">
          <span class="dashboard-model-pill">
            Random Forest · 15 min forecast
          </span>
        </div>

      </div>`;
  }).join("");


  root.innerHTML = `
    <div class="page-content">

      <section class="hero dashboard-hero">

        <div>
          <div class="hero-top">SolarIQ Dashboard</div>
          <h1>SOLAR PLANT<br>MANAGEMENT</h1>
          <p>Monitor plant generation and power predictions.</p>

          <div class="dash-clock">
            <span id="dashboard-date"></span>
            &nbsp; <span id="dashboard-time"></span>
          </div>
        </div>

        <div class="dash-info">

          <div class="dash-info-box">
            <div class="dash-info-title">API CONNECTION</div>
            <div class="dash-info-value ${
              dashboardData.api === "Connected" ? "dash-connected" : ""
            }">
              ${esc(dashboardData.api || "Checking...")}
            </div>
          </div>

          <div class="dash-info-box">
            <div class="dash-info-title">ML MODEL</div>
            <div class="dash-info-value">
              ${esc(dashboardData.model || "Loading...")}
            </div>
          </div>

        </div>
      </section>

      <div class="section-heading">
        <div>
          <h2>Plant overview</h2>
          <p class="muted">
            Historical daily energy and 15-minute predictions.
          </p>
        </div>

        <button class="button button-outline button-small"
          id="dashboard-refresh">Refresh</button>
      </div>

      <div class="grid cols-2">
        ${cards || '<p class="muted">No plants available.</p>'}
      </div>

      <p class="dashboard-source-note">
        Forecasts show the next 15-minute model estimate for each plant.
        These are model estimates, not live sensor readings. Historical graphs use stored generation records from the database (dataset period: May–June 2020).
      </p>

    </div>
  `;

  updateDashboardClock();

  root.querySelector("#dashboard-refresh")?.addEventListener("click", () => {
    loadDashboardStatus();
    loadDashboardData();
  });
}
