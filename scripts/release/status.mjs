#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { isMainModule } from "../lib/is-main-module.mjs";
import { isDeepStrictEqual } from "node:util";

import {
  validateReleaseApproval,
  validateReleaseNotes,
  validateReleaseVersionBump
} from "./check-release.mjs";
import {
  readReleaseNotesFile,
  readReleaseNotesFromGitRef,
  releaseNotesRelativePath,
  repoRoot
} from "./read-release-notes.mjs";

const deploymentInfraPaths = new Set([
  ".github/workflows/deploy-prod.yml",
  ".dockerignore",
  "Dockerfile.game",
  "Dockerfile.web",
  "infra/Caddyfile",
  "infra/docker-compose.prod.yml",
  "next.config.js",
  "game-core/package.json",
  "pnpm-workspace.yaml",
  "package.json",
  "pnpm-lock.yaml"
]);

const normalizePath = (filePath) => String(filePath).replaceAll("\\", "/");

export function hasReleaseNotesChanged(
  changedPaths,
  releasePath = releaseNotesRelativePath
) {
  const normalizedReleasePath = normalizePath(releasePath);
  return changedPaths.some(
    (filePath) => normalizePath(filePath) === normalizedReleasePath
  );
}

export function hasDeploymentInfraChanged(changedPaths) {
  return changedPaths.some((filePath) => {
    const normalized = normalizePath(filePath);
    return deploymentInfraPaths.has(normalized) ||
      normalized.startsWith("infra/scripts/") || normalized.startsWith("patches/") ||
      (normalized.startsWith("native/settlegraph/") && /(?:\.rs|Cargo\.toml|Cargo\.lock)$/.test(normalized));
  });
}

export function getChangedPaths(baseRef = "origin/main") {
  try {
    const trackedOutput = execFileSync("git", ["diff", "--name-only", baseRef, "--"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const untrackedOutput = execFileSync(
      "git",
      ["ls-files", "--others", "--exclude-standard"],
      {
        cwd: repoRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
    return [
      ...new Set(
        `${trackedOutput}\n${untrackedOutput}`.split(/\r?\n/).filter(Boolean)
      )
    ];
  } catch (error) {
    throw new Error(`Cannot compare the checkout with ${baseRef}: ${error.message}`, { cause: error });
  }
}

export function buildRequiredChecks({
  baseRef,
  releaseNotesChanged,
  deploymentInfraChanged
}) {
  const checks = ["pnpm release:check -- --require-approved", "pnpm verify"];

  if (releaseNotesChanged) {
    checks.splice(1, 0, `pnpm release:check -- --require-bump-from ${baseRef}`);
  }

  if (deploymentInfraChanged) {
    checks.push(
      "pnpm exec vitest run server/__tests__/deploymentFiles.source.test.js --reporter=dot",
      "bash -n infra/scripts/deploy-prod.sh",
      "bash -n infra/scripts/deploy-prod-from-git.sh",
      "docker build -f Dockerfile.web .",
      "docker build -f Dockerfile.game ."
    );
  }

  return checks;
}

export function getReleaseStatus({
  baseRef = "origin/main",
  changedPaths = getChangedPaths(baseRef),
  currentNotes = readReleaseNotesFile(),
  previousNotes = readReleaseNotesFromGitRef(baseRef)
} = {}) {
  const problems = [];
  let releaseSummary = null;

  try {
    releaseSummary = validateReleaseNotes(currentNotes);
  } catch (error) {
    problems.push(error.message);
  }

  try {
    validateReleaseApproval(currentNotes);
  } catch (error) {
    problems.push(error.message);
  }

  // Moving or reformatting the file does not publish new release-note content.
  const releaseNotesChanged = hasReleaseNotesChanged(changedPaths) &&
    !isDeepStrictEqual(currentNotes, previousNotes);
  const deploymentInfraChanged = hasDeploymentInfraChanged(changedPaths);

  if (releaseNotesChanged && previousNotes) {
    try {
      validateReleaseVersionBump(currentNotes, previousNotes);
    } catch (error) {
      problems.push(error.message);
    }
  }

  return {
    ok: problems.length === 0,
    baseRef,
    currentVersion: releaseSummary?.currentVersion ?? currentNotes?.currentVersion,
    currentTitle: releaseSummary?.currentRelease?.title,
    approved: releaseSummary?.currentRelease?.approved === true,
    releaseNotesChanged,
    deploymentInfraChanged,
    changedPaths,
    requiredChecks: buildRequiredChecks({
      baseRef,
      releaseNotesChanged,
      deploymentInfraChanged
    }),
    problems
  };
}

export function formatReleaseStatus(status) {
  const lines = [
    `Release: r${status.currentVersion ?? "?"}${status.approved ? " approved" : " not approved"}`,
    `Title: ${status.currentTitle || "(missing)"}`,
    `Base: ${status.baseRef}`,
    `Release notes changed: ${status.releaseNotesChanged ? "yes" : "no"}`,
    `Deploy infra changed: ${status.deploymentInfraChanged ? "yes" : "no"}`,
    `Release gate: ${status.ok ? "ready" : "blocked"}`
  ];

  if (status.problems.length > 0) {
    lines.push("", "Problems:");
    status.problems.forEach((problem) => lines.push(`- ${problem}`));
  }

  lines.push("", "Required checks:");
  status.requiredChecks.forEach((check) => lines.push(`- ${check}`));

  return `${lines.join("\n")}\n`;
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    const baseIndex = args.indexOf("--base");
    const baseRef = baseIndex === -1 ? "origin/main" : args[baseIndex + 1];
    if (!baseRef || baseRef.startsWith("-")) throw new Error("--base requires a Git ref");
    const status = getReleaseStatus({ baseRef });
    process.stdout.write(args.includes("--json")
      ? `${JSON.stringify(status, null, 2)}\n`
      : formatReleaseStatus(status));
    if (!status.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`Release status failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
