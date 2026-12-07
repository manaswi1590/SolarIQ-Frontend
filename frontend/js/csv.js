// CSV helpers: build a CSV text, download it, and read an uploaded CSV.

// ["a", "b", "c"]  ->  "a,b,c"
function makeLine(cells) {
  let line = "";
  for (let i = 0; i < cells.length; i++) {
    if (i > 0) { line += ","; }
    line += cells[i];
  }
  return line;
}

// headers = array of text, rows = array of arrays (both passed BY REFERENCE, only read here)
function toCsv(headers, rows) {
  let text = makeLine(headers);
  for (let i = 0; i < rows.length; i++) {
    text += "\n" + makeLine(rows[i]);
  }
  return text;
}

// Make the browser download a file.
function downloadCsv(filename, text) {
  let link = document.createElement("a");
  link.href = "data:text/csv;charset=utf-8," + encodeURIComponent(text);
  link.download = filename;
  link.click();
}

// Read CSV text. First line = headers.
// Returns { headers: [...], rows: [ {..}, {..} ] }
function parseCsv(text) {
  // step 1: cut the text into lines, and every line into cells
  let lines = [];
  let cells = [];
  let cell = "";
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n") {
      cells.push(cell);
      lines.push(cells);
      cells = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  cells.push(cell);
  lines.push(cells);

  // step 2: keep only the lines that are not empty
  let goodLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 1 || lines[i][0] !== "") { goodLines.push(lines[i]); }
  }
  if (goodLines.length === 0) { return { headers: [], rows: [] }; }

  // step 3: first line = headers, every other line = one object
  let headers = goodLines[0];
  let rows = [];
  for (let r = 1; r < goodLines.length; r++) {
    let o = {};
    for (let c = 0; c < headers.length; c++) {
      let value = goodLines[r][c];
      if (value !== undefined && value !== "" && !isNaN(Number(value))) { value = Number(value); }
      o[headers[c]] = value;
    }
    rows.push(o);
  }
  return { headers: headers, rows: rows };
}
