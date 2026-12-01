import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule } from "../lib/is-main-module.mjs";

export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
);

export const releaseNotesRelativePath = path.join("app", "_features", "home", "release-notes.json");
export const releaseNotesPath = path.join(repoRoot, releaseNotesRelativePath);

const parseReleaseNotes = (raw, source) => {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse ${source}: ${error.message}`);
  }
};

export function readReleaseNotesFile(filePath = releaseNotesPath) {
  return parseReleaseNotes(fs.readFileSync(filePath, "utf8"), filePath);
}

export function readReleaseNotesFromGitRef(
  ref,
  relativePath = releaseNotesRelativePath
) {
  if (!ref || /^0+$/.test(ref)) return null;

  try {
    const raw = execFileSync("git", ["show", `${ref}:${relativePath}`], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    return parseReleaseNotes(raw, `${ref}:${relativePath}`);
  } catch (error) {
    if (error.status === 128) {
      // A commit can predate release notes. A missing comparison commit is an error.
      execFileSync("git", ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`], {
        cwd: repoRoot,
        stdio: ["ignore", "pipe", "pipe"]
      });
      // Older deployed commits predate the relocation; retain their version baseline.
      if (relativePath === releaseNotesRelativePath) {
        return readReleaseNotesFromGitRef(ref, "release/release-notes.json");
      }
      return null;
    }
    throw error;
  }
}

export function getCurrentReleaseVersion(notes = readReleaseNotesFile()) {
  return notes.currentVersion;
}

if (isMainModule(import.meta.url)) {
  process.stdout.write(`${getCurrentReleaseVersion()}\n`);
}
