// FastBill Icons - Inline SVG icons extracted from Lucide v1.84.0
// Each function returns an SVG string that can be embedded directly in HTML

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}, children = "") {
  let attrStr = "";
  for (const [key, value] of Object.entries(attrs)) {
    attrStr += ` ${key}="${String(value)}"`;
  }
  return `<${tag}${attrStr}>${children}</${tag}>`;
}

function path(d) {
  return svgEl("path", { d });
}

function circle(cx, cy, r, fill = "currentColor") {
  return svgEl("circle", { cx, cy, r, fill });
}

const DEFAULT_ATTRS = {
  xmlns: SVG_NS,
  width: "24",
  height: "24",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
};

function svg(innerHTML) {
  let attrStr = "";
  for (const [key, value] of Object.entries(DEFAULT_ATTRS)) {
    attrStr += ` ${key}="${value}"`;
  }
  return `<svg${attrStr}>${innerHTML}</svg>`;
}

// Scale icon - for Weigh button
// Source: lucide v1.84.0 const Scale
const scalePaths = [
  ["path", { d: "M12 3v18" }],
  ["path", { d: "m19 8 3 8a5 5 0 0 1-6 0zV7" }],
  ["path", { d: "M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1" }],
  ["path", { d: "m5 8 3 8a5 5 0 0 1-6 0zV7" }],
  ["path", { d: "M7 21h10" }],
];

function iconScale() {
  const children = scalePaths.map(([tag, attrs]) => svgEl(tag, attrs)).join("");
  return svg(children);
}

// Tag icon - for Discount button
// Source: lucide v1.84.0 const Tag
const tagPaths = [
  ["path", { d: "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" }],
  ["circle", { cx: "7.5", cy: "7.5", r: ".5", fill: "currentColor" }],
];

function iconTag() {
  const children = tagPaths.map(([tag, attrs]) => svgEl(tag, attrs)).join("");
  return svg(children);
}

// Package icon - for Stock button
// Source: lucide v1.84.0 const Package
const packagePaths = [
  ["path", { d: "M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" }],
  ["path", { d: "M12 22V12" }],
  ["polyline", { points: "3.29 7 12 12 20.71 7" }],
  ["path", { d: "m7.5 4.27 9 5.15" }],
];

function iconPackage() {
  const children = packagePaths.map(([tag, attrs]) => svgEl(tag, attrs)).join("");
  return svg(children);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { iconScale, iconTag, iconPackage };
}
