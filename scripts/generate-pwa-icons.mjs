import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BRAND } from "../constants/brand.ts";
import { buildBrandLogoSvg } from "../lib/brand/logoSvg.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const ICONS_OUTPUT_DIR = path.join(ROOT_DIR, "public", "icons");
const BG_COLOR = "#08090D";
const VALID_VARIANTS = new Set(["breakthrough", "carved-gem"]);
const MAX_SVG_BYTES = 3072;

/**
 * Wraps a 32x32 PNG buffer in a standard single-image Windows/Browser ICO container
 * so legacy /favicon.ico requests and Chrome's default tab favicon always match the
 * active Hire Bar optical favicon.
 */
function wrapPngAsIco(pngBuffer, size = 32) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(1, 4); // image count: 1

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
  entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
  entry.writeUInt8(0, 2); // color palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBuffer.length, 8); // image data size
  entry.writeUInt32LE(22, 12); // offset (6 + 16)

  return Buffer.concat([header, entry, pngBuffer]);
}

function resolveVariant(argv) {
  const flag = argv.find((arg) => arg.startsWith("--variant="));
  const candidate = flag
    ? flag.slice("--variant=".length).trim()
    : BRAND.activeLogoVariant;

  if (!VALID_VARIANTS.has(candidate)) {
    throw new Error(
      `Invalid logo variant "${candidate}". Expected one of: breakthrough, carved-gem`
    );
  }

  return candidate;
}

const SVG_OUTPUTS = [
  {
    relPath: path.join("public", "logo.svg"),
    surface: "transparent",
  },
  {
    relPath: path.join("public", "logo-print.svg"),
    surface: "print",
  },
  {
    relPath: path.join("app", "icon.svg"),
    surface: "favicon",
  },
];

const PNG_SPECS = [
  {
    filename: "icon-192x192.png",
    size: 192,
    surface: "tile",
    opaque: false,
  },
  {
    filename: "icon-512x512.png",
    size: 512,
    surface: "tile",
    opaque: false,
  },
  {
    filename: "icon-maskable-192x192.png",
    size: 192,
    surface: "maskable",
    opaque: true,
  },
  {
    filename: "icon-maskable-512x512.png",
    size: 512,
    surface: "maskable",
    opaque: true,
  },
  {
    filename: "apple-touch-icon.png",
    size: 180,
    surface: "tile",
    opaque: true,
  },
];

async function main() {
  const variant = resolveVariant(process.argv.slice(2));
  console.log(`Generating Hire Bar brand & PWA assets (variant="${variant}")...`);

  fs.mkdirSync(ICONS_OUTPUT_DIR, { recursive: true });

  // 1. Write master SVG surfaces
  for (const item of SVG_OUTPUTS) {
    const svg = buildBrandLogoSvg(variant, item.surface);
    const byteLength = Buffer.byteLength(svg, "utf8");
    if (byteLength >= MAX_SVG_BYTES) {
      throw new Error(
        `Generated SVG ${item.relPath} is ${byteLength} bytes (must be < ${MAX_SVG_BYTES} bytes)`
      );
    }

    const fullPath = path.join(ROOT_DIR, item.relPath);
    fs.writeFileSync(fullPath, svg, "utf8");
    console.log(`Generated ${item.relPath.replaceAll("\\", "/")} (${byteLength} bytes)`);
  }

  // 2. Rasterize 5 exact PWA PNG icons via sharp
  for (const spec of PNG_SPECS) {
    const svg = buildBrandLogoSvg(variant, spec.surface);
    const svgBuffer = Buffer.from(svg, "utf8");

    let pipeline = sharp(svgBuffer, { density: 300 }).resize(spec.size, spec.size, {
      fit: "contain",
      background: BG_COLOR,
    });

    if (spec.opaque) {
      pipeline = pipeline.flatten({ background: BG_COLOR }).removeAlpha();
    }

    const outputPath = path.join(ICONS_OUTPUT_DIR, spec.filename);
    await pipeline.png({ compressionLevel: 9 }).toFile(outputPath);

    const meta = await sharp(outputPath).metadata();
    if (meta.width !== spec.size || meta.height !== spec.size) {
      throw new Error(
        `Expected ${spec.filename} to be ${spec.size}x${spec.size}, got ${meta.width}x${meta.height}`
      );
    }

    console.log(
      `Generated public/icons/${spec.filename} (${meta.width}x${meta.height}, channels=${meta.channels})`
    );
  }

  // 3. Generate matching 32x32 app/favicon.ico from the optical favicon SVG
  const faviconSvg = buildBrandLogoSvg(variant, "favicon");
  const faviconPng32 = await sharp(Buffer.from(faviconSvg, "utf8"), {
    density: 300,
  })
    .resize(32, 32, { fit: "contain", background: BG_COLOR })
    .png({ compressionLevel: 9 })
    .toBuffer();
  const faviconIco = wrapPngAsIco(faviconPng32, 32);
  fs.writeFileSync(path.join(ROOT_DIR, "app", "favicon.ico"), faviconIco);
  console.log(`Generated app/favicon.ico (32x32, ${faviconIco.length} bytes)`);
}

main().catch((err) => {
  console.error("Failed to generate PWA brand assets:", err);
  process.exit(1);
});
