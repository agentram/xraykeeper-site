// Builds the site into dist/.
//
//   node scripts/build.mjs                       from the latest release of XrayKeeper
//   CORE_DIR=../xraykeeper node scripts/build.mjs   from a checkout that is already there
//
// The pages, scripts and pictures are in site/. The guides, their pictures, the version and
// the files to download come from the release of Core. Needs Node.js, Python 3 and git.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { coreArchives, coreRepository, fetchCore } from "./core.mjs";

const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const core = await fetchCore();
const version = readFileSync(`${core}/VERSION`, "utf8").trim();
const dist = path("dist");

rmSync(dist, { recursive: true, force: true });
cpSync(path("site"), dist, { recursive: true });

const guides = readdirSync(`${core}/docs`).filter((name) => name.endsWith(".md"));
if (!guides.includes("README.md")) throw new Error("the release of Core has no index of the guides");
for (const name of [...guides, "images"]) {
  if (existsSync(`${dist}/${name}`)) throw new Error(`site/${name} would be overwritten by Core`);
  if (existsSync(`${core}/docs/${name}`)) cpSync(`${core}/docs/${name}`, `${dist}/${name}`, { recursive: true });
}

const systems = { "macos-arm64": "macOS ARM", "macos-amd64": "macOS Intel", "linux-amd64": "Linux x86-64", "linux-arm64": "Linux ARM64", "windows-amd64": "Windows x86-64" };
const downloads = Object.entries(coreArchives(core)).map(([target, file]) =>
  `      { system: ${JSON.stringify(systems[target] || target)}, href: "${coreRepository}/releases/latest/download/${file}" },`);
const config = `${dist}/assets/site-config.js`;
const text = readFileSync(config, "utf8");
const list = /^ {4}core: \[\],.*$/m;
if (!list.test(text)) throw new Error("site/assets/site-config.js has no empty list of Core downloads");
writeFileSync(config, text.replace(list, () => `    core: [\n${downloads.join("\n")}\n    ],`));

// Which release this build shows. No page prints a version.
writeFileSync(`${dist}/release.json`, `${JSON.stringify({ core: version })}\n`);

execFileSync(process.execPath, [path("scripts/translate.mjs"), dist], { stdio: "inherit" });
console.log(`Site of XrayKeeper ${version} in dist/`);
