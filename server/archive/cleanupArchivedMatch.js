// boardgame.io's InMemory.wipe leaves the initial state and the full move log behind.
const clearMatchHistory = (serverDb, matchID) => {
  serverDb.initial?.delete?.(matchID);
  serverDb.log?.delete?.(matchID);
};

// The lobby invokes db.wipe directly when the last seat leaves. Keep the
// adapter's synchronous/asynchronous contract for that path and for retention.
export const installMatchWipeCleanup = (serverDb, onWipe) => {
  const wipe = serverDb.wipe.bind(serverDb);
  serverDb.wipe = (matchID) => {
    const finish = (result) => {
      clearMatchHistory(serverDb, matchID);
      onWipe(matchID);
      return result;
    };
    const result = wipe(matchID);
    return result?.then ? result.then(finish) : finish(result);
  };
};

export const cleanupArchivedMatch = async ({ matchID, serverDb } = {}) => {
  if (!matchID) {
    throw new Error("matchID is required");
  }

  if (!serverDb?.wipe) {
    throw new Error("A live boardgame.io DB is required to clean archived matches");
  }

  await serverDb.wipe(matchID);
  clearMatchHistory(serverDb, matchID);

  return {
    matchID,
    cleanedUp: true,
  };
};
