// Logo tooling for the app-logo skill. Run from the repository root.
//   node logo.mjs sheet  <change-dir>                 -> proposals.html there + screenshots in $LOGO_SHOTS or the system temp folder
//   node logo.mjs export <change-dir> <id> <out-dir>  -> favicon.svg, favicon.png, apple-touch-icon.png, icon-192/512.png, logo-mark.svg
// Marks (marks/<id>.svg, viewBox 0 0 64 64) name color roles, not values: primary, foreground, cut (background showing through).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const shots = process.env.LOGO_SHOTS ?? tmpdir();
const require = createRequire(path.join(root, "package.json"));
const [command, dir, id, out] = process.argv.slice(2);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!["sheet", "export"].includes(command) || !dir || (command === "export" && !(id && out)))
  fail("Usage: logo.mjs sheet <change-dir> | logo.mjs export <change-dir> <id> <out-dir>");

// Colors come only from global.css; icon files cannot read CSS variables, so oklch() is turned into hex here.
const css = readFileSync(path.join(root, "src/styles/global.css"), "utf8");
function role(name) {
  const value = css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
  if (!value) fail(`No --${name} in src/styles/global.css`);
  const alias = value.match(/^var\(--([\w-]+)\)$/);
  if (alias) return role(alias[1]);
  const parts = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (!parts) fail(`--${name}: expected oklch(L C H), got ${value}`);
  const [L, C, H] = parts.slice(1).map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const channel = (v) => {
    const c = Math.min(1, Math.max(0, v));
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  };
  return `#${rgb.map((v) => channel(v).toString(16).padStart(2, "0")).join("")}`;
}
const color = Object.fromEntries(
  ["background", "card", "muted", "border", "foreground", "muted-foreground", "primary", "primary-foreground"].map(
    (n) => [n, role(n)],
  ),
);

const concepts = JSON.parse(readFileSync(path.join(dir, "concepts.json"), "utf8"));
const inner = (mark) => {
  const svg = readFileSync(path.join(dir, "marks", `${mark}.svg`), "utf8");
  if (/#[0-9a-f]{3,8}\b|rgb|oklch|<text|<image|gradient/i.test(svg))
    fail(
      `marks/${mark}.svg: use only the roles primary, foreground and cut; no literal colors, text, images or gradients`,
    );
  return svg.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, "").trim();
};
const paint = (body, c) => body.replace(/"(primary|foreground|cut)"/g, (_, name) => `"${c[name]}"`);
const wrap = (body, size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${size ? ` width="${size}" height="${size}"` : ""}>${body}</svg>`;
const onDark = (ground) => ({ primary: color.primary, foreground: color.foreground, cut: ground });
// tile "dark": colored mark on graphite; tile "green": one dark shape on green, for marks that are a single solid shape.
const tiles = {
  dark: { ground: color.background, paint: onDark(color.background) },
  green: {
    ground: color.primary,
    paint: { primary: color["primary-foreground"], foreground: color["primary-foreground"], cut: color.primary },
  },
};
function tile(concept, { size, radius = 14, scale = 0.78 } = {}) {
  const t = tiles[concept.tile ?? "dark"];
  const offset = Number((32 - 32 * scale).toFixed(2));
  return wrap(
    `<rect width="64" height="64" rx="${radius}" fill="${t.ground}"/><g transform="translate(${offset} ${offset}) scale(${scale})">${paint(inner(concept.id), t.paint)}</g>`,
    size,
  );
}
const mark = (concept, size, ground = color.background) => wrap(paint(inner(concept.id), onDark(ground)), size);

async function exportIcons() {
  const concept = concepts.items.find((item) => item.id === id) ?? fail(`No concept "${id}" in concepts.json`);
  const { default: sharp } = await import(pathToFileURL(require.resolve("sharp")).href);
  mkdirSync(out, { recursive: true });
  const png = (svg, size, name) =>
    sharp(Buffer.from(svg), { density: 72 * (size / 64) * 2 })
      .resize(size, size)
      .png()
      .toFile(path.join(out, name));
  writeFileSync(path.join(out, "favicon.svg"), `${tile(concept, { scale: 0.84 })}\n`);
  writeFileSync(path.join(out, "logo-mark.svg"), `${mark(concept)}\n`);
  await png(tile(concept, { scale: 0.84 }), 32, "favicon.png");
  // Phones round the corners themselves, so these are full squares.
  await png(tile(concept, { radius: 0, scale: 0.68 }), 180, "apple-touch-icon.png");
  await png(tile(concept, { radius: 0, scale: 0.68 }), 192, "icon-192.png");
  await png(tile(concept, { radius: 0, scale: 0.68 }), 512, "icon-512.png");
  console.log(`Exported "${id}" to ${out}`);
}

const esc = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const font = (pkg, weight) =>
  ["latin-ext", "latin"]
    .map((set) => {
      const data = readFileSync(
        path.join(root, `node_modules/@fontsource/${pkg}/files/${pkg}-${set}-${weight}-normal.woff2`),
      ).toString("base64");
      const range = set === "latin" ? "U+0000-00FF,U+2000-206F" : "U+0100-02BA";
      return `@font-face{font-family:${pkg};font-weight:${weight};src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
    })
    .join("");

function section(concept, index) {
  const tab = (theme) =>
    `<div class="tab ${theme}">${tile(concept, { size: 16, scale: 0.84 })}<span>${esc(concepts.app)}</span></div>`;
  return `<section id="${concept.id}">
<div class="art">${mark(concept, 208, color.card)}</div>
<div class="info">
<h2>${index + 1}. ${esc(concept.name)}${concept.id === concepts.recommended ? " <em>Rekomendacja</em>" : ""}</h2>
<p>${esc(concept.idea)}</p>
<p><b>Za:</b> ${esc(concept.strength)}</p>
<p><b>Przeciw:</b> ${esc(concept.risk)}</p>
</div>
<div class="use">
<div class="bar">${mark(concept, 30)}<strong>${esc(concepts.app)}</strong></div>
<div class="tabs">${tab("dark")}${tab("light")}</div>
<div class="sizes">${[64, 48, 32, 16].map((s) => `<figure>${tile(concept, { size: s, scale: s < 48 ? 0.84 : 0.72 })}<figcaption>${s} px</figcaption></figure>`).join("")}</div>
</div>
</section>`;
}

async function sheet() {
  const html = `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><title>${esc(concepts.title)}</title>
<meta name="claude:search" content="${esc(concepts.summary)}">
<meta name="viewport" content="width=device-width">
<style>${font("barlow", 400)}${font("barlow", 500)}${font("barlow-condensed", 700)}
:root{color-scheme:dark}*{box-sizing:border-box;min-width:0}
body{margin:0;background:${color.background};color:${color.foreground};font:16px/1.5 barlow,system-ui,sans-serif}
main{max-width:1160px;margin:auto;padding:32px 16px 56px}
h1,h2,strong{font-family:barlow-condensed,sans-serif;font-weight:700;line-height:1.1}
h1{font-size:44px;margin:0 0 8px}h2{font-size:28px;margin:0 0 12px}
header p{max-width:66ch;margin:0 0 24px;color:${color["muted-foreground"]}}
nav{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:32px}
nav a{border-radius:18px;outline-offset:3px}nav svg{display:block;width:clamp(64px,11vw,116px);height:auto;border:1px solid ${color.border};border-radius:22%}
section{display:grid;grid-template-columns:272px minmax(0,1fr) 300px;gap:28px;align-items:center;padding:28px 0;border-top:1px solid ${color.border}}
.art{display:grid;place-items:center;background:${color.card};border-radius:6px;aspect-ratio:1}
.info p{margin:0 0 10px;max-width:60ch}b{font-weight:500;color:${color["muted-foreground"]}}
em{font:500 14px barlow,sans-serif;color:${color["primary-foreground"]};background:${color.primary};border-radius:6px;padding:3px 8px;vertical-align:middle;white-space:nowrap}
.bar{display:flex;align-items:center;gap:10px;border-bottom:1px solid ${color.border};padding-bottom:10px;font-size:22px}
.tabs{display:flex;gap:8px;margin:16px 0}.tab{flex:1;display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px 8px 0 0;font-size:13px;white-space:nowrap}
.tab svg{flex:none}.tab.dark{background:#35363a;color:#e8eaed}.tab.light{background:#fff;color:#202124}
.sizes{display:flex;align-items:end;gap:16px}figure{margin:0;text-align:center}figure svg{display:block;margin:0 auto 6px}figcaption{font-size:13px;color:${color["muted-foreground"]}}
@media(max-width:900px){section{grid-template-columns:minmax(0,1fr)}.art{aspect-ratio:auto;padding:28px}}
</style></head><body><main>
<header><h1>${esc(concepts.title)}</h1><p>${esc(concepts.lead)}</p></header>
<nav aria-label="Propozycje">${concepts.items.map((c) => `<a href="#${c.id}" aria-label="${esc(c.name)}">${tile(c, { size: 116, scale: 0.72 })}</a>`).join("")}</nav>
${concepts.items.map(section).join("\n")}
</main></body></html>
`;
  const file = path.resolve(dir, "proposals.html");
  writeFileSync(file, html);
  const { chromium } = await import(pathToFileURL(require.resolve("@playwright/test")).href).then(
    (m) => m.default ?? m,
  );
  const browser = await chromium.launch();
  try {
    for (const [name, width] of [
      ["proposals.png", 1200],
      ["proposals-mobile.png", 390],
    ]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(pathToFileURL(file).href);
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) console.warn(`Warning: ${overflow}px horizontal overflow at ${width}px`);
      await page.screenshot({ path: path.join(shots, name), fullPage: true });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(
    `Wrote ${file}\nScreenshots: ${path.join(shots, "proposals.png")}, ${path.join(shots, "proposals-mobile.png")}`,
  );
}

await (command === "sheet" ? sheet() : exportIcons());
