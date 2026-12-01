export class ArchiveManager {
  constructor({
    archiveFinishedMatch,
    cleanupArchivedMatch,
    cleanupEnabled = false,
    graceMs = 5_000,
    logger = console,
  } = {}) {
    this.archiveFinishedMatch = archiveFinishedMatch;
    this.cleanupArchivedMatch = cleanupArchivedMatch;
    this.cleanupEnabled = cleanupEnabled;
    this.graceMs = graceMs;
    this.logger = logger;
    this.archivingMatchIDs = new Map();
    this.archiveRetries = new Map();
    this.archivedMatchIDs = new Set();
    this.cleanupTimers = new Map();
    this.matchDataByMatch = new Map();
  }

  onMatchData(matchID, matchData) {
    this.matchDataByMatch.set(matchID, matchData);
  }

  async onState(matchID, state) {
    if (!state?.ctx?.gameover) {
      return;
    }

    if (this.archivingMatchIDs.has(matchID) || this.archivedMatchIDs.has(matchID)) {
      return;
    }

    const pending = this.archiveRetries.get(matchID);
    if (pending) clearTimeout(pending.timer);
    const attempt = {};
    this.archivingMatchIDs.set(matchID, attempt);

    try {
      await this.archiveFinishedMatch?.({
        matchID,
        state,
        matchData: this.matchDataByMatch.get(matchID) ?? [],
      });

      if (this.archivingMatchIDs.get(matchID) !== attempt) return;
      this.archiveRetries.delete(matchID);
      this.archivedMatchIDs.add(matchID);
      if (this.cleanupEnabled) {
        this.scheduleCleanup(matchID);
      }
    } catch (error) {
      if (this.archivingMatchIDs.get(matchID) !== attempt) return;
      const delayMs = Math.min(60_000, (pending?.delayMs ?? 500) * 2);
      const timer = setTimeout(() => { void this.onState(matchID, state); }, delayMs);
      timer.unref?.();
      this.archiveRetries.set(matchID, { timer, delayMs });
      this.logger?.error?.("ArchiveManager failed to archive match", {
        matchID,
        error,
      });
    } finally {
      if (this.archivingMatchIDs.get(matchID) === attempt) this.archivingMatchIDs.delete(matchID);
    }
  }

  scheduleCleanup(matchID) {
    if (this.cleanupTimers.has(matchID)) {
      return;
    }

    const timer = setTimeout(() => {
      this.cleanupTimers.delete(matchID);
      Promise.resolve(this.cleanupArchivedMatch?.({ matchID }))
        .catch(() => {})
        .finally(() => {
          this.matchDataByMatch.delete(matchID);
        });
    }, this.graceMs);

    this.cleanupTimers.set(matchID, timer);
  }

  deleteMatch(matchID) {
    const key = String(matchID);
    const cleanupTimer = this.cleanupTimers.get(key);
    if (cleanupTimer) {
      clearTimeout(cleanupTimer);
    }
    this.cleanupTimers.delete(key);
    clearTimeout(this.archiveRetries.get(key)?.timer);
    this.archiveRetries.delete(key);
    this.archivingMatchIDs.delete(key);
    this.archivedMatchIDs.delete(key);
    this.matchDataByMatch.delete(key);
  }
}
