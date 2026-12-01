import { readFile, mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { readJsonLines } from "./readJsonLines.mjs";
import { BOARD_FAMILIES, EVALUATOR_VERSIONS, GENERATOR_VERSIONS } from "../constants.mjs";

const CATALOG_BOARD_CONFIGS = Object.freeze({
  [BOARD_FAMILIES.OFFICIAL_SPIRAL]: "standard-official-spiral",
  [BOARD_FAMILIES.FREEFORM_NATIVE_PORTS]: "standard-random"
});

function assertNonEmptyString(value, name) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
}

function assertFiniteNumber(value, name) {
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be finite`);
  }
}

function assertPositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function assertPublishableManifest(manifest) {
  if (manifest?.status !== "complete") {
    throw new Error("Source manifest must be complete");
  }
  if (!Object.hasOwn(CATALOG_BOARD_CONFIGS, manifest.family)) {
    throw new Error(`Source manifest family ${manifest.family} cannot be published`);
  }
  const generatorVersion = GENERATOR_VERSIONS[manifest.family];
  if (manifest.generatorVersion !== generatorVersion) {
    throw new Error(`Source manifest generatorVersion must be ${generatorVersion}`);
  }
  if (manifest.evaluatorVersion !== EVALUATOR_VERSIONS.V3) {
    throw new Error(`Source manifest evaluatorVersion must be ${EVALUATOR_VERSIONS.V3}`);
  }
  if (!Number.isInteger(manifest.startSeed) || manifest.startSeed < 0) {
    throw new Error("Source manifest startSeed must be a non-negative integer");
  }
  assertPositiveInteger(manifest.count, "Source manifest count");
  assertNonEmptyString(manifest.v3FeatureVersion, "Source manifest v3FeatureVersion");
  assertNonEmptyString(manifest.v3PolicyVersion, "Source manifest v3PolicyVersion");
  assertNonEmptyString(manifest.v3ProfileHash, "Source manifest v3ProfileHash");
}

function assertScores(scores) {
  if (scores == null || typeof scores !== "object") {
    throw new Error("Ranked record scores must be an object");
  }
  for (const name of ["fairness", "quality", "interest"]) {
    assertFiniteNumber(scores[name], `Ranked record scores.${name}`);
  }
}

function assertRankedRecord(record, manifest) {
  if (!Number.isInteger(record.seed) || record.seed < 0) {
    throw new Error("Ranked record seed must be a non-negative integer");
  }
  if (record.generatorFamily !== manifest.family) {
    throw new Error(`Ranked record generatorFamily must be ${manifest.family}`);
  }
  if (record.generatorVersion !== manifest.generatorVersion) {
    throw new Error(`Ranked record generatorVersion must be ${manifest.generatorVersion}`);
  }
  if (record.evaluatorVersion !== manifest.evaluatorVersion) {
    throw new Error(`Ranked record evaluatorVersion must be ${manifest.evaluatorVersion}`);
  }
  assertNonEmptyString(record.boardHash, "Ranked record boardHash");
  assertNonEmptyString(record.canonicalSymmetryHash, "Ranked record canonicalSymmetryHash");
  assertFiniteNumber(record.overallScore, "Ranked record overallScore");
  assertScores(record.scores);
  if (!Array.isArray(record.tags) || record.tags.some((tag) => typeof tag !== "string")) {
    throw new Error("Ranked record tags must be an array of strings");
  }
}

function compareRankedRecords(left, right) {
  return right.overallScore - left.overallScore || left.seed - right.seed;
}

function toEntry(record, index) {
  return {
    rank: index + 1,
    seed: record.seed,
    boardHash: record.boardHash,
    canonicalSymmetryHash: record.canonicalSymmetryHash,
    overallScore: record.overallScore,
    scores: {
      fairness: record.scores.fairness,
      quality: record.scores.quality,
      interest: record.scores.interest
    },
    tags: [...record.tags]
  };
}

function validateCatalogInputs({ catalogId, runId, manifest, size }) {
  assertNonEmptyString(catalogId, "catalogId");
  assertNonEmptyString(runId, "runId");
  assertPositiveInteger(size, "size");
  assertPublishableManifest(manifest);
}

function considerRankedRecord(bestByCanonicalHash, record, manifest) {
  if (record.status !== "ranked") return;
  assertRankedRecord(record, manifest);
  const existing = bestByCanonicalHash.get(record.canonicalSymmetryHash);
  if (!existing || compareRankedRecords(record, existing) < 0) {
    bestByCanonicalHash.set(record.canonicalSymmetryHash, record);
  }
}

function catalogFromRankedRecords({ catalogId, runId, manifest, size }, bestByCanonicalHash) {
  const selected = [...bestByCanonicalHash.values()]
    .sort(compareRankedRecords)
    .slice(0, size);
  if (selected.length !== size) {
    throw new Error(`Catalog requires ${size} distinct ranked boards; found ${selected.length}`);
  }

  return {
    id: catalogId,
    generator: {
      boardConfigId: CATALOG_BOARD_CONFIGS[manifest.family],
      family: manifest.family,
      version: manifest.generatorVersion
    },
    evaluator: {
      version: manifest.evaluatorVersion,
      identity: {
        featureVersion: manifest.v3FeatureVersion,
        policyVersion: manifest.v3PolicyVersion,
        profileHash: manifest.v3ProfileHash
      }
    },
    source: {
      runId,
      startSeed: manifest.startSeed,
      count: manifest.count
    },
    selection: {
      method: "top-overall-distinct-canonical-v1",
      size
    },
    entries: selected.map(toEntry)
  };
}

export function buildCatalog({ records, ...options }) {
  validateCatalogInputs(options);
  if (!Array.isArray(records)) throw new Error("records must be an array");
  const ranked = new Map();
  for (const record of records) considerRankedRecord(ranked, record, options.manifest);
  return catalogFromRankedRecords(options, ranked);
}

const quote = (value) => JSON.stringify(value);

export function renderRuntimeCatalog(catalog) {
  const identity = catalog.evaluator.identity;
  const seeds = catalog.entries.map((entry) => entry.seed).join(", ");
  return [
    "// Generated by pnpm board:lab:catalog. Do not edit by hand.",
    "export const DUEL_FAIR_BOARD_CATALOG = Object.freeze({",
    `  id: ${quote(catalog.id)},`,
    `  boardConfigId: ${quote(catalog.generator.boardConfigId)},`,
    `  generatorFamily: ${quote(catalog.generator.family)},`,
    `  generatorVersion: ${quote(catalog.generator.version)},`,
    `  evaluatorVersion: ${quote(catalog.evaluator.version)},`,
    "  evaluatorIdentity: Object.freeze({",
    `    featureVersion: ${quote(identity.featureVersion)},`,
    `    policyVersion: ${quote(identity.policyVersion)},`,
    `    profileHash: ${quote(identity.profileHash)}`,
    "  }),",
    `  seeds: Object.freeze([${seeds}])`,
    "});",
    ""
  ].join("\n");
}

export async function publishCatalog({
  runDir,
  catalogId,
  size,
  dataOutput,
  runtimeOutput
}) {
  const resolvedRunDir = resolve(runDir);
  const resolvedDataOutput = resolve(dataOutput);
  const resolvedRuntimeOutput = resolve(runtimeOutput);
  if (resolvedDataOutput === resolvedRuntimeOutput) {
    throw new Error("Catalog data and runtime module need different output paths");
  }
  const manifest = JSON.parse(await readFile(resolve(resolvedRunDir, "manifest.json"), "utf8"));
  const options = { catalogId, runId: basename(dirname(resolvedRunDir)), manifest, size };
  validateCatalogInputs(options);
  const ranked = new Map();
  let count = 0;
  for await (const record of readJsonLines(resolve(resolvedRunDir, "candidates.jsonl"))) {
    if (record.candidateIndex !== count || record.seed !== manifest.startSeed + count) {
      throw new Error(`Candidate ${count} does not match the source manifest`);
    }
    considerRankedRecord(ranked, record, manifest);
    count++;
  }
  if (count !== manifest.count) {
    throw new Error(`Expected ${manifest.count} source candidates, found ${count}`);
  }
  const catalog = catalogFromRankedRecords(options, ranked);
  await Promise.all([
    mkdir(dirname(resolvedDataOutput), { recursive: true }),
    mkdir(dirname(resolvedRuntimeOutput), { recursive: true })
  ]);
  await Promise.all([
    writeFile(resolvedDataOutput, `${JSON.stringify(catalog, null, 2)}\n`),
    writeFile(resolvedRuntimeOutput, renderRuntimeCatalog(catalog))
  ]);
  return {
    catalog,
    dataOutput: resolvedDataOutput,
    runtimeOutput: resolvedRuntimeOutput
  };
}
