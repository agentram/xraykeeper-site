// The checkout of the XrayKeeper release that the site is built from and checked against.
//
// CORE_DIR names a checkout that is already there. Without it, the latest published release
// of Core is cloned into .core/.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const coreRepository = "https://github.com/agentram/xraykeeper";
const clone = fileURLToPath(new URL("../.core", import.meta.url));

export const coreDir = () => resolve(process.env.CORE_DIR || clone);

export async function fetchCore() {
  if (process.env.CORE_DIR) return coreDir();
  // The address of the latest release redirects to its tag. No token and no API limit.
  const response = await fetch(`${coreRepository}/releases/latest`, { redirect: "manual" });
  const tag = /\/releases\/tag\/(\d+\.\d+\.\d+)$/.exec(response.headers.get("location") || "")?.[1];
  if (!tag) throw new Error(`cannot tell the latest release of Core: HTTP ${response.status}`);
  if (existsSync(`${clone}/VERSION`) && readFileSync(`${clone}/VERSION`, "utf8").trim() === tag) return clone;
  rmSync(clone, { recursive: true, force: true });
  execFileSync("git", ["-c", "advice.detachedHead=false", "clone", "--quiet", "--depth", "1", "--branch", tag, `${coreRepository}.git`, clone], { stdio: "inherit" });
  return clone;
}

// The archives of a release, as its own packaging script names them.
export const coreArchives = (core) => JSON.parse(execFileSync("python3", ["-B", "-c",
  "import json, package_release as p; print(json.dumps({t: p.archive_name(t) for t in p.TARGETS}))"],
  { encoding: "utf8", cwd: `${core}/scripts` }));
