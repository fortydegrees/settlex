const { readEnvironment } = require("./lib/config/environment.cjs");
const { createHash } = require("node:crypto");
const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");

// Use the same content IDs for the client's URLs and the server's cache
// policy. A stale or unversioned request must still revalidate.
const soundDir = path.join(__dirname, "public", "sounds");
const soundVersions = Object.fromEntries(
  readdirSync(soundDir, { recursive: true })
    .filter(file => file.endsWith(".mp3"))
    .sort()
    .map(file => [
      `/sounds/${file.split(path.sep).join("/")}`,
      createHash("sha256").update(readFileSync(path.join(soundDir, file))).digest("hex").slice(0, 16)
    ])
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  env: {
    ...Object.fromEntries([
      "NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2", "NEXT_PUBLIC_SETTLEHEX_RELEASE_VERSION",
      "NEXT_PUBLIC_SETTLEHEX_BUILD_SHA", "NEXT_PUBLIC_SETTLEHEX_BUILD_DATE",
    ].map(name => [name, readEnvironment(process.env, name) ?? ""])),
    NEXT_PUBLIC_SETTLEHEX_SOUND_VERSIONS: JSON.stringify(soundVersions)
  },
  async headers() {
    return Object.entries(soundVersions).map(([source, version]) => ({
      source,
      has: [{ type: "query", key: "v", value: version }],
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
    }));
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      bufferutil: false,
      "utf-8-validate": false,
    };
    return config;
  },
};

module.exports = nextConfig
