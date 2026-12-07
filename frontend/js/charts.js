// A small chart drawer written with plain JavaScript + SVG.
//
//   drawChart(containerElement, {
//     type: "line" | "bar" | "composed",
//     data: [ { label: "10:00", Actual: 12, ... }, ... ],
//     xKey: "label",            // which field is the x-axis label
//     xInterval: 7,             // show every 8th label (leave out = automatic)
//     yUnit: " kW", yWidth: 58, // text added to y numbers, width kept for them
//     margin: { top: 8, right: 10, left: -8, bottom: 0 },
//     legend: true,
//     refLineX: "10:15",        // optional vertical dashed line at this x label
//     series: [ { key, name, kind: "line" | "bar" | "area", color, dashed, width,
//                 stackId, fillOpacity } ]
//   });
//
// 'container' and 'cfg' are passed BY REFERENCE: the chart is drawn into the same
// element the page gave us, and the config object is remembered for window resize.
let liveCharts = [];   // every chart on the screen: { container, cfg }

function drawChart(container, cfg) {
  let found = false;
  for (let i = 0; i < liveCharts.length; i++) {
    if (liveCharts[i].container === container) {
      liveCharts[i].cfg = cfg;      // same box, new settings
      found = true;
    }
  }
  if (!found) { liveCharts.push({ container: container, cfg: cfg }); }
  renderChart(container, cfg);
}

// EVENT: when the browser window is resized, draw every chart again.
window.addEventListener("resize", () => {
  for (let i = 0; i < liveCharts.length; i++) {
    // skip charts whose page was already replaced by another page
    if (document.body.contains(liveCharts[i].container)) {
      renderChart(liveCharts[i].container, liveCharts[i].cfg);
    }
  }
});

// Round numbers for the y-axis (0, 100, 200 ...). We try the steps 1, 2, 5, 10, 20, 50, 100 ...
// until there are at most 5 gaps between the lowest and highest number.
function makeTicks(min, max) {
  let multipliers = [1, 2, 5];
  let count = 0;
  let step = 1;
  while ((max - min) / step > 5) {
    count++;
    step = multipliers[count % 3] * Math.pow(10, Math.floor(count / 3));
  }
  let ticks = [];
  for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step; v += step) {
    ticks.push(v);
  }
  return ticks;
}

// "x,y x,y x,y" text for an SVG line or area, from a list of points
function pointsToPath(points) {
  let d = "M" + points[0].x + "," + points[0].y;
  for (let i = 1; i < points.length; i++) { d += " L" + points[i].x + "," + points[i].y; }
  return d;
}

function renderChart(container, cfg) {
  let W = container.clientWidth;
  let H = container.clientHeight;
  if (!W || !H) { return; }

  let data = cfg.data || [];
  let series = cfg.series || [];
  let n = data.length;
  let showLegend = cfg.legend !== false && series.length > 0;
  let svgH = showLegend ? H - 26 : H;
  let i, j;

  // drawing area (the plot) inside the svg
  let m = mergeInto({ top: 8, right: 10, left: -8, bottom: 0 }, cfg.margin || {});
  let yWidth = (cfg.yWidth === undefined) ? 60 : cfg.yWidth;
  let left = Math.max(yWidth + m.left, 26);
  let right = W - m.right;
  let top = m.top;
  let bottom = svgH - m.bottom - 30;       // 30 px kept for the x-axis labels
  let isBar = cfg.type === "bar";

  // ---- find the lowest and highest value (stacked series are added together)
  let yMin = 0;
  let yMax = 0;
  for (i = 0; i < n; i++) {
    let stackTotal = 0;
    for (j = 0; j < series.length; j++) {
      let value = Number(data[i][series[j].key]) || 0;
      if (series[j].stackId) {
        stackTotal += value;
        yMax = Math.max(yMax, stackTotal);
      } else {
        yMax = Math.max(yMax, value);
        yMin = Math.min(yMin, value);
      }
    }
  }
  if (yMax === 0 && yMin === 0) { yMax = 1; }
  let ticks = makeTicks(yMin, yMax);
  let scaleMin = ticks[0];
  let scaleMax = ticks[ticks.length - 1];

  // value -> y pixel, index -> x pixel
  function yAt(v) { return bottom - ((v - scaleMin) / (scaleMax - scaleMin)) * (bottom - top); }
  let band = n ? (right - left) / n : 0;       // width of one slot (used by bars)
  function xAt(index) {
    if (isBar) { return left + band * (index + 0.5); }
    if (n > 1) { return left + ((right - left) * index) / (n - 1); }
    return (left + right) / 2;
  }

  let svg = "";

  // ---- grid lines + y-axis numbers
  for (i = 0; i < ticks.length; i++) {
    let y = yAt(ticks[i]);
    svg += '<line x1="' + left + '" x2="' + right + '" y1="' + y + '" y2="' + y + '" stroke="#eef1ea" />';
    svg += '<line x1="' + (left - 6) + '" x2="' + left + '" y1="' + y + '" y2="' + y + '" stroke="#666" />';
    svg += '<text x="' + (left - 9) + '" y="' + (y + 3.5) + '" text-anchor="end" font-size="10" fill="#666">' + ticks[i] + (cfg.yUnit || "") + "</text>";
  }
  svg += '<line x1="' + left + '" x2="' + left + '" y1="' + top + '" y2="' + bottom + '" stroke="#666" />';
  svg += '<line x1="' + left + '" x2="' + right + '" y1="' + bottom + '" y2="' + bottom + '" stroke="#666" />';

  // ---- x-axis labels (not every one, otherwise they overlap)
  let step;
  if (cfg.xInterval !== undefined) { step = cfg.xInterval + 1; }
  else { step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((right - left) / 70)))); }
  for (i = 0; i < n; i += step) {
    let x = xAt(i);
    let anchor = "middle";
    if (x > W - 22) { anchor = "end"; }          // keep the last label inside the chart
    svg += '<line x1="' + x + '" x2="' + x + '" y1="' + bottom + '" y2="' + (bottom + 6) + '" stroke="#666" />';
    svg += '<text x="' + x + '" y="' + (bottom + 19) + '" text-anchor="' + anchor + '" font-size="10" fill="#666">' + esc(data[i][cfg.xKey]) + "</text>";
  }

  // ---- draw every series, in the order they are listed
  let barCount = 0;
  for (j = 0; j < series.length; j++) { if (series[j].kind === "bar") { barCount++; } }
  let barNumber = 0;                    // 0 for the first bar series, 1 for the second ...
  let stackBelow = [];                  // for stacked areas: height already used at each x

  for (j = 0; j < series.length; j++) {
    let s = series[j];

    if (s.kind === "bar") {
      let groupW = band * 0.8;
      let barW = (groupW - 2 * (barCount - 1)) / barCount;
      for (i = 0; i < n; i++) {
        let v = Number(data[i][s.key]) || 0;
        let bx = xAt(i) - groupW / 2 + barNumber * (barW + 2);
        let top1 = Math.min(yAt(0), yAt(v));
        let barH = Math.abs(yAt(v) - yAt(0));
        svg += '<rect x="' + bx + '" y="' + top1 + '" width="' + barW + '" height="' + barH + '" fill="' + s.color + '" />';
      }
      barNumber++;

    } else if (s.kind === "area") {
      let upper = [];
      let lower = [];
      for (i = 0; i < n; i++) {
        let below = 0;
        if (s.stackId && stackBelow[i]) { below = stackBelow[i]; }
        let top2 = below + (Number(data[i][s.key]) || 0);
        upper.push({ x: xAt(i), y: yAt(top2) });
        lower.push({ x: xAt(i), y: yAt(below) });
        if (s.stackId) { stackBelow[i] = top2; }
      }
      if (n > 1) {
        let fillOpacity = (s.fillOpacity === undefined) ? 0.6 : s.fillOpacity;
        let shape = pointsToPath(upper);          // along the top edge ...
        for (i = n - 1; i >= 0; i--) {            // ... then back along the bottom edge
          shape += " L" + lower[i].x + "," + lower[i].y;
        }
        svg += '<path d="' + shape + ' Z" fill="' + s.color + '" fill-opacity="' + fillOpacity + '" stroke="none" />';
        svg += '<path d="' + pointsToPath(upper) + '" fill="none" stroke="' + s.color + '" stroke-width="1" />';
      }

    } else {                             // a normal line
      let points = [];
      for (i = 0; i < n; i++) { points.push({ x: xAt(i), y: yAt(Number(data[i][s.key]) || 0) }); }
      if (n > 1) {
        let dash = s.dashed ? ' stroke-dasharray="' + s.dashed + '"' : "";
        svg += '<path d="' + pointsToPath(points) + '" fill="none" stroke="' + s.color + '" stroke-width="' + (s.width || 2) + '"' + dash + " />";
      }
    }
  }

  // ---- vertical reference line (for example "current time")
  if (cfg.refLineX !== undefined) {
    for (i = 0; i < n; i++) {
      if (String(data[i][cfg.xKey]) === String(cfg.refLineX)) {
        svg += '<line x1="' + xAt(i) + '" x2="' + xAt(i) + '" y1="' + top + '" y2="' + bottom + '" stroke="#1d2320" stroke-dasharray="2 3" />';
      }
    }
  }

  // ---- hover cursor (moved by the mouse event below)
  svg += '<rect class="chart-cursor-bar" x="0" y="' + top + '" width="' + band + '" height="' + (bottom - top) + '" fill="#ccc" fill-opacity="0.35" style="display:none" />';
  svg += '<line class="chart-cursor-line" x1="0" x2="0" y1="' + top + '" y2="' + bottom + '" stroke="#bbb" style="display:none" />';

  // ---- legend
  let legend = "";
  if (showLegend) {
    legend = '<div class="chart-legend">';
    for (j = 0; j < series.length; j++) {
      let swatch = series[j].kind === "line" ? "swatch-line" : "swatch-box";
      legend += '<span style="color:' + series[j].color + '"><i class="' + swatch + '" style="background:' + series[j].color + '"></i>' + esc(series[j].name || series[j].key) + "</span>";
    }
    legend += "</div>";
  }

  container.innerHTML = '<svg width="' + W + '" height="' + svgH + '" viewBox="0 0 ' + W + " " + svgH + '">' + svg + "</svg>" +
    legend + '<div class="chart-tip" style="display:none"></div>';

  // ---- tooltip
  let svgEl = container.querySelector("svg");
  let tip = container.querySelector(".chart-tip");
  let cursorLine = container.querySelector(".chart-cursor-line");
  let cursorBar = container.querySelector(".chart-cursor-bar");

  // EVENT: the mouse moves over the chart -> show the values of the nearest x position
  svgEl.addEventListener("mousemove", (e) => {
    if (n === 0) { return; }
    let box = svgEl.getBoundingClientRect();
    let mouseX = e.clientX - box.left;
    if (mouseX < left || mouseX > right) { hideTip(); return; }

    let k;
    if (isBar) { k = Math.floor((mouseX - left) / band); }
    else { k = Math.round(((mouseX - left) / (right - left)) * (n - 1)); }
    k = Math.max(0, Math.min(n - 1, k));

    let html = '<div class="chart-tip-label">' + esc(data[k][cfg.xKey]) + "</div>";
    for (let q = 0; q < series.length; q++) {
      html += '<div style="color:' + series[q].color + '">' + esc(series[q].name || series[q].key) + " : " + esc(data[k][series[q].key]) + "</div>";
    }
    // Optional extra values, such as deviation and review status, for detailed charts.
    let extraFields = cfg.tooltipFields || [];
    for (let q = 0; q < extraFields.length; q++) {
      let field = extraFields[q];
      let value = data[k][field.key];
      if (value !== undefined && value !== null && value !== "") {
        html += '<div>' + esc(field.label || field.key) + ' : ' + esc(String(value) + (field.suffix || "")) + '</div>';
      }
    }
    tip.innerHTML = html;
    tip.style.display = "block";
    let tipX = xAt(k) + 14;
    if (tipX + tip.offsetWidth > W) { tipX = xAt(k) - tip.offsetWidth - 14; }
    tip.style.left = Math.max(0, tipX) + "px";
    tip.style.top = Math.max(0, e.clientY - box.top - 20) + "px";

    if (isBar) {
      cursorBar.setAttribute("x", xAt(k) - band / 2);
      cursorBar.style.display = "";
    } else {
      cursorLine.setAttribute("x1", xAt(k));
      cursorLine.setAttribute("x2", xAt(k));
      cursorLine.style.display = "";
    }
  });

  function hideTip() {
    tip.style.display = "none";
    cursorLine.style.display = "none";
    cursorBar.style.display = "none";
  }
  // EVENT: the mouse leaves the chart -> hide the tooltip
  svgEl.addEventListener("mouseleave", hideTip);
}
