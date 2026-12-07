// Simple page navigation using the part of the URL after #.
let currentPath = "";

const allPaths = [
  "/dashboard", "/forecasting", "/health", "/optimization",
  "/plants", "/plants/new", "/plants/edit"
];

function getPath() {
  const path = location.hash.replace(/^#/, "");
  return allPaths.includes(path) ? path : "";
}

// Run a page's setup function when the user opens that page.
function initPage(path) {
  if (path === "/dashboard") initDashboard();
  else if (path === "/forecasting") initForecasting();
  else if (path === "/health") initHealth();
  else if (path === "/optimization") initOptimization();
  else if (path === "/plants") initPlantManagement();
  else if (path === "/plants/new") { plantFormId = undefined; initPlantForm(); }
  else if (path === "/plants/edit") initPlantForm();
}

// Draw the page selected by the URL.
function renderPage(path) {
  const root = $("#page");
  if (path === "/dashboard") renderDashboard(root);
  else if (path === "/forecasting") renderForecasting(root);
  else if (path === "/health") renderHealth(root);
  else if (path === "/optimization") renderOptimization(root);
  else if (path === "/plants") renderPlantManagement(root);
  else if (path === "/plants/new" || path === "/plants/edit") renderPlantForm(root);
}

// Redraw the shared layout and the current page.
function renderApp() {
  if (!currentPath) return;
  renderSidebar(currentPath);
  renderHeader(currentPath);
  renderPage(currentPath);
}

// Called when a menu link changes the URL.
function onRouteChange() {
  let path = getPath();
  if (!path) {
    location.hash = "#/dashboard";
    return;
  }
  if (path !== currentPath) initPage(path);
  currentPath = path;
  renderApp();
}

// Start the app, then load backend data in the background.
window.addEventListener("hashchange", onRouteChange);
onRouteChange();
loadForecasts();

// Load the shared plant list from TiDB through the Database API.
// The starter plant profiles remain visible if the database is temporarily unavailable.
loadDatabasePlants().catch(function (error) {
  console.error("Could not load plants from SolarIQ Database API:", error);
});
