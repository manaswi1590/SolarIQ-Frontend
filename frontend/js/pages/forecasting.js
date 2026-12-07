
// SolarIQ Forecasting Page

let samplePrediction = null;
let samplePredictionError = "";
let samplePredictionLoading = false;

function initForecasting() {
  samplePrediction = null;
  samplePredictionError = "";
  samplePredictionLoading = false;
}

function forecastingValue(value, digits = 2) {
  const number = Number(value);

  return value === null || value === undefined || value === "" ||
    !Number.isFinite(number)
    ? "Not available"
    : number.toFixed(digits);
}


// Convert predicted AC power (W) into energy for 15 minutes (kWh).
function forecastingEnergy(prediction) {
  const power = Number(prediction.predicted_ac_power);
  const unit = String(
    prediction.units || prediction.power_unit || ""
  ).toLowerCase();

  if (!Number.isFinite(power)) return null;

  if (unit.includes("kw")) return power * 0.25;
  if (unit.includes("w")) return power / 4000;

  return null;
}


// Display prediction result.
function renderSamplePrediction() {
  if (samplePredictionLoading) {
    return '<p class="muted">Predicting...</p>';
  }

  if (samplePredictionError) {
    return '<p class="error-text">' +
      esc(samplePredictionError) + '</p>';
  }

  if (!samplePrediction) {
    return '<p class="muted">Click the prediction button.</p>';
  }

  const energy = forecastingEnergy(samplePrediction);

  return `
    <div class="sample-result">
      <div class="sample-result-value">
        ${energy === null ? "—" : energy.toFixed(2)}
      </div>
    </div>
  `;
}


// Existing model comparison.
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


// Main forecasting page.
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

  const metrics = getPlantMetrics(plant);

  const modelName = apiData.modelInfo &&
    apiData.modelInfo.model
      ? apiData.modelInfo.model
      : "Random Forest";

  const horizon = apiData.modelInfo &&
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
    '<div id="sample-prediction-result" class="sample-prediction-result">' +
      renderSamplePrediction() +
    '</div>' +

    '<button class="solar-predict-btn" id="run-sample-prediction" type="button" ' +
      (samplePredictionLoading ? 'disabled aria-busy="true"' : '') +
    '>' +
      '<span class="solar-predict-icon">☀</span>' +
      '<span>' +
        (samplePredictionLoading
          ? "Generating prediction..."
          : "Run 15-minute prediction") +
      '</span>' +
      '<span class="solar-predict-arrow">→</span>' +
    '</button>' +

    '<p class="muted small sample-source-note">' +
      'Uses historical plant readings to estimate the next 15-minute interval.' +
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
        'Predicted energy is calculated from predicted AC power over 15 minutes. ' +
        'It is an estimate, not a measured energy reading.' +
      '</p>' +

    '</div>';

  const button = root.querySelector("#run-sample-prediction");

  if (button) {
    button.addEventListener("click", async function () {
      samplePredictionLoading = true;
      samplePredictionError = "";

      renderForecastingFromApi(root);

      try {
        samplePrediction = await getSamplePrediction(plant);

        // Store an explicitly requested prediction in TiDB.
        // A storage failure must not hide a successful ML prediction.
        try {
          await persistForecastPrediction(plant, samplePrediction);
        } catch (databaseError) {
          console.warn(
            "Prediction succeeded, but forecast history could not be saved:",
            databaseError.message
          );
        }
      } catch (error) {
        samplePrediction = null;
        samplePredictionError =
          "Prediction could not be loaded: " + error.message;
      }

      samplePredictionLoading = false;
      renderForecastingFromApi(root);
    });
  }
}


// Forecasting page connection state.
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

    if (retry) retry.addEventListener("click", loadForecasts);

    return;
  }

  renderForecastingFromApi(root);
}
