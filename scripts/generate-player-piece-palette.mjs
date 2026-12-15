import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PLAYER_COLOR_OPTIONS } from "../app/_features/theme/playerColors.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const piecesDir = path.resolve(__dirname, "..", "public", "svgs", "pieces");

const PIECE_TYPES = Object.freeze(["road", "settlement", "city"]);
const CANONICAL_COLOR_IDS = new Set(
  PLAYER_COLOR_OPTIONS.map((option) => option.id)
);

const DEFAULT_RENDER_PROFILE = Object.freeze({
  highlightHex: "#ffffff",
  shadowHex: "#000000",
  outline: 0.42,
  inset: 0.56,
  deepBase: 0.24,
  deepBaseAlt: 0.18,
  midBase: 0.08,
  solidMid: 0.04,
  brightBase: 0.16,
  brightWarm: 0.24,
  brightStrong: 0.34,
  brightPeak: 0.44,
  capLight: 0.28,
  roadTop: 0.34,
  roadMid: 0.08,
  roadBottom: 0.24
});

const SPECIAL_RENDER_PROFILES = Object.freeze({
  black: Object.freeze({
    highlightHex: "#b8c2d1",
    outline: 0.5,
    inset: 0.7,
    deepBase: 0.34,
    deepBaseAlt: 0.28,
    midBase: 0.16,
    solidMid: 0.06,
    brightBase: 0.22,
    brightWarm: 0.32,
    brightStrong: 0.46,
    brightPeak: 0.6,
    capLight: 0.38,
    roadTop: 0.46,
    roadMid: 0.22,
    roadBottom: 0.34
  }),
  // Keep white and silver distinct from pale tile borders without dimming the highlights.
  white: Object.freeze({
    shadowHex: "#3e3528",
    outline: 0.62,
    inset: 0.76,
    deepBase: 0.34,
    deepBaseAlt: 0.24,
    midBase: 0.16,
    solidMid: 0.02,
    brightBase: 0.08,
    brightWarm: 0.14,
    brightStrong: 0.24,
    brightPeak: 0.34,
    capLight: 0.18,
    roadTop: 0.24,
    roadMid: 0.24,
    roadBottom: 0.16
  }),
  silver: Object.freeze({
    highlightHex: "#f8fbff",
    shadowHex: "#303c49",
    outline: 0.63,
    inset: 0.77,
    deepBase: 0.3,
    deepBaseAlt: 0.24,
    midBase: 0.14,
    solidMid: 0.04,
    brightBase: 0.22,
    brightWarm: 0.34,
    brightStrong: 0.48,
    brightPeak: 0.62,
    capLight: 0.4,
    roadTop: 0.48,
    roadMid: 0.22,
    roadBottom: 0.36
  }),
  gold: Object.freeze({
    highlightHex: "#fff2b8",
    shadowHex: "#5f4208",
    outline: 0.48,
    inset: 0.62,
    deepBase: 0.28,
    deepBaseAlt: 0.22,
    midBase: 0.12,
    solidMid: 0.05,
    brightBase: 0.2,
    brightWarm: 0.32,
    brightStrong: 0.46,
    brightPeak: 0.6,
    capLight: 0.38,
    roadTop: 0.46,
    roadMid: 0.18,
    roadBottom: 0.34
  })
});

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function hexToRgb(hex) {
  const normalized = String(hex ?? "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b]
    .map((channel) => clampByte(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

function mixHex(baseHex, targetHex, ratio) {
  const base = hexToRgb(baseHex);
  const target = hexToRgb(targetHex);
  return rgbToHex({
    r: base.r + (target.r - base.r) * ratio,
    g: base.g + (target.g - base.g) * ratio,
    b: base.b + (target.b - base.b) * ratio
  });
}

function getRenderProfile(colorId) {
  return {
    ...DEFAULT_RENDER_PROFILE,
    ...(SPECIAL_RENDER_PROFILES[colorId] ?? {})
  };
}

function buildPiecePalette({ id, nameHex }) {
  const profile = getRenderProfile(id);
  const tint = (ratio) => mixHex(nameHex, profile.highlightHex, ratio);
  const shade = (ratio) => mixHex(nameHex, profile.shadowHex, ratio);

  return {
    outline: shade(profile.outline),
    inset: shade(profile.inset),
    deepBase: shade(profile.deepBase),
    deepBaseAlt: shade(profile.deepBaseAlt),
    midBase: shade(profile.midBase),
    solidMid: tint(profile.solidMid),
    brightBase: tint(profile.brightBase),
    brightWarm: tint(profile.brightWarm),
    brightStrong: tint(profile.brightStrong),
    brightPeak: tint(profile.brightPeak),
    capLight: tint(profile.capLight),
    roadTop: tint(profile.roadTop),
    roadMid: shade(profile.roadMid),
    roadBottom: tint(profile.roadBottom)
  };
}

function buildRoadSvg(colors) {
  return `<svg viewBox="-73.835 76.935 199.57 39.71" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="a" x1="20" x2="20" y1="84.5" y2="109.9" gradientUnits="userSpaceOnUse" gradientTransform="matrix(.97373 0 0 1.25502 1.57 -25.182)">
      <stop offset="0" stop-color="${colors.roadTop}"/>
      <stop offset=".5" stop-color="${colors.roadMid}"/>
      <stop offset="1" stop-color="${colors.roadBottom}"/>
    </linearGradient>
  </defs>
  <path d="M-53.932 80.867h160.178q4.187 0 7.01 3.64l4.285 5.647q2.435 3.263 2.435 6.778t-2.435 6.777l-4.284 5.647q-2.824 3.514-7.01 3.514h-160.18q-4.09 0-6.913-3.514l-4.382-5.647q-2.434-3.263-2.434-6.777t2.434-6.778l4.382-5.647q2.824-3.64 6.913-3.64z" fill="url(#a)" stroke="${colors.outline}" stroke-width="5.527" stroke-linejoin="round" paint-order="stroke fill" style="fill:url(#a)"/>
</svg>
`;
}

function buildSettlementSvg(colors) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" width="128" height="128" viewBox="0 0 2048 1860">
  <defs>
    <linearGradient id="b" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBase}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightBase}"/>
    </linearGradient>
    <linearGradient id="a" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightStrong}"/>
    </linearGradient>
    <linearGradient id="d" x1="1337.2" x2="712.5" y1="1377.4" y2="588.2" gradientUnits="userSpaceOnUse">
      <stop class="stop0" offset="0" stop-color="${colors.midBase}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightPeak}"/>
    </linearGradient>
    <linearGradient xlink:href="#a" id="c" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightWarm}"/>
    </linearGradient>
    <linearGradient xlink:href="#b" id="e" x1="1583.3" x2="1099.7" y1="838" y2="555.4" gradientUnits="userSpaceOnUse" spreadMethod="pad"/>
  </defs>
  <path fill="${colors.outline}" d="M1010 25q-24 2-47 11-21 8-39 22l-25 18-472 395a318 318 0 0 0-63 65q-6 8-9 17-8 38-14 78l-23 156-38 274-16 114-9 63-2 13-1 5-14 96a108 108 0 0 0 95 114q34 2 64-6l7-2 55 84 50 76a245 245 0 0 0 61 68l15 8q12 6 25 8l40 3 82 3h195l10-14 3-3h168l8 10 5 7h190l126-6q12-1 23-6l6-3q15-7 26-18a245 245 0 0 0 47-58l52-78 53-81a184 184 0 0 0 73 8 109 109 0 0 0 92-95q3-20-2-40l-5-35-1-1-14-100-16-115-41-297-36-225-1-6q-5-13-14-24-16-22-37-40l-21-18-472-394q-19-14-38-27a145 145 0 0 0-76-24l-3-1h-20z"/>
  <path fill="url(#c)" d="M272 1341c22-129 87-650 113-779 11-21 43-52 62-66l472-395c39-29 53-42 105-44 52 2 66 15 105 44l472 395c19 14 51 45 62 66 26 129 91 650 113 779m0 0a78 78 0 0 1-64 93q-42 3-80-16l-69 105-51 78c-17 29-47 59-63 64-12 10-101 12-312 11-7-9 6-15-13-17H924c-19 2-6 8-13 17-211 1-300-1-312-11-16-5-46-35-63-64l-51-78-69-105q-38 19-80 16-33-5-52-33a78 78 0 0 1-12-60"/>
  <path fill="${colors.inset}" d="M939 1343c-19 0-37 12-42 31l16 289 111-1 111 1 16-289c-5-19-23-31-42-31l-85 1Z"/>
  <path fill="${colors.solidMid}" d="M1021 844h6m0 32c16 1 38 4 51 12q33 21 65 43a8910 9239 0 0 0 80 54l305 211 149 103a3358 3482 0 0 1 60 41c36 25 38 15 34 61a75 75 0 0 1-51 33c-13 2-68-2-84-15l-58-41-368-248-181-118a38 40 0 0 1-5-2 38 40 0 0 1-5 2l-181 118-368 248-58 41c-16 13-71 17-84 15q-31-6-51-33c-4-46-2-36 34-61a3358 3482 0 0 1 60-41l149-103 305-211a8910 9239 0 0 0 80-54q32-22 65-43c13-8 35-11 51-12"/>
  <path fill="url(#d)" d="M1023 462h6m0 0c17 1 39 4 54 12l67 43 82 55 317 210 154 103 63 41c12 9 27 23 38 33 10 20 6 40-4 61l-3-11c-13-27-52-47-76-62l-70-47-245-164-256-173c-40-27-77-56-123-70h-1c-46 14-84 43-123 70L646 736 401 900l-70 47c-23 15-62 35-75 62l-4 11c-9-21-14-41-3-61 11-10 26-24 38-33l63-41 154-103 317-210 82-55 67-43c14-8 37-11 53-12" transform="matrix(.964 0 0 1 34 382)"/>
  <path fill="url(#e)" d="M1024 57h-4l-3 733 1 54s27-1 54 13l325 216 376 249c-25-155-85-637-110-760-11-21-43-52-62-66l-472-395c-39-29-53-42-105-45z" style="mix-blend-mode:normal"/>
</svg>
`;
}

function buildCitySvg(colors) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="128" height="128">
  <defs>
    <linearGradient id="e">
      <stop offset="0" stop-color="${colors.capLight}"/>
      <stop offset="1" stop-color="${colors.solidMid}"/>
    </linearGradient>
    <linearGradient id="d" x1="97.5" x2="97.5" y1="63.1" y2="98" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop offset=".4" stop-color="${colors.midBase}"/>
      <stop offset="1" stop-color="${colors.brightWarm}"/>
    </linearGradient>
    <linearGradient id="c" x1="97.5" x2="97.5" y1="63.1" y2="98" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop offset=".4" stop-color="${colors.midBase}"/>
      <stop offset="1" stop-color="${colors.brightWarm}"/>
    </linearGradient>
    <linearGradient xlink:href="#a" id="l" x1="1583.3" x2="1099.7" y1="838" y2="555.4" gradientTransform="translate(-44.9 -41.5)scale(.063)" gradientUnits="userSpaceOnUse" spreadMethod="pad"/>
    <linearGradient id="a" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBase}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightBase}"/>
    </linearGradient>
    <linearGradient id="k" x1="1337.2" x2="712.5" y1="1377.4" y2="588.2" gradientTransform="matrix(.06 0 0 .063 -42.7 -17.6)" gradientUnits="userSpaceOnUse">
      <stop class="stop0" offset="0" stop-color="${colors.midBase}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightPeak}"/>
    </linearGradient>
    <linearGradient xlink:href="#b" id="f" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientTransform="translate(-44.9 -41.5)scale(.063)" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightWarm}"/>
    </linearGradient>
    <linearGradient id="b" x1="1307.3" x2="803.2" y1="1678" y2="762.2" gradientUnits="userSpaceOnUse" spreadMethod="pad">
      <stop class="stop0" offset="0" stop-color="${colors.deepBaseAlt}"/>
      <stop class="stop1" offset="1" stop-color="${colors.brightStrong}"/>
    </linearGradient>
    <linearGradient xlink:href="#c" id="g" x1="97.4" x2="97.4" y1="51.3" y2="106.1" gradientUnits="userSpaceOnUse"/>
    <linearGradient xlink:href="#d" id="j" x1="97.4" x2="97.4" y1="63.3" y2="80" gradientUnits="userSpaceOnUse"/>
    <linearGradient xlink:href="#e" id="h" x1="99" x2="96.6" y1="72.3" y2="97.1" gradientUnits="userSpaceOnUse"/>
  </defs>
  <path fill="${colors.outline}" d="M43.9 9q-3.5.2-6 2.3L21.2 24.7 9.5 34.3a10 10 0 0 0-2.7 6.5Q4 59.5 1.2 78.4c-.3 1.9-.1 4.2 1.5 5.5 1.5 1.5 3.7 2 5.8 1.7l1.3-.2q4.6 14.5 9.5 29.1c.8 1.9 3.2 2.7 5.2 2.4H39l.6-1.2h10.2l.8 1.2h53.8c2.1-.2 3.7-1.8 4.7-3.6L121 95.5c.9-1.9-1-4.2-3.1-3.9H76.8l2-6.2c2.7.7 5.9 0 7.5-2.3 1.3-1.7 1.3-4 .8-6-2-12.8-3.5-25.7-5.7-38.5a9.2 8.9 0 0 0-3.6-5.3L59.6 18.5q-4.8-4-10-7.9A9 8.8 0 0 0 44.2 9z"/>
  <path fill="url(#f)" d="M-27.9 42.3c1.3-7.5 5-36.3 6.7-46.7.2-1.1.9-2.8 1.6-3.6l1.2-1.2 3-2.6L11-33.9l3.2-2.5q1.3-.9 3-1.3c1-.2 2.8-.2 4 0q1.6.4 2.9 1.3l3.1 2.5 26.5 22.1 3 2.6L58-8c.7.8 1.4 2.5 1.5 3.6C61.2 6 65 34.8 66.1 42.3m0 0a5 5 0 0 1-2.1 5.1c-1 .6-2.8.8-3.9.7l-1.1-.3q-1.7-.3-2.3 1.3l-.6 3-1 3.8-.5 2.3a1.5 1.5 51.8 0 0 1.5 2l47.8-.4a1 1 61.3 0 1 1 1.7L90.5 83.4a4 4 151.5 0 1-3.1 1.7H27.3l-.5-.4-.3-1H13l-.3.3-.1.8a.3.3 140 0 1-.4.3H-4.9a3 3 36.3 0 1-2.6-2l-11.4-36-3 1c-1 .1-2.9 0-3.8-.7a6 6 0 0 1-2.2-3.2v-1.9" transform="matrix(.873 0 0 .846 27.5 43)"/>
  <path fill="${colors.inset}" d="M40 97.1q-1.7.1-2.2 1.7l.8 15.2h12.1l1-15.2q-.6-1.6-2.4-1.7h-4.6z"/>
  <path fill="url(#g)" stroke="${colors.outline}" stroke-linecap="round" stroke-width="4" d="m78 62.3 36.9.6a4 4 24.9 0 1 2.8 1.3l5.4 6.2a4 4 73.2 0 1 1 3L121 96.5a2 2 138.9 0 1-2 1.7L75.2 98a1.3 1.3 53.3 0 1-1.2-1.6l4-13.7a10 10 94.5 0 0 .3-4L76.4 64a1.5 1.5 131.8 0 1 1.5-1.7z" paint-order="stroke markers fill"/>
  <path fill="url(#h)" d="m124 72-46.6-.4 1 7.2a10 10 0 0 1-.4 3.9l-4 13.7a1.3 1.3 0 0 0 1.2 1.6l43.8.2a2 2 0 0 0 2-1.7l3-23.1z"/>
  <path fill="url(#j)" d="M78 62.3a1.5 1.5 0 0 0-1.6 1.7l1 7.6 46.6.4a4 4 0 0 0-.9-1.6l-5.4-6.2a4 4 0 0 0-2.8-1.3z"/>
  <path fill="${colors.outline}" d="m79.6 40.3-3.4 44.5c2.4.8 5.2 1.4 7.7.5 1.8-.8 3.3-2.3 3.4-4.3.3-2.2-.4-4.3-.6-6.4-1.8-11.4-3.2-23-5-34.4l-1.2-2.5z"/>
  <path fill="${colors.solidMid}" d="M44 52.5h.4m0 1.7q1.5 0 2.8.7l3.6 2.2A486.4 488.3 0 0 0 55 60l16.8 11 8.1 5.5a183.3 184 0 0 1 3.3 2.2c2 1.3 2 .7 1.8 3.2a4 4 0 0 1-2.8 1.7c-.7.1-3.7 0-4.5-.8l-3.2-2.1-20-13.1-10-6.3a2 2.1 0 0 1-.2 0 2 2.1 0 0 1-.3 0l-10 6.4-20 13-3.3 2.2c-.8.7-3.8 1-4.5.8q-1.7-.3-2.8-1.7c-.2-2.5-.1-2 1.8-3.2a183.3 184 0 0 1 3.3-2.2l8.1-5.5L33.4 60a486.4 488.3 0 0 0 4.4-2.9l3.5-2.2a7 7 0 0 1 2.8-.7"/>
  <path fill="url(#k)" d="M18.9 11.3h.4m0 0q1.7 0 3.2.7l4 2.7 5 3.4 19 13.2 9.4 6.4 3.8 2.5 2.3 2.1q.8 1.9-.3 3.8l-.2-.7c-.8-1.6-3.1-2.9-4.5-3.8l-4.3-3L42 28.4 26.6 17.6C24 15.9 21.9 14 19 13.2c-2.8.9-5 2.7-7.4 4.4L-3.8 28.4l-14.8 10.2-4.2 3c-1.4.9-3.7 2.2-4.5 3.8l-.3.7c-.5-1.3-.8-2.5-.1-3.8q1-1 2.3-2l3.8-2.6 9.2-6.4L6.7 18l5-3.4 4-2.7a8 8 0 0 1 3.2-.7" transform="matrix(.873 0 0 .846 27.5 43)"/>
  <path fill="url(#l)" d="M19.1-38H19l-.3 46v3.4s1.8-.1 3.4.8l20.4 13.5L66 42.4c-1.6-9.6-5.4-41-7-48.8-.6-1.3-2.6-3.2-3.8-4.1L25.7-35.2c-2.4-1.8-3.3-2.6-6.6-2.8" style="mix-blend-mode:normal" transform="matrix(.873 0 0 .846 27.5 43)"/>
  <path fill="${colors.inset}" d="M47.2 83h-5.6a1 1 0 0 1-1-.8l-1-6.8v-1.7a5 5 0 0 1 1.6-2.6l1.5-.8a5.2 5 0 0 1 3.1 0l1 .4q2.3 1.5 2.4 3v1.7l-1 6.8a1 1 90 0 1-1 .9"/>
</svg>
`;
}

const BUILDERS = Object.freeze({
  road: buildRoadSvg,
  settlement: buildSettlementSvg,
  city: buildCitySvg
});

function pruneUnsupportedPieceFiles() {
  if (!fs.existsSync(piecesDir)) return 0;

  let removed = 0;
  for (const entry of fs.readdirSync(piecesDir)) {
    const match = entry.match(/^(road|settlement|city)_([a-z]+)\.svg$/);
    if (!match) continue;
    const [, , colorId] = match;
    if (CANONICAL_COLOR_IDS.has(colorId)) continue;
    fs.unlinkSync(path.join(piecesDir, entry));
    removed += 1;
  }
  return removed;
}

function generatePieceFamily() {
  fs.mkdirSync(piecesDir, { recursive: true });
  const removed = pruneUnsupportedPieceFiles();

  for (const option of PLAYER_COLOR_OPTIONS) {
    const palette = buildPiecePalette(option);
    for (const pieceType of PIECE_TYPES) {
      const buildSvg = BUILDERS[pieceType];
      const filePath = path.join(piecesDir, `${pieceType}_${option.id}.svg`);
      fs.writeFileSync(filePath, buildSvg(palette), "utf8");
    }
  }

  return {
    removed,
    generated: PLAYER_COLOR_OPTIONS.length * PIECE_TYPES.length
  };
}

const { removed, generated } = generatePieceFamily();
console.log(
  `Generated ${generated} player piece SVGs in ${piecesDir} (${removed} obsolete files removed).`
);
