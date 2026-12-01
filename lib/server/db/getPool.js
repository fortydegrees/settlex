import environment from "../../config/environment.cjs";
const { readEnvironment } = environment;
import pg from "pg";

const { Pool } = pg;
const LOCAL_DEVELOPMENT_DATABASE_URL =
  "postgres://settlehex:settlehex@localhost:55432/settlehex";
const BUILD_TIME_DATABASE_URL =
  "postgres://settlehex:settlehex@postgres:5432/settlehex";

const pools = new Map();

export const getDatabaseUrl = ({ connectionString = process.env.DATABASE_URL } = {}) => {
  const resolved = connectionString?.trim();
  if (resolved) return resolved;
  if (readEnvironment(process.env, "SETTLEHEX_ALLOW_BUILD_TIME_SERVER_PLACEHOLDERS") === "1") {
    return BUILD_TIME_DATABASE_URL;
  }
  if (process.env.NODE_ENV !== "production") {
    return LOCAL_DEVELOPMENT_DATABASE_URL;
  }
  throw new Error("DATABASE_URL is required");
};

const getNamedPool = (role, { connectionString } = {}) => {
  const resolved = getDatabaseUrl({ connectionString });
  const key = `${role}:${resolved}`;
  if (pools.has(key)) return pools.get(key);

  const pool = new Pool({ connectionString: resolved });
  pool.on("error", (error) => {
    console.error("Postgres pool idle-client error", error);
  });
  pools.set(key, pool);
  return pool;
};

export const getPool = (options) => getNamedPool("data", options);
// A match lock spans lobby requests and independent SQL transactions. Its holder
// must still be able to check out a data connection when every lock slot is busy.
export const getMatchLockPool = (options) => getNamedPool("match-lock", options);

export const resetPoolForTests = async () => {
  const activePools = [...pools.values()];
  pools.clear();
  await Promise.all(activePools.map(pool => pool.end()));
};
