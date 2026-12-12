import { lobbyColorsConflict } from "../../../../lib/shared/lobbyColors";
import { PLAYER_COLOR_OPTIONS } from "../../theme/playerColors";
import { describeLobbyFailure } from "./lobbyRequests";

const ownSeat = (lobby) => lobby?.seats?.find((seat) => seat.isYou);
const MAX_WRITES_PER_CHOICE = 2;

function eligibleSeat(lobby, intent) {
  const seat = ownSeat(lobby);
  if (!seat?.seatKey || lobby.id !== intent.lobbyId || lobby.status !== "open" || lobby.starting ||
      !lobby.viewer?.seated || seat.seatKey !== intent.seatKey || seat.isHost !== intent.isHost ||
      lobby.settingsKey !== intent.settingsKey) return null;
  if (intent.field === "ready") return !seat.isHost && typeof intent.value === "boolean" ? seat : null;
  const available = PLAYER_COLOR_OPTIONS.some(({ id }) => id === intent.value) &&
    !lobby.seats.some((other) => !other.isYou && lobbyColorsConflict(intent.value, other.color));
  return available ? seat : null;
}

export function previewLobbySeat(lobby, intents) {
  const changes = {};
  for (const intent of intents) {
    if (eligibleSeat(lobby, intent)) changes[intent.field] = intent.value;
  }
  if (!Object.keys(changes).length) return lobby;
  return { ...lobby, seats: lobby.seats.map((seat) => seat.isYou ? { ...seat, ...changes } : seat) };
}

// One queue for this room visit. Ready and colour can each change their mind
// while a write is in flight, without erasing the other field's choice.
export function createLobbySeatChanges({ lobby, write, read, active, onConfirm, onPreview, onError }) {
  const choices = new Map();
  const publish = () => onPreview([...choices.values()]);
  let confirmed = lobby;
  let uncertain = null;

  function select(patch, displayedLobby = confirmed) {
    if (!active()) return false;
    const seat = ownSeat(displayedLobby);
    const field = patch.ready == null ? "color" : "ready";
    const intent = { field, value: patch[field], lobbyId: displayedLobby?.id, seatKey: seat?.seatKey,
      isHost: seat?.isHost, settingsKey: patch.settingsKey ?? displayedLobby?.settingsKey, writes: 0 };
    if (!eligibleSeat(confirmed, intent)) return false;
    choices.set(field, intent);
    publish();
    return true;
  }

  function accept(snapshot) {
    if (!snapshot || snapshot.id !== lobby.id || !snapshot.viewer) throw new Error("Couldn’t confirm your lobby seat.");
    confirmed = snapshot;
    onConfirm(snapshot);
    publish();
  }

  function discard(intent, message) {
    if (choices.get(intent.field) !== intent) return;
    choices.delete(intent.field);
    publish();
    if (message) onError(message);
  }

  async function flush() {
    while (active() && choices.size) {
      const intent = choices.values().next().value;
      const { field, value, seatKey, isHost, settingsKey } = intent;
      const seat = eligibleSeat(confirmed, intent);
      if (!seat) {
        discard(intent, "The lobby changed. Check your seat and try again.");
        continue;
      }
      const editVersion = seat.editVersion ?? 0;
      // A timed-out write may arrive after our GET. A versioned no-op consumes
      // its old version, so a reversal remains authoritative in either order.
      if (seat[field] === value && uncertain?.version !== editVersion) {
        discard(intent);
        continue;
      }
      intent.writes += 1;
      try {
        const snapshot = await write({ [field]: value, seatKey, isHost, settingsKey, editVersion });
        if (!active()) return;
        accept(snapshot);
        uncertain = null;
        discard(intent);
      } catch (error) {
        if (!active()) return;
        const definite = error.status >= 400 && error.status < 500 && error.status !== 408;
        const predecessor = uncertain;
        if (!definite) uncertain = { field, value, version: editVersion };
        try {
          const snapshot = await read();
          if (!active()) return;
          accept(snapshot);
        } catch (readError) {
          if (active()) {
            choices.clear();
            publish();
            onError(describeLobbyFailure(readError, "Couldn’t confirm your seat. Try again."));
          }
          return;
        }
        const current = ownSeat(confirmed);
        const predecessorWon = predecessor?.version === editVersion &&
          current?.editVersion === editVersion + 1 && current[predecessor.field] === predecessor.value;
        if (current?.editVersion !== editVersion) uncertain = null;
        if (choices.get(field) !== intent) continue;
        if (eligibleSeat(confirmed, intent) && current[field] === value && !uncertain) {
          discard(intent);
        } else if (!definite && current?.editVersion !== editVersion && !predecessorWon) {
          discard(intent, "Your seat changed. Check your selection and try again.");
        } else if ((definite && !(error.code === "SEAT_CHANGED" && predecessorWon)) ||
            intent.writes >= MAX_WRITES_PER_CHOICE) {
          discard(intent, describeLobbyFailure(error, "Couldn’t update your seat. Try again."));
        }
      }
    }
  }

  return { select, flush };
}
