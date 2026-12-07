// Register a new plant / edit an existing plant (+ its consumers)
function blankPlant() {
  return { name: "", location: "", capacity: "", commissioningDate: "", inverterCount: "", panelCount: "", tiltAngle: "", azimuthAngle: "", consumers: [] };
}

let plantFormId = undefined;   // id of the plant being edited (set by the Edit button), undefined for "new"
let plantForm = blankPlant();

// runs when the page is opened: fill the form with the plant being edited
function initPlantForm() {
  let existing = findById(state.plants, plantFormId);
  if (existing) {
    // CALL BY REFERENCE: if we used 'existing' directly, typing in the form would change the
    // saved plant before the user clicks Save. So we make COPIES (new objects) to edit.
    plantForm = copyObject(existing);
    plantForm.consumers = [];
    let old = existing.consumers || [];
    for (let i = 0; i < old.length; i++) { plantForm.consumers.push(copyObject(old[i])); }
  } else {
    plantForm = blankPlant();
  }
}

function plantFormConsumerRowsHtml() {
  let html = "";
  let list = plantForm.consumers;
  for (let idx = 0; idx < list.length; idx++) {
    let c = list[idx];
    html +=
      '<div class="consumer-row">' +
        '<select data-idx="' + idx + '" data-field="type" aria-label="Consumer type">' +
          '<option value="house" ' + (c.type === "house" ? "selected" : "") + ">House</option>" +
          '<option value="school" ' + (c.type === "school" ? "selected" : "") + ">School</option>" +
          '<option value="hospital" ' + (c.type === "hospital" ? "selected" : "") + ">Hospital</option>" +
        "</select>" +
        '<input data-idx="' + idx + '" data-field="name" value="' + esc(c.name) + '" placeholder="Name / cluster" aria-label="Name" required />' +
        '<input type="number" min="0" step="0.1" data-idx="' + idx + '" data-field="peakKw" value="' + esc(c.peakKw) + '" placeholder="Peak kW" aria-label="Peak kW" required />' +
        '<input type="number" min="1" data-idx="' + idx + '" data-field="units" value="' + esc(c.units) + '" placeholder="Units" aria-label="Units" />' +
        '<button type="button" class="icon-btn" data-remove="' + idx + '" aria-label="Remove consumer">' + icon("trash-2", 15) + "</button>" +
      "</div>";
  }
  return html;
}

// Draw only the consumer rows, then attach a click event to each trash button.
function plantFormDrawConsumerRows() {
  let rowsEl = $("#consumer-rows");
  rowsEl.innerHTML = plantFormConsumerRowsHtml();
  let removeButtons = $$("[data-remove]", rowsEl);
  for (let i = 0; i < removeButtons.length; i++) {
    removeButtons[i].addEventListener("click", function () {
      // 'this' = the clicked trash button; its data-remove holds the row number
      plantForm.consumers = removeAt(plantForm.consumers, Number(this.getAttribute("data-remove")));
      plantFormDrawConsumerRows();
    });
  }
}

function renderPlantForm(root) {
  let existing = findById(state.plants, plantFormId);
  let f = plantForm;

  root.innerHTML =
    '<div class="page-content">' +
      "<div>" +
        '<button class="back-link" id="back-btn">' + icon("arrow-left", 16) + " Back to Plant Management</button>" +
        '<div class="page-title" style="margin-top:0"><h1>' + (existing ? "Edit " + esc(existing.name) : "Register New Plant") + "</h1><p>Plant details, inverters and the consumers it supplies.</p></div>" +
      "</div>" +
      '<form id="plant-form">' +
        '<section class="panel form-section">' +
          "<h3>" + icon("sun", 17) + " Plant information</h3>" +
          '<div class="form-grid">' +
            '<label class="field">Plant name *<input name="name" value="' + esc(f.name) + '" required placeholder="Plant 3" /></label>' +
            '<label class="field">Location *<input name="location" value="' + esc(f.location) + '" required placeholder="City, State" /></label>' +
            '<label class="field">Capacity (kW) *<input type="number" min="0" step="0.1" name="capacity" value="' + esc(f.capacity) + '" required /></label>' +
            '<label class="field">Commissioning date<input type="date" name="commissioningDate" value="' + esc(f.commissioningDate) + '" /></label>' +
          "</div>" +
        "</section>" +
        '<section class="panel form-section">' +
          "<h3>" + icon("settings-2", 17) + " Technical details &amp; inverters</h3>" +
          '<div class="form-grid four">' +
            '<label class="field">Inverter count<input type="number" min="1" name="inverterCount" value="' + esc(f.inverterCount) + '" /></label>' +
            '<label class="field">Panel count<input type="number" min="0" name="panelCount" value="' + esc(f.panelCount) + '" /></label>' +
            '<label class="field">Tilt angle (°)<input type="number" min="0" max="90" name="tiltAngle" value="' + esc(f.tiltAngle) + '" /></label>' +
            '<label class="field">Azimuth angle (°)<input type="number" min="0" max="360" name="azimuthAngle" value="' + esc(f.azimuthAngle) + '" /></label>' +
          "</div>" +
        "</section>" +
        '<section class="panel form-section">' +
          "<h3>" + icon("users", 17) + " Connected consumers</h3>" +
          '<p class="muted small" style="margin-bottom:12px">Houses, schools and hospitals supplied by this plant. Peak load (kW) sets each consumer\'s demand scale.</p>' +
          '<div id="consumer-rows"></div>' +
          '<button type="button" class="button button-outline button-small" id="add-consumer">' + icon("plus", 14) + " Add consumer</button>" +
        "</section>" +
        '<div class="form-actions">' +
          '<button type="button" class="button button-outline" id="cancel-btn">Cancel</button>' +
          '<button class="button button-primary">' + (existing ? "Update plant" : "Save plant") + "</button>" +
        "</div>" +
      "</form>" +
    "</div>";

  plantFormDrawConsumerRows();
  let formEl = $("#plant-form");

  // EVENT: typing in any field. The event object 'e' tells us which field: e.target.
  // We save the text into plantForm (no redraw, so the cursor stays put).
  formEl.addEventListener("input", (e) => {
    let t = e.target;
    let field = t.getAttribute("data-field");
    if (t.name) {
      plantForm[t.name] = t.value;                                                  // plant fields
    } else if (field) {
      plantForm.consumers[Number(t.getAttribute("data-idx"))][field] = t.value;     // consumer rows
    }
  });

  // EVENT: "Add consumer" button
  $("#add-consumer").addEventListener("click", () => {
    plantForm.consumers.push({ id: "c-" + Date.now(), type: "house", name: "", peakKw: "", units: 1 });
    plantFormDrawConsumerRows();
  });

  $("#back-btn").addEventListener("click", () => { navigate("/plants"); });
  $("#cancel-btn").addEventListener("click", () => { navigate("/plants"); });

  // EVENT: submit. Turn the text values into numbers and save.
  formEl.addEventListener("submit", (e) => {
    e.preventDefault();                 // stop the browser from reloading the page
    let form = plantForm;
    let data = copyObject(form);
    data.id = existing ? existing.id : undefined;
    data.capacity = Number(form.capacity);
    data.inverterCount = Number(form.inverterCount);
    data.panelCount = Number(form.panelCount);
    data.tiltAngle = Number(form.tiltAngle);
    data.azimuthAngle = Number(form.azimuthAngle);
    data.consumers = [];
    for (let i = 0; i < form.consumers.length; i++) {
      let c = copyObject(form.consumers[i]);
      c.peakKw = Number(c.peakKw) || 0;
      c.units = Number(c.units) || 1;
      data.consumers.push(c);
    }
    savePlant(data);
  });
}

