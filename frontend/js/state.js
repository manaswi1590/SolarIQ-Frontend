// Application state.
// One plain object holds everything. When something changes we call a setter
// below, which updates state and redraws the page.
let state = {
  // the lists (they start with the values from data.js)
  plants: starterPlants,
  inspections: starterInspections,
  alerts: starterAlerts,
  schedules: starterSchedules,
  // only kept while the page is open
  scenarios: {},              // plantId -> scenario id
  slot: currentSlot(),        // current local 15-minute slot (0..95)
  selectedPlantId: "",
  sidebarOpen: false,
  // calculated from the values above (see recompute)
  calendarHoliday: "",
  model: {},                  // plantId -> { flags, day }
  analysis: {}                // plantId -> result of analyse()
};
if (state.plants.length > 0) { state.selectedPlantId = state.plants[0].id; }

// Name of the school holiday covering today (calendar entry or weekend), or "".
function holidayToday(schedules) {
  let now = new Date();
  let iso = todayLocalIso();
  for (let i = 0; i < schedules.length; i++) {
    let s = schedules[i];
    let last = s.end || s.start;
    if (s.start <= iso && iso <= last) { return s.kind + ": " + s.name; }
  }
  if (now.getDay() === 0 || now.getDay() === 6) { return "Weekend"; }
  return "";
}

function getSelectedPlant() {
  let plant = findById(state.plants, state.selectedPlantId);
  return plant || null;
}

function openAlertCount() {
  let count = 0;
  for (let i = 0; i < state.alerts.length; i++) {
    if (state.alerts[i].status === "Open") { count++; }
  }
  return count;
}

// CALLBACK: forEachPlant gets a function and calls it once for every plant.
const forEachPlant = (callback) => {
  for (let i = 0; i < state.plants.length; i++) {
    callback(state.plants[i]);
  }
};

// The first plant in the list that is not 'plant' (or null when there is only one plant).
const findOtherPlant = (plant) => {
  for (let i = 0; i < state.plants.length; i++) {
    if (state.plants[i].id !== plant.id) { return state.plants[i]; }
  }
  return null;
};

// Recompute only derived calendar state; measurement data comes from the API.
function recompute() {
  state.calendarHoliday = holidayToday(state.schedules);
  state.model = {};
  state.analysis = {};
  // No client-side simulation: only API responses may populate measured or
  // predicted generation values. Until then, pages render explicit empty states.
}


// ---- setters ---------------------------------------------------------------
// 'key' is a string (call by value). 'newList' is an array (call by reference):
// the page builds or changes the array, then hands it over to be saved.
function setSaved(key, newList, rerender) {
  state[key] = newList;
  recompute();
  if (rerender !== false) { renderApp(); }
}
function setPlants(list, rerender) { setSaved("plants", list, rerender); }
function setInspections(list, rerender) { setSaved("inspections", list, rerender); }
function setAlerts(list, rerender) { setSaved("alerts", list, rerender); }
function setSchedules(list, rerender) { setSaved("schedules", list, rerender); }

function setScenarios(newScenarios) {
  state.scenarios = newScenarios;
  recompute();
  renderApp();
}

// 'value' is a number: passed BY VALUE.
function setSlot(value, rerender) {
  state.slot = value;
  recompute();
  if (rerender !== false) { renderApp(); }
}

function setSelectedPlantId(id) {
  state.selectedPlantId = id;
  renderApp();
}

function navigate(path) {
  location.hash = "#" + path;
}

// Called by the plant form: edit an existing plant or register a new one.
// 'data' is an object (call by reference) - we read it and copy its fields.

async function savePlant(data) {
  const existing = data.id ? findById(state.plants, data.id) : null;
  const backendId = existing && existing.backendId
    ? Number(existing.backendId)
    : (data.id && String(data.id).indexOf("plant-db-") === 0
        ? Number(String(data.id).slice(9))
        : null);

  const payload = {
    name: data.name,
    location: data.location,
    capacity_mw: data.capacity === "" || data.capacity == null
      ? null : Number(data.capacity) / 1000,
    commissioning_date: data.commissioningDate || null,
    inverter_count: data.inverterCount === "" || data.inverterCount == null
      ? null : Number(data.inverterCount),
    panel_count: data.panelCount === "" || data.panelCount == null
      ? null : Number(data.panelCount),
    tilt_angle: data.tiltAngle === "" || data.tiltAngle == null
      ? null : Number(data.tiltAngle),
    azimuth_angle: data.azimuthAngle === "" || data.azimuthAngle == null
      ? null : Number(data.azimuthAngle)
  };

  try {
    const saved = backendId
      ? await apiSend("/plants/" + encodeURIComponent(backendId), "PATCH", payload)
      : await apiSend("/plants", "POST", payload);

    const mapped = mapBackendPlant(saved);
    // Consumer profiles are currently browser-session data; the provided
    // database schema has no consumer table.
    mapped.consumers = data.consumers || (existing && existing.consumers) || [];

    const next = (state.plants || []).filter(function (plant) {
      return Number(plant.backendId) !== Number(mapped.backendId);
    });
    next.push(mapped);

    setPlants(next, false);
    state.selectedPlantId = mapped.id;
    navigate("/plants");
    if (typeof renderApp === "function") renderApp();
  } catch (error) {
    window.alert("Could not save plant to SolarIQ Database: " + error.message);
  }
}


// Delete a plant from TiDB and refresh the visible plant list.
async function deletePlant(plantId) {
  const plant = findById(state.plants, plantId);
  if (!plant || !plant.backendId) {
    window.alert("This plant is not linked to a database record.");
    return;
  }

  const confirmed = window.confirm(
    'Delete "' + plant.name + '" from the shared SolarIQ database? ' +
    "This cannot be undone."
  );
  if (!confirmed) return;

  try {
    await apiSend("/plants/" + encodeURIComponent(plant.backendId), "DELETE");
    const remaining = state.plants.filter(function (item) {
      return Number(item.backendId) !== Number(plant.backendId);
    });
    setPlants(remaining, false);
    if (state.selectedPlantId === plantId) {
      state.selectedPlantId = remaining.length ? remaining[0].id : "";
    }
    renderApp();
  } catch (error) {
    window.alert("Could not delete plant: " + error.message);
  }
}


recompute();
