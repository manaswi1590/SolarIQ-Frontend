
// Plant Health & Predictive Maintenance
// Shows historical model evaluation and a one-day Actual vs Predicted graph.

let healthSelectedDates = {};

function initHealth() {
  healthSelectedDates = {};
}

function healthNumber(value, decimals) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(decimals === undefined ? 2 : decimals) : "—";
}

function healthDateKey(value) {
  if (!value) return "";
  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.getFullYear() + "-" +
    String(date.getMonth() + 1).padStart(2, "0") + "-" +
    String(date.getDate()).padStart(2, "0");
}

function healthShortTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString() + " " +
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function healthClockTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function healthCard(label, value, note, iconName) {
  return '<div class="tile health-summary-card"><div class="k"><span>' +
    esc(label) + '</span><span class="tile-icon">' + icon(iconName, 17) +
    '</span></div><div class="v">' + esc(String(value)) +
    '</div><div class="n">' + esc(note) + '</div></div>';
}

function healthRowsForPlant(plant) {
  const response = apiData.anomalies;
  const id = getBackendPlantId(plant);

  if (!response || !Array.isArray(response.records) || !id) return [];

  return response.records
    .filter(function (row) {
      return Number(row.PLANT_ID) === Number(id);
    })
    .slice()
    .sort(function (a, b) {
      return String(a.target_time).localeCompare(String(b.target_time));
    });
}

function healthMetricsForPlant(plant) {
  const id = getBackendPlantId(plant);

  return (apiData.metrics || []).find(function (row) {
    return Number(row.PLANT_ID) === Number(id);
  }) || null;
}

function healthCalculateSummary(rows) {
  if (!rows.length) return null;

  let absTotal = 0;
  let squareTotal = 0;
  let signedTotal = 0;
  let maxAbs = 0;
  let unusual = 0;
  let environmental = 0;

  rows.forEach(function (r) {
    const actual = Number(r.actual_generation);
    const predicted = Number(r.predicted_generation);
    const deviation = actual - predicted;
    const abs = Math.abs(deviation);

    absTotal += abs;
    squareTotal += deviation * deviation;
    signedTotal += deviation;
    maxAbs = Math.max(maxAbs, abs);

    if (r.is_unusual_deviation) unusual++;
    if (r.any_environmental_outlier) environmental++;
  });

  return {
    count: rows.length,
    mae: absTotal / rows.length / 1000,
    rmse: Math.sqrt(squareTotal / rows.length) / 1000,
    meanDeviation: signedTotal / rows.length / 1000,
    maxAbs: maxAbs / 1000,
    unusual: unusual,
    environmental: environmental
  };
}

function renderHealth(root) {
  const plant = getSelectedPlant();

  if (!plant) {
    return renderNoPlantState(
      root,
      "Plant Health & Predictive Maintenance",
      "Select a plant to view its historical model evaluation."
    );
  }

  const rows = healthRowsForPlant(plant);
  const modelMetrics = healthMetricsForPlant(plant);

  const ready = rows.length > 0 && !!modelMetrics;

  const availableDates = Array.from(new Set(
    rows.map(function (r) {
      return healthDateKey(r.target_time);
    }).filter(Boolean)
  )).sort();

  const plantKey = String(getBackendPlantId(plant));
  let selectedDate = healthSelectedDates[plantKey];

  if (!selectedDate || availableDates.indexOf(selectedDate) === -1) {
    selectedDate = availableDates.length
      ? availableDates[availableDates.length - 1]
      : "";
    healthSelectedDates[plantKey] = selectedDate;
  }

  const dayRows = rows.filter(function (r) {
    return healthDateKey(r.target_time) === selectedDate;
  });

  const summary = healthCalculateSummary(dayRows);

  const statusText = ready
    ? "Historical evaluation loaded · " + rows.length +
      " held-out test intervals"
    : "Historical evaluation data is unavailable. Check the backend and bundled datasets.";

  const cards = ready ? [
    healthCard(
      "Mean absolute error (MAE)",
      healthNumber(Number(modelMetrics.MAE) / 1000) + " kW",
      "Average error across the test period",
      "target"
    ),
    healthCard(
      "Root mean squared error",
      healthNumber(Number(modelMetrics.RMSE) / 1000) + " kW",
      "Penalizes larger prediction errors",
      "activity"
    ),
    healthCard(
      "R² model score",
      healthNumber(Number(modelMetrics.R2) * 100) + "%",
      "Fit on the chronological test split",
      "gauge"
    ),
    healthCard(
      "sMAPE",
      healthNumber(modelMetrics.sMAPE_percent) + "%",
      "Symmetric percentage error",
      "percent"
    ),
    healthCard(
      "Mean signed deviation",
      summary ? healthNumber(summary.meanDeviation) + " kW" : "—",
      "Selected day · actual minus predicted",
      "scale"
    ),
    healthCard(
      "Maximum absolute deviation",
      summary ? healthNumber(summary.maxAbs) + " kW" : "—",
      "Largest difference on selected day",
      "trending-up"
    ),
    healthCard(
      "Unusual deviations",
      summary ? summary.unusual : "—",
      "Flagged readings on selected day",
      "scan-search"
    ),
    healthCard(
      "Environmental outliers",
      summary ? summary.environmental : "—",
      "Weather readings flagged on selected day",
      "thermometer"
    )
  ].join("") : "";

  const chartData = dayRows.map(function (r) {
    return {
      time: healthClockTime(r.target_time),
      actual: Number(r.actual_generation) / 1000,
      predicted: Number(r.predicted_generation) / 1000
    };
  });

  const flaggedRows = dayRows.filter(function (r) {
    return r.is_unusual_deviation || r.any_environmental_outlier;
  }).sort(function (a, b) {
    return Math.abs(Number(b.deviation)) -
      Math.abs(Number(a.deviation));
  });

  const flaggedTable = flaggedRows.map(function (r) {
    return '<tr><td>' + esc(healthShortTime(r.target_time)) + '</td>' +
      '<td>' + healthNumber(Number(r.actual_generation) / 1000) + '</td>' +
      '<td>' + healthNumber(Number(r.predicted_generation) / 1000) + '</td>' +
      '<td>' + (Number(r.deviation) >= 0 ? "+" : "") +
      healthNumber(Number(r.deviation) / 1000) + '</td>' +
      '<td>' + (r.is_unusual_deviation
        ? chip("warning", "Unusual deviation") : "—") + '</td>' +
      '<td>' + (r.any_environmental_outlier
        ? chip("info", "Environmental outlier") : "—") +
      '</td></tr>';
  }).join("");

  root.innerHTML =
    '<div class="page-content health-page">' +

      '<div class="page-title">' +
        '<h1>Plant Health &amp; Predictive Maintenance</h1>' +
        '<p>Review generation performance and prediction accuracy for ' +
        esc(plant.name) + '.</p>' +
      '</div>' +

      '<section class="panel health-summary-panel">' +
        '<div class="health-section-heading">' +
          '<div><h2>Model evaluation status</h2>' +
          '<p class="muted small">' + esc(statusText) + '</p></div>' +
          '<button class="button button-outline button-small" id="health-refresh">Refresh report</button>' +
        '</div>' +
        '<p class="muted small">Data source: bundled historical plant datasets and a chronological held-out test split. This is not live inverter monitoring.</p>' +
      '</section>' +

      (ready
        ? '<div class="grid cols-4 health-summary-grid">' +
            cards +
          '</div>' +

          '<section class="panel health-anomaly-panel">' +
            '<div class="health-section-heading">' +
              '<div><h2>Actual vs Predicted Generation</h2>' +
              '<p class="muted small">One-day generation comparison · values shown in kW</p></div>' +
              '<div class="health-date-control">' +
                '<label for="health-date">Select date</label>' +
                '<input type="date" id="health-date" value="' +
                esc(selectedDate) + '" min="' +
                esc(availableDates[0] || "") + '" max="' +
                esc(availableDates[availableDates.length - 1] || "") +
                '">' +
              '</div>' +
            '</div>' +

            (dayRows.length
              ? '<div id="health-actual-predicted-chart" class="chart-wrap tall"></div>' +
                '<p class="muted small">Showing ' + dayRows.length +
                ' historical test readings for ' + esc(selectedDate) +
                '. Both lines use the same timestamps.</p>'
              : '<p class="muted">No evaluation readings are available for this date.</p>'
            ) +

            '<p class="muted small">Actual generation is measured in the historical dataset. Predicted generation is produced by the existing Random Forest model for the same test timestamps.</p>' +
          '</section>' +

          '<section class="panel">' +
            '<div class="health-section-heading">' +
              '<div><h2>Readings requiring review</h2>' +
              '<p class="muted small">Flagged readings for the selected day only.</p></div>' +
            '</div>' +

            '<div class="table-scroll">' +
              '<table><thead><tr>' +
                '<th>Timestamp</th>' +
                '<th>Actual (kW)</th>' +
                '<th>Predicted (kW)</th>' +
                '<th>Deviation (kW)</th>' +
                '<th>Deviation flag</th>' +
                '<th>Environment flag</th>' +
              '</tr></thead><tbody>' +
                (flaggedTable ||
                  '<tr><td colspan="6">No readings crossed the configured screening thresholds on this day.</td></tr>'
                ) +
              '</tbody></table>' +
            '</div>' +

            '<p class="muted small">Flags are screening signals, not confirmed equipment faults.</p>' +
          '</section>'

        : '<section class="panel">' +
            '<h2>Historical model evaluation unavailable</h2>' +
            '<p class="error-text">' +
              esc(apiConnection.message ||
                "No evaluation records were returned by the backend.") +
            '</p>' +
            '<p class="muted small">Confirm that the backend starts successfully and that the plant CSV datasets and trained model file are present.</p>' +
          '</section>'
      ) +

    '</div>';

  const refresh = root.querySelector("#health-refresh");

  if (refresh) {
    refresh.addEventListener("click", async function () {
      refresh.disabled = true;
      refresh.textContent = "Refreshing...";
      await loadForecasts();
      if (typeof renderApp === "function") renderApp();
    });
  }

  const dateInput = root.querySelector("#health-date");

  if (dateInput) {
    dateInput.addEventListener("change", function () {
      healthSelectedDates[plantKey] = dateInput.value;
      renderHealth(root);
    });
  }

  if (ready && dayRows.length) {
    const actualPredicted = root.querySelector(
      "#health-actual-predicted-chart"
    );

    if (actualPredicted) {
      drawChart(actualPredicted, {
        type: "line",
        data: chartData,
        xKey: "time",
        xInterval: Math.max(0, Math.floor(chartData.length / 12)),
        yUnit: " kW",
        legend: true,
        series: [
          {
            key: "actual",
            name: "Actual generation",
            kind: "line",
            color: COLORS.gen,
            width: 2.4
          },
          {
            key: "predicted",
            name: "Predicted generation",
            kind: "line",
            color: COLORS.pred,
            dashed: "5 4",
            width: 2
          }
        ]
      });
    }
  }
}
