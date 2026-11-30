// FastBill Product Item Icons (Lucide-style inline SVGs)
// Served via GET /api/icons and cached by the POS UI for fast search,
// category filtering, and batched rendering (scales to 1000+ icons).

const SVG_ATTRS = 'aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

function wrapSvg(inner) {
  return `<svg ${SVG_ATTRS}>${inner}</svg>`;
}

export const ITEM_ICONS = [
  {
    key: "tag",
    label: "General / Tag",
    category: "General",
    tags: ["price", "label", "item", "default"],
    svg: wrapSvg('<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>')
  },
  {
    key: "package",
    label: "Package / Box",
    category: "Packaging",
    tags: ["box", "packet", "parcel", "carton"],
    svg: wrapSvg('<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>')
  },
  {
    key: "scale",
    label: "Weight / Scale",
    category: "General",
    tags: ["kg", "gram", "weigh", "bulk", "loose"],
    svg: wrapSvg('<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>')
  },
  {
    key: "ruler",
    label: "Length / Meter",
    category: "Hardware",
    tags: ["meter", "pipe", "wire", "rope", "measure"],
    svg: wrapSvg('<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>')
  },
  {
    key: "wrench",
    label: "Tools / Hardware",
    category: "Hardware",
    tags: ["tool", "spanner", "repair", "mechanic"],
    svg: wrapSvg('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>')
  },
  {
    key: "nut",
    label: "Fasteners / Bolts",
    category: "Hardware",
    tags: ["bolt", "screw", "nut", "washer", "fastener"],
    svg: wrapSvg('<path d="M12 4V2"/><path d="M5 10v4a7.004 7.004 0 0 0 5.277 6.787c.412.104.802.292 1.102.592L12 22l.621-.621c.3-.3.69-.488 1.102-.592A7.003 7.003 0 0 0 19 14v-4"/><path d="M12 10c4.418 0 8-1.343 8-3s-3.582-3-8-3-8 1.343-8 3 3.582 3 8 3Z"/>')
  },
  {
    key: "zap",
    label: "Electrical",
    category: "Hardware",
    tags: ["electric", "switch", "bulb", "cable", "power"],
    svg: wrapSvg('<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>')
  },
  {
    key: "droplet",
    label: "Liquids / Oil",
    category: "Hardware",
    tags: ["oil", "paint", "water", "liquid", "lubricant"],
    svg: wrapSvg('<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>')
  },
  {
    key: "shopping-bag",
    label: "Grocery / Bag",
    category: "Grocery",
    tags: ["grocery", "bag", "provision", "retail"],
    svg: wrapSvg('<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>')
  },
  {
    key: "coffee",
    label: "Beverages",
    category: "Grocery",
    tags: ["tea", "coffee", "drink", "cup"],
    svg: wrapSvg('<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>')
  },
  {
    key: "apple",
    label: "Produce / Fruit",
    category: "Grocery",
    tags: ["fruit", "vegetable", "fresh", "produce"],
    svg: wrapSvg('<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/>')
  },
  {
    key: "milk",
    label: "Dairy / Bottle",
    category: "Grocery",
    tags: ["milk", "dairy", "bottle", "curd"],
    svg: wrapSvg('<path d="M8 2h8"/><path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"/><path d="M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/>')
  },
  {
    key: "wheat",
    label: "Grains / Flour",
    category: "Grocery",
    tags: ["rice", "wheat", "flour", "atta", "dal", "grain"],
    svg: wrapSvg('<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"/><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/>')
  },
  {
    key: "pill",
    label: "Pharma / Health",
    category: "Pharma",
    tags: ["medicine", "tablet", "medical", "health"],
    svg: wrapSvg('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>')
  },
  {
    key: "shirt",
    label: "Apparel / Cloth",
    category: "Apparel",
    tags: ["clothes", "shirt", "fabric", "textile"],
    svg: wrapSvg('<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>')
  },
  {
    key: "book",
    label: "Stationery / Books",
    category: "Stationery",
    tags: ["book", "notebook", "paper", "stationery"],
    svg: wrapSvg('<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>')
  }
];

export const ITEM_ICON_MAP = Object.fromEntries(ITEM_ICONS.map((i) => [i.key, i.svg]));
