// Small helper functions used by every other file (loaded first).
// Basic JavaScript: let, functions, arrow functions, if, for loops, strings, arrays, objects.
//
// CALL BY VALUE vs CALL BY REFERENCE (used all through this project)
//   * numbers, strings, true/false are passed BY VALUE  -> the function gets a copy,
//     changing it inside the function does not change the caller's variable.
//   * arrays and objects are passed BY REFERENCE        -> the function gets the SAME
//     array/object, so changing it inside the function changes the original too.

// Two digits: 7 -> "07"   (ARROW FUNCTION)
const pad2 = (n) => {
  let s = String(n);
  if (s.length < 2) { s = "0" + s; }
  return s;
};

// CALL BY VALUE: 'obj' is only used to READ, we build and return a brand new object.
function copyObject(obj) {
  let result = {};
  for (let key in obj) { result[key] = obj[key]; }
  return result;
}

// CALL BY REFERENCE: 'target' is changed in place (the caller's object gets the new fields).
function mergeInto(target, source) {
  for (let key in source) { target[key] = source[key]; }
  return target;
}

// Find the object with this id inside an array (returns null when not found).
function findById(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) { return list[i]; }
  }
  return null;
}

// Biggest value of one field in an array of objects.
function maxOf(list, key) {
  let best = -Infinity;
  for (let i = 0; i < list.length; i++) {
    if (list[i][key] > best) { best = list[i][key]; }
  }
  return best;
}

// Sum of one field in an array of objects.
function sumOf(list, key) {
  let total = 0;
  for (let i = 0; i < list.length; i++) { total += list[i][key]; }
  return total;
}

// Today's date as "YYYY-MM-DD" (local time).
function todayLocalIso() {
  let now = new Date();
  return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
}

// Make a new array with the same items (a copy).
function copyList(list) {
  let result = [];
  for (let i = 0; i < list.length; i++) { result.push(list[i]); }
  return result;
}

// Make a new array: all items of 'first', then all items of 'second'.
function joinLists(first, second) {
  let result = [];
  for (let i = 0; i < first.length; i++) { result.push(first[i]); }
  for (let j = 0; j < second.length; j++) { result.push(second[j]); }
  return result;
}

// Make a new array without the item at position 'index'.
function removeAt(list, index) {
  let result = [];
  for (let i = 0; i < list.length; i++) {
    if (i !== index) { result.push(list[i]); }
  }
  return result;
}
