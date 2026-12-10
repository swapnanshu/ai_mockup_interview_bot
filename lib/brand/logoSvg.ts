export type LogoVariant = "breakthrough" | "carved-gem";
export type LogoSurface =
  | "tile"
  | "maskable"
  | "transparent"
  | "print"
  | "favicon";

const SPEECH_SILHOUETTE_PATH =
  "M 178 128 H 334 C 366 128 388 150 388 182 V 296 C 388 328 366 350 334 350 H 214 C 198 350 184 356 170 368 L 140 390 C 131 396 120 388 124 377 L 134 342 C 126 330 122 314 122 296 V 182 C 122 150 144 128 178 128 Z";

const OPEN_FRAME_PATH =
  "M 294 128 H 178 C 144 128 122 150 122 182 V 296 C 122 314 126 330 134 342 L 124 377 C 120 388 131 396 140 390 L 170 368 C 184 356 198 350 214 350 H 334 C 366 350 388 328 388 296 V 224";

const BREAKTHROUGH_CHECK_PATH = "M 188 246 L 240 296 L 364 162";
const BREAKTHROUGH_SPARK_PATH =
  "M 374 106 Q 374 132 400 132 Q 374 132 374 158 Q 374 132 348 132 Q 374 132 374 106 Z";

const CARVED_CHECK_PATH = "M 182 246 L 236 298 L 398 128";
const CARVED_SPARK_PATH =
  "M 374 114 Q 374 140 400 140 Q 374 140 374 166 Q 374 140 348 140 Q 374 140 374 114 Z";

const PRINT_INK = "#0F172A";

function buildTileDefs(idPrefix: string): string {
  return [
    `<radialGradient id="${idPrefix}-glow-tl" cx="18%" cy="16%" r="68%">`,
    `<stop offset="0%" stop-color="#27215C" stop-opacity="0.88"/>`,
    `<stop offset="100%" stop-color="#27215C" stop-opacity="0"/>`,
    `</radialGradient>`,
    `<radialGradient id="${idPrefix}-glow-br" cx="84%" cy="84%" r="60%">`,
    `<stop offset="0%" stop-color="#38BDF8" stop-opacity="0.22"/>`,
    `<stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>`,
    `</radialGradient>`,
    `<linearGradient id="${idPrefix}-sheen" x1="0" y1="0" x2="0" y2="512" gradientUnits="userSpaceOnUse">`,
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.045"/>`,
    `<stop offset="52%" stop-color="#FFFFFF" stop-opacity="0"/>`,
    `</linearGradient>`,
    `<linearGradient id="${idPrefix}-rim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">`,
    `<stop offset="0%" stop-color="#EEF0FF" stop-opacity="0.22"/>`,
    `<stop offset="100%" stop-color="#38BDF8" stop-opacity="0.1"/>`,
    `</linearGradient>`,
  ].join("");
}

function buildTileBackdrop(
  idPrefix: string,
  surface: "tile" | "maskable" | "favicon"
): string {
  if (surface === "favicon") {
    return [
      `<rect width="512" height="512" rx="112" fill="#08090D"/>`,
      `<rect width="512" height="512" rx="112" fill="url(#${idPrefix}-glow-tl)"/>`,
      `<rect width="512" height="512" rx="112" fill="url(#${idPrefix}-glow-br)"/>`,
      `<rect width="512" height="512" rx="112" fill="url(#${idPrefix}-sheen)"/>`,
      `<rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="url(#${idPrefix}-rim)" stroke-width="6"/>`,
    ].join("");
  }

  const border =
    surface === "tile"
      ? `<rect x="14" y="14" width="484" height="484" rx="92" fill="none" stroke="url(#${idPrefix}-rim)" stroke-width="3"/>`
      : "";

  return [
    `<rect width="512" height="512" fill="#08090D"/>`,
    `<rect width="512" height="512" fill="url(#${idPrefix}-glow-tl)"/>`,
    `<rect width="512" height="512" fill="url(#${idPrefix}-glow-br)"/>`,
    `<rect width="512" height="512" fill="url(#${idPrefix}-sheen)"/>`,
    border,
  ].join("");
}

function buildBreakthroughMark(
  idPrefix: string,
  surface: LogoSurface
): { defs: string; body: string } {
  const isPrint = surface === "print";
  const isOptical = surface === "favicon";
  const frameStroke = isOptical ? 32 : 22;
  const checkStroke = isOptical ? 38 : 28;

  const defs = isPrint
    ? ""
    : [
        `<linearGradient id="${idPrefix}-frame" x1="122" y1="128" x2="388" y2="390" gradientUnits="userSpaceOnUse">`,
        `<stop offset="0%" stop-color="#EEF0FF"/>`,
        `<stop offset="55%" stop-color="#CAC5FE"/>`,
        `<stop offset="100%" stop-color="#818CF8"/>`,
        `</linearGradient>`,
        `<linearGradient id="${idPrefix}-check" x1="188" y1="296" x2="364" y2="162" gradientUnits="userSpaceOnUse">`,
        `<stop offset="0%" stop-color="#FFFFFF"/>`,
        `<stop offset="48%" stop-color="#DDDFFF"/>`,
        `<stop offset="100%" stop-color="#38BDF8"/>`,
        `</linearGradient>`,
        `<linearGradient id="${idPrefix}-spark" x1="348" y1="106" x2="400" y2="158" gradientUnits="userSpaceOnUse">`,
        `<stop offset="0%" stop-color="#E0F2FE"/>`,
        `<stop offset="55%" stop-color="#38BDF8"/>`,
        `<stop offset="100%" stop-color="#22D3EE"/>`,
        `</linearGradient>`,
      ].join("");

  const fillBack = isPrint
    ? ""
    : `<path d="${SPEECH_SILHOUETTE_PATH}" fill="rgba(202,197,254,0.06)"/>`;

  const body = [
    fillBack,
    `<path d="${OPEN_FRAME_PATH}" fill="none" stroke="${
      isPrint ? PRINT_INK : `url(#${idPrefix}-frame)`
    }" stroke-width="${frameStroke}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${BREAKTHROUGH_CHECK_PATH}" fill="none" stroke="${
      isPrint ? PRINT_INK : `url(#${idPrefix}-check)`
    }" stroke-width="${checkStroke}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${BREAKTHROUGH_SPARK_PATH}" fill="${
      isPrint ? PRINT_INK : `url(#${idPrefix}-spark)`
    }"/>`,
  ].join("");

  return { defs, body };
}

function buildCarvedGemMark(
  idPrefix: string,
  surface: LogoSurface
): { defs: string; body: string } {
  const isPrint = surface === "print";
  const isOptical = surface === "favicon";
  const carveStroke = isOptical ? 46 : 38;

  const gemGrad = isPrint
    ? ""
    : [
        `<linearGradient id="${idPrefix}-gem" x1="122" y1="128" x2="396" y2="388" gradientUnits="userSpaceOnUse">`,
        `<stop offset="0%" stop-color="#EEF0FF"/>`,
        `<stop offset="52%" stop-color="#CAC5FE"/>`,
        `<stop offset="100%" stop-color="#38BDF8"/>`,
        `</linearGradient>`,
      ].join("");

  const maskDef = [
    `<mask id="${idPrefix}-carve" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">`,
    `<rect width="512" height="512" fill="#FFFFFF"/>`,
    `<path d="${CARVED_CHECK_PATH}" fill="none" stroke="#000000" stroke-width="${carveStroke}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `</mask>`,
  ].join("");

  const body = [
    `<path d="${SPEECH_SILHOUETTE_PATH}" fill="${
      isPrint ? PRINT_INK : `url(#${idPrefix}-gem)`
    }" mask="url(#${idPrefix}-carve)"/>`,
    `<path d="${CARVED_SPARK_PATH}" fill="${isPrint ? PRINT_INK : "#E0F2FE"}"/>`,
  ].join("");

  return { defs: `${gemGrad}${maskDef}`, body };
}

/**
 * Generates a pure mathematical SVG (< 3 KB, zero embedded bitmaps) for the
 * Hire Bar brand emblem across all 5 surfaces and both switchable variants.
 */
export function buildBrandLogoSvg(
  variant: LogoVariant,
  surface: LogoSurface
): string {
  const idPrefix = `hb-${variant === "breakthrough" ? "2a" : "2b"}-${surface}`;
  const isTileSurface =
    surface === "tile" || surface === "maskable" || surface === "favicon";

  const viewBox = isTileSurface ? "0 0 512 512" : "88 86 338 338";
  const tileDefs = isTileSurface ? buildTileDefs(idPrefix) : "";
  const tileBackdrop = isTileSurface
    ? buildTileBackdrop(idPrefix, surface)
    : "";

  const mark =
    variant === "breakthrough"
      ? buildBreakthroughMark(idPrefix, surface)
      : buildCarvedGemMark(idPrefix, surface);

  const wrappedMark =
    surface === "maskable"
      ? `<g transform="translate(256 256) scale(0.84) translate(-256 -256)">${mark.body}</g>`
      : mark.body;

  const allDefs = `${tileDefs}${mark.defs}`;
  const defsBlock = allDefs ? `<defs>${allDefs}</defs>` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none">${defsBlock}${tileBackdrop}${wrappedMark}</svg>\n`;
}
