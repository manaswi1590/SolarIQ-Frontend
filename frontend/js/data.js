
// SolarIQ plant profiles.
// These are the two plants supported by the trained Random Forest model.
// Technical details not supplied by the dataset are intentionally left blank.

function sharedInstitutions() {
  return [];
}

let starterPlants = [
  {
    id: "plant-1",
    backendId: 4135001,
    name: "Plant 1",
    location: "Not provided by dataset",
    capacity: "",
    commissioningDate: "",
    inverterCount: "",
    panelCount: "",
    tiltAngle: "",
    azimuthAngle: "",
    consumers: []
  },
  {
    id: "plant-2",
    backendId: 4136001,
    name: "Plant 2",
    location: "Not provided by dataset",
    capacity: "",
    commissioningDate: "",
    inverterCount: "",
    panelCount: "",
    tiltAngle: "",
    azimuthAngle: "",
    consumers: []
  }
];

// No fabricated alerts, inspections or school schedules.
let starterSchedules = [];
let starterInspections = [];
let starterAlerts = [];

// Model scores are populated only from the live API.
let modelResults = {};

let inspectionTypes = [
  "Routine",
  "Inverter Check",
  "Panel Cleaning",
  "Electrical Safety",
  "Thermal Scan"
];

let holidayKinds = [
  "Weekend",
  "Festival",
  "Holiday",
  "Vacation"
];
