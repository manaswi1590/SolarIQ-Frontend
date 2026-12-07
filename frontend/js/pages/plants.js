
// Plant Management: list of plants (Select / Edit / Register new)

function initPlantManagement() {
}

function renderPlantManagement(root) {
  let plants = state.plants || [];
  let cards = "";

  let typeColor = {
    house: "#6f9fbf",
    school: "#e2a63b",
    hospital: "#d2584c"
  };

  for (let i = 0; i < plants.length; i++) {
    let p = plants[i];
    let consumers = p.consumers || [];
    let metrics = getPlantMetrics(p);

    // Count consumers and calculate their total peak kW
    let count = { house: 0, school: 0, hospital: 0 };
    let peak = { house: 0, school: 0, hospital: 0 };

    for (let c = 0; c < consumers.length; c++) {
      let type = consumers[c].type;

      if (count[type] !== undefined) {
        count[type]++;
        peak[type] += Number(consumers[c].peakKw || 0);
      }
    }

    // Select button
    let action = p.id === state.selectedPlantId
      ? chip("ok", "Selected")
      : '<button class="button button-outline button-small" data-select="' +
          esc(p.id) + '">Select</button>';

    // Consumer type summary
    let legend = "";

    for (let t = 0; t < TYPES.length; t++) {
      let type = TYPES[t];

      legend +=
        '<span style="--c:' + typeColor[type] + '">' +
          TYPE_LABEL[type] + ": " +
          count[type] + " · " +
          peak[type] + " kW" +
        "</span>";
    }

    // Plant details
    let plantDetails = [
      ["Backend Plant ID", p.backendId || "Not linked"],
      ["Capacity", p.capacity ? p.capacity + " kW" : "Not provided"],
      ["Commissioned", p.commissioningDate || "Not provided"],
      ["Inverters", p.inverterCount || "Not provided"],
      ["Panels", p.panelCount || "Not provided"],
      [
        "Tilt / azimuth",
        p.tiltAngle !== "" &&
        p.tiltAngle !== undefined &&
        p.azimuthAngle !== "" &&
        p.azimuthAngle !== undefined
          ? p.tiltAngle + "° / " + p.azimuthAngle + "°"
          : "Not provided"
      ],
      ["Connected consumers", consumers.length]
    ];

    let plantDetailsHtml = '<div class="kv">';

    for (let d = 0; d < plantDetails.length; d++) {
      plantDetailsHtml +=
        "<div>" +
          "<span>" + esc(plantDetails[d][0]) + "</span>" +
          "<b>" + esc(plantDetails[d][1]) + "</b>" +
        "</div>";
    }

    // Model metrics
    if (metrics) {
      plantDetailsHtml +=
        "<div>" +
          "<span>Model R² score</span>" +
          "<b>" + (Number(metrics.R2) * 100).toFixed(2) + "%</b>" +
        "</div>" +
        "<div>" +
          "<span>Model MAE</span>" +
          "<b>" + Number(metrics.MAE).toFixed(2) + " kW</b>" +
        "</div>";
    }

    plantDetailsHtml += "</div>";

    // Plant card
    cards += panel(
      esc(p.name),
      action,
      '<p class="muted">' + esc(p.location) + "</p>" +
      plantDetailsHtml +
      '<div class="consumer-legend">' + legend + "</div>" +
      '<div class="plant-actions">' +
        '<button class="button button-outline button-small" data-edit="' +
          esc(p.id) + '">Edit plant</button>' +
        '<button class="button button-outline button-small" data-delete="' +
          esc(p.id) + '">Delete plant</button>' +
      "</div>"
    );
  }

  // Render page
  root.innerHTML =
    '<div class="page-content">' +
      '<div class="page-title">' +
        "<h1>Plant Management</h1>" +
        "<p>Register and update plants, capacity, location, inverters and connected consumers.</p>" +
      "</div>" +

      '<div class="plant-list">' +
        cards +

        '<button class="panel" id="register-new" ' +
          'style="cursor:pointer;display:grid;place-items:center;min-height:220px;border-style:dashed">' +
          '<span style="display:grid;place-items:center;gap:8px;font-weight:800">' +
            icon("plus", 26) +
            " Register new plant" +
          "</span>" +
        "</button>" +

      "</div>" +
    "</div>";

  // Select plant
  let selectButtons = $$("[data-select]", root);

  for (let s = 0; s < selectButtons.length; s++) {
    selectButtons[s].addEventListener("click", function () {
      setSelectedPlantId(this.getAttribute("data-select"));
    });
  }

  // Edit plant
  let editButtons = $$("[data-edit]", root);

  for (let e = 0; e < editButtons.length; e++) {
    editButtons[e].addEventListener("click", function () {
      plantFormId = this.getAttribute("data-edit");
      navigate("/plants/edit");
    });
  }

  // Delete plant from the shared database.
  let deleteButtons = $$("[data-delete]", root);
  for (let d = 0; d < deleteButtons.length; d++) {
    deleteButtons[d].addEventListener("click", function () {
      deletePlant(this.getAttribute("data-delete"));
    });
  }

  // Register new plant
  $("#register-new").addEventListener("click", function () {
    plantFormId = undefined;
    navigate("/plants/new");
  });
}
