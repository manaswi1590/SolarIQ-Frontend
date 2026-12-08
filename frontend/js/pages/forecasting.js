
// ============================================================
// SOLARIQ FORECASTING PAGE
// Uses the deployed time-based Random Forest prediction API.
// ============================================================

let timePrediction = null;
let timePredictionError = "";
let timePredictionLoading = false;

let selectedForecastDate = "";
let selectedForecastTime = "";

// ============================================================
// INITIALIZATION
// ============================================================

function initForecasting() {
  timePrediction = null;
  timePredictionError = "";
  timePredictionLoading = false;

  selectedForecastDate = "";
  selectedForecastTime = "";
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Select the next available 15-minute interval.
function getNextQuarterHour() {
  const now = new Date();

  let minutes = now.getHours() * 60 + now.getMinutes();
  minutes = Math.ceil(minutes / 15) * 15;

  if (minutes >= 1440) {
    return "00:00";
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(remainingMinutes).padStart(2, "0")
  );
}

function ensureForecastDefaults() {
  if (!selectedForecastDate) {
    selectedForecastDate = getLocalDateString();
  }

  if (!selectedForecastTime) {
    selectedForecastTime = getNextQuarterHour();
  }
}

// ============================================================
// FORMATTING
// ============================================================

function forecastingValue(value, digits = 2) {
  const number = Number(value);

  return value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(number)
      ? "Not available"
      : number.toFixed(digits);
}

// ============================================================
// DATE AND TIME OPTIONS
// ============================================================

function renderForecastTimeOptions() {
  let options = "";

  for (let minutes = 0; minutes < 1440; minutes += 15) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;

    const time =
      String(hours).padStart(2, "0") +
      ":" +
      String(mins).padStart(2, "0");

    options +=
      '<option value="' + time + '"' +
      (time === selectedForecastTime ? " selected" : "") +
      ">" + time + "</option>";
  }

  return options;
}

// ============================================================
// PREDICTION RESULT
// ============================================================

function renderTimePrediction() {
  if (timePredictionLoading) {
    return '<p class="muted">Generating time-based prediction...</p>';
  }

  if (timePredictionError) {
    return '<p class="error-text">' +
      esc(timePredictionError) +
      "</p>";
  }

  if (!timePrediction) {
    return '<p class="muted">Select a date and time, then run the prediction.</p>';
  }

  const power = Number(timePrediction.predicted_ac_power);

  if (!Number.isFinite(power)) {
    return '<p class="error-text">The API returned an invalid prediction.</p>';
  }

 const timestamp =
  timePrediction.target_date && timePrediction.target_time
    ? timePrediction.target_date + " " + timePrediction.target_time
    : "Not available";

  const units =
    timePrediction.units || "Dataset AC_POWER units";

  return `
    <div class="sample-result">
      <div class="sample-result-value">
        ${forecastingValue(power)}
      </div>

      <p class="muted small">
        Predicted AC Power (${esc(String(units))})
      </p>

      <p class="muted small">
       Selected forecast time: ${esc(String(timestamp))}
      </p>

      <p class="muted small">
        Model: ${esc(String(timePrediction.model || "Random Forest"))}
      </p>
    </div>
  `;
}

// ============================================================
// MODEL COMPARISON
// ============================================================

function renderModelComparison() {
  const comparison = [
    { name: "Linear Regression", mae: 1320.18, rmse: 2138.43, r2: 0.9039 },
    { name: "Ridge Regression", mae: 1327.90, rmse: 2137.62, r2: 0.9040 },
    { name: "Decision Tree", mae: 1289.01, rmse: 2508.39, r2: 0.8678 },
    { name: "Random Forest", mae: 1051.48, rmse: 2115.54, r2: 0.9059 }
  ];

  return '<div class="table table-scroll"><table>' +
    '<thead><tr>' +
      '<th>Model</th>' +
      '<th class="num">MAE (kW)</th>' +
      '<th class="num">RMSE (kW)</th>' +
      '<th class="num">R²</th>' +
    '</tr></thead><tbody>' +

    comparison.map(function (item) {
      const chosen = item.name === "Random Forest";

      return '<tr' + (chosen ? ' class="selected-model-row"' : '') + '>' +
        '<td>' +
          (chosen
            ? '<b>' + esc(item.name) + '</b> <span class="muted small">(chosen model)</span>'
            : esc(item.name)) +
        '</td>' +
        '<td class="num">' + item.mae.toFixed(2) + '</td>' +
        '<td class="num">' + item.rmse.toFixed(2) + '</td>' +
        '<td class="num">' + item.r2.toFixed(4) + '</td>' +
      '</tr>';
    }).join("") +

    '</tbody></table></div>' +

    '<p class="muted small">' +
      'Offline comparative benchmark using the supplied plant datasets. ' +
      'These scores are separate from the deployed API model evaluation metrics.' +
    '</p>';
}

// ============================================================
// MAIN FORECASTING PAGE
// ============================================================

function renderForecastingFromApi(root) {
  const plant = getSelectedPlant();

  if (!plant) {
    renderNoPlantState(
      root,
      "Forecasting",
      "Select a trained plant to view model results."
    );
    return;
  }

  ensureForecastDefaults();

  const metrics = getPlantMetrics(plant);

  const modelName =
    apiData.modelInfo && apiData.modelInfo.model
      ? apiData.modelInfo.model
      : "Random Forest";

  const horizon =
    apiData.modelInfo &&
    apiData.modelInfo.forecast_horizon_minutes
      ? apiData.modelInfo.forecast_horizon_minutes
      : 15;

  let metricHtml =
    '<p class="muted">Evaluation metrics are not available for this plant.</p>';

  if (metrics) {
    metricHtml =
      '<div class="grid cols-4">' +

        tile({
          iconName: "target",
          label: "MAE",
          value: forecastingValue(metrics.MAE),
          note: "Test data"
        }) +

        tile({
          iconName: "activity",
          label: "RMSE",
          value: forecastingValue(metrics.RMSE),
          note: "Test data"
        }) +

        tile({
          iconName: "gauge",
          label: "R² score",
          value: forecastingValue(metrics.R2, 4),
          note: "Test data"
        }) +

        tile({
          iconName: "percent",
          label: "sMAPE",
          value: forecastingValue(metrics.sMAPE_percent) +
            (metrics.sMAPE_percent == null ? "" : "%"),
          note: "Test data"
        }) +

      '</div>' +

      '<p class="muted small">Evaluation rows: ' +
        esc(String(metrics.Rows ?? "Not available")) +
      '</p>';
  }

  const predictionPanel =
    '<div class="grid cols-2">' +

      '<div>' +
        '<label for="forecast-date">Select date</label>' +
        '<input type="date" id="forecast-date" value="' +
          esc(selectedForecastDate) +
        '">' +
      '</div>' +

      '<div>' +
        '<label for="forecast-time">Select time (15-minute interval)</label>' +
        '<select id="forecast-time">' +
          renderForecastTimeOptions() +
        '</select>' +
      '</div>' +

    '</div>' +

    '<div id="sample-prediction-result" class="sample-prediction-result">' +
      renderTimePrediction() +
    '</div>' +

    '<button class="solar-predict-btn" id="run-time-prediction" type="button" ' +
      (timePredictionLoading ? 'disabled aria-busy="true"' : '') +
    '>' +
      '<span class="solar-predict-icon">☀</span>' +
      '<span>' +
        (timePredictionLoading
          ? "Generating prediction..."
          : "Run 15-minute prediction") +
      '</span>' +
      '<span class="solar-predict-arrow">→</span>' +
    '</button>' +

    '<p class="muted small sample-source-note">' +
      'Uses historical time-aligned plant readings to estimate the selected 15-minute interval. ' +
      'These are not live sensor measurements.' +
    '</p>';

  const modelPanel =
    '<div class="cond">' +
      '<span class="note-icon ok">' + icon("cpu", 15) + '</span>' +
      '<div><b>' + esc(String(modelName)) +
      '</b><small>Plant-level AC power regression</small></div>' +
    '</div>' +

    '<div class="cond">' +
      '<span class="note-icon info">' + icon("database", 15) + '</span>' +
      '<div><b>Backend plant ID</b><small>' +
        esc(String(getBackendPlantId(plant) || "Not mapped")) +
      '</small></div>' +
    '</div>' +

    '<div class="cond">' +
      '<span class="note-icon info">' + icon("clock", 15) + '</span>' +
      '<div><b>Forecast horizon</b><small>' +
        esc(String(horizon)) + ' minutes' +
      '</small></div>' +
    '</div>';

  root.innerHTML =
    '<div class="page-content">' +

      '<div class="page-title">' +
        '<h1>Forecasting</h1>' +
        '<p>Random Forest generation forecast for ' +
          esc(plant.name) + '.</p>' +
      '</div>' +

      panel("Model evaluation", "", metricHtml) +

      '<div class="grid cols-2 forecasting-bottom">' +
        panel("15-minute energy prediction", "", predictionPanel, "prediction-panel") +
        panel("Model details", "", modelPanel) +
      '</div>' +

      panel("Model comparison", "", renderModelComparison()) +

      '<p class="muted small forecasting-footnote">' +
        'The API returns predicted AC power. Energy conversion is not shown because ' +
        'the current API response does not identify whether its dataset power units are W or kW.' +
      '</p>' +

    '</div>';

  // ==========================================================
  // DATE AND TIME INPUTS
  // ==========================================================

  const dateInput = root.querySelector("#forecast-date");
  const timeInput = root.querySelector("#forecast-time");

  if (dateInput) {
    dateInput.addEventListener("change", function () {
      selectedForecastDate = dateInput.value;
    });
  }

  if (timeInput) {
    timeInput.addEventListener("change", function () {
      selectedForecastTime = timeInput.value;
    });
  }

  // ==========================================================
  // RUN TIME-BASED PREDICTION
  // ==========================================================

  const button = root.querySelector("#run-time-prediction");

  if (button) {
    button.addEventListener("click", async function () {

      const dateValue = dateInput ? dateInput.value : "";
      const timeValue = timeInput ? timeInput.value : "";

      if (!dateValue || !timeValue) {
        timePredictionError = "Please select both a date and time.";
        renderForecastingFromApi(root);
        return;
      }

      selectedForecastDate = dateValue;
      selectedForecastTime = timeValue;

      const parts = timeValue.split(":");
      const hours = Number(parts[0]);
      const minutesPart = Number(parts[1]);

      const totalMinutes = hours * 60 + minutesPart;

      if (
        !Number.isInteger(totalMinutes) ||
        totalMinutes < 0 ||
        totalMinutes > 1425 ||
        totalMinutes % 15 !== 0
      ) {
        timePredictionError =
          "Please select a valid 15-minute interval.";
        renderForecastingFromApi(root);
        return;
      }

      timePredictionLoading = true;
      timePredictionError = "";
      timePrediction = null;

      renderForecastingFromApi(root);

      try {
        // Call the UPDATED time-based prediction endpoint.
        const requestedDate = new Date(
          dateValue + "T00:00:00"
        );

        timePrediction = await getPredictionAtTime(
          plant,
          totalMinutes,
          requestedDate
        );

        if (
          !timePrediction ||
          !Number.isFinite(Number(timePrediction.predicted_ac_power))
        ) {
          throw new Error("The API did not return a valid AC power prediction.");
        }

        // Save successful prediction to TiDB.
        // A database failure must not hide a successful ML prediction.
        try {
          await persistForecastPrediction(
            plant,
            timePrediction
          );
        } catch (databaseError) {
          console.warn(
            "Prediction succeeded, but forecast history could not be saved:",
            databaseError.message
          );
        }

      } catch (error) {
        timePrediction = null;
        timePredictionError =
          "Prediction could not be loaded: " + error.message;
      }

      timePredictionLoading = false;

      renderForecastingFromApi(root);
    });
  }
}

// ============================================================
// FORECASTING PAGE CONNECTION STATE
// ============================================================

function renderForecasting(root) {
  if (apiConnection.status === "connecting") {
    root.innerHTML =
      '<div class="page-content">' +
        '<div class="page-title"><h1>Forecasting</h1>' +
        '<p>Connecting to SolarIQ backend...</p></div>' +
        '<div class="panel"><p class="muted">Loading model results...</p></div>' +
      '</div>';
    return;
  }

  if (apiConnection.status !== "connected") {
    root.innerHTML =
      '<div class="page-content">' +
        '<div class="page-title"><h1>Forecasting</h1>' +
        '<p>Could not connect to the ML API.</p></div>' +
        '<div class="panel">' +
          '<p class="muted">Check your backend connection and retry.</p>' +
          '<button class="btn primary" id="retry-forecasting-api">Retry connection</button>' +
        '</div>' +
      '</div>';

    const retry = root.querySelector("#retry-forecasting-api");

    if (retry) {
      retry.addEventListener("click", loadForecasts);
    }

    return;
  }

  renderForecastingFromApi(root);
}
