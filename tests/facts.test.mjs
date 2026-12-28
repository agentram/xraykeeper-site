// What the site says about commands, ports and numbers, compared with a release of XrayKeeper.
// Build first: node scripts/build.mjs. Then: node --test tests/facts.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { coreArchives, coreDir } from "../scripts/core.mjs";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const read = (name) => readFileSync(dist + name, "utf8");
const core = `${coreDir()}/`;
const file = (name) => readFileSync(core + name, "utf8");
const goFiles = () => readdirSync(`${core}internal/cli`).filter((name) => name.endsWith(".go") && !name.endsWith("_test.go")).map((name) => file(`internal/cli/${name}`)).join("\n");

test("the build is of the release it is checked against", () => {
  assert.equal(JSON.parse(read("release.json")).core, file("VERSION").trim());
});

test("the facts on the page match the code", () => {
  const home = read("index.html");
  // Versions go out of date, so the pages name none.
  const versions = [file("VERSION").trim(), /DefaultXrayVersion\s*= "([^"]+)"/.exec(file("internal/defaults/images.go"))[1], /^go (\S+)/m.exec(file("go.mod"))[1]];
  for (const name of ["index.html", "demo/index.html", "support/index.html", "donate/index.html", "guides/index.html", "assets/terminal.js", "assets/home.js", "assets/phone.js"]) {
    for (const version of versions) assert.ok(!read(name).includes(version), `${name} names the version ${version}`);
    assert.doesNotMatch(read(name), /\bnot public yet|coming soon|\bnot in the app stores/i, name);
  }
  // The other profiles use these ports.
  const profiles = file("internal/model/transport_profile.go");
  for (const [, id, port] of home.matchAll(/<code>(vless-[\w-]+)<\/code> <span>(\d+)\/tcp/g)) {
    assert.match(profiles, new RegExp(`Port:\\s+${port},\\s+InboundTag:\\s+"${id.replace("-tcp-vision", "")}"`), id);
  }
  assert.ok(file("internal/subscription/http.go").includes('"Profile-Update-Interval", "6"'));
  assert.match(file("internal/deploy/deploy.go"), /SnapshotRetentionCount = 7\b/);
  assert.ok(file("internal/deploy/bundle.go").includes("inter 5s fall 2 rise 1"));
  const tests = readdirSync(core, { recursive: true }).filter((name) => /^(?:cmd|internal|scripts)\/.*_test\.go$/.test(name)).map(file).join("\n").match(/^func Test/gm).length;
  assert.ok(tests > 700, `${tests} Go tests`);
  // Every command in the text is a command of the program.
  const program = goFiles();
  for (const [, command] of home.matchAll(/<code>(?:xraykeeper )?((?:server|user|observe) [a-z -]+|deploy|doctor)<\/code>/g)) {
    for (const word of command.split(" ")) assert.match(program, new RegExp(`(?:Use:\\s+|command\\()"${word}\\b`), command);
  }
});

test("the terminal uses only commands and flags of the program", () => {
  const program = goFiles();
  const source = read("assets/terminal.js");
  const table = source.slice(source.indexOf("const commands = {"), source.indexOf("function toggle("));
  const names = [...table.matchAll(/^ {4}"([a-z -]+)": \{/gm)].map(([, name]) => name);
  assert.equal(names.length, 15);
  for (const word of new Set(names.flatMap((name) => name.split(" ")))) {
    // enable and disable are built by one function that receives the name.
    assert.match(program, new RegExp(`Use: *"${word}[" ]|\\("${word}"`), word);
  }
  const flags = new Set([...table.matchAll(/flags: \[([^\]]+)\]/g)].flatMap(([, list]) => list.match(/[\w-]+/g)));
  for (const flag of [...flags, "dry-run"]) assert.match(program, new RegExp(`Var(P)?\\([^\\n]*"${flag}"`), flag);
});

test("the files to download are the files of the release", () => {
  const listed = [...read("assets/site-config.js").matchAll(/github\.com\/agentram\/xraykeeper\/releases\/latest\/download\/([\w.-]+)/g)].map(([, name]) => name);
  assert.deepEqual(listed, Object.values(coreArchives(coreDir())));
});
