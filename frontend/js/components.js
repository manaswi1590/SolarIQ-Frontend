// Sidebar and header (shown on every page).
let sidebarLinks = [
  { to: "/dashboard", label: "Dashboard", iconName: "layout-dashboard" },
  { to: "/forecasting", label: "Forecasting & Generation", iconName: "chart-line" },
  { to: "/health", label: "Plant Health & Maintenance", iconName: "wrench" },
  { to: "/optimization", label: "Energy Optimization", iconName: "zap" },
  { to: "/plants", label: "Plant Management", iconName: "factory" }
];

function renderSidebar(path) {
  let el = $("#sidebar");
  let open = state.sidebarOpen;
  el.className = "sidebar" + (open ? " open" : "");

  let links = "";
  for (let i = 0; i < sidebarLinks.length; i++) {
    let l = sidebarLinks[i];
    // a link is active on its own page and on its sub pages (/plants/new ...)
    let active = path === l.to;
    // the plant form pages belong to the Plant Management menu item
    if (l.to === "/plants" && (path === "/plants/new" || path === "/plants/edit")) { active = true; }
    links += '<a href="#' + l.to + '" title="' + esc(l.label) + '" class="' + (active ? "nav-link active" : "nav-link") + '">' +
      icon(l.iconName, 18) + (open ? "<span>" + esc(l.label) + "</span>" : "") + "</a>";
  }

  el.innerHTML =
    '<div class="brand">' +
      '<div class="brand-mark">' + icon("sun", 21) + "</div>" +
      (open ? "<div><strong>SolarIQ</strong><small>Administrator Dashboard</small></div>" : "") +
    "</div>" +
    '<nav class="nav-links">' + links + "</nav>" +
    '<button class="sidebar-toggle" id="sidebar-toggle" aria-label="Toggle sidebar">' + icon(open ? "chevron-left" : "chevron-right", 17) + "</button>";

  // EVENT: click on the arrow button opens / closes the sidebar
  $("#sidebar-toggle").addEventListener("click", () => {
    state.sidebarOpen = !state.sidebarOpen;
    renderSidebar(path);
  });
}

let headerTitles = {
  "/dashboard": "Dashboard",
  "/forecasting": "Forecasting & Generation Analysis",
  "/health": "Plant Health & Predictive Maintenance",
  "/optimization": "Energy Optimization & Management",
  "/plants": "Plant Management",
  "/plants/new": "Plant Management",
  "/plants/edit": "Plant Management"
};

function renderHeader(path) {
  let title = headerTitles[path];
  let count = openAlertCount();

  let plantSelect = "";
  // these pages show one plant, so they get the plant drop-down
  if (path === "/forecasting" || path === "/health" || path === "/optimization") {
    plantSelect = '<select class="pill-select" id="plant-select" aria-label="Select plant">';
    for (let i = 0; i < state.plants.length; i++) {
      let p = state.plants[i];
      plantSelect += '<option value="' + esc(p.id) + '" ' + (p.id === state.selectedPlantId ? "selected" : "") + ">" + esc(p.name) + " · " + esc(p.capacity) + " kW</option>";
    }
    plantSelect += "</select>";
  }

  $("#header").innerHTML =
    '<div class="crumb">' + icon("layout-grid", 15) + " " + esc(title) + "</div>" +
    '<div class="header-actions">' +
      plantSelect +
      '<a href="#/health" class="bell" aria-label="Alerts">' + icon("bell", 18) + (count > 0 ? "<b>" + count + "</b>" : "") + "</a>" +
      '<button class="button button-primary" id="add-new">' + icon("plus", 16) + " Add New</button>" +
    "</div>";

  let select = $("#plant-select");
  // EVENT: 'this' is the <select> element that fired the event, so this.value is the chosen plant
  if (select) {
    select.addEventListener("change", function () { setSelectedPlantId(this.value); });
  }
  $("#add-new").addEventListener("click", () => { navigate("/plants/new"); });
}
