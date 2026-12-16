import {
  getLocalStorage,
  LEGACY_LOBBY_PROFILE_KEYS,
  removeBrowserStorage,
} from "../../../lib/client/browserStorage.js";
import {
  PLAYER_COLOR_PICKER_OPTIONS,
  normalizePlayerColorId,
} from "../theme/playerColors";
import { buildGeneratedPlayerUsername } from "../../../lib/shared/guestUsername";

export const EMOJI_OPTIONS = [
  "😀", "😃", "😄", "😁",
  "😆", "😎", "🤩", "🥳",
  "😏", "🤠", "🤓", "😈",
  "🥸", "😇", "🤑", "🤪",
];

// Older clients saved a second copy of the account here. Clear it on logout.
export function clearStoredPlayerIdentity(storage = getLocalStorage()) {
  for (const key of LEGACY_LOBBY_PROFILE_KEYS) {
    try {
      removeBrowserStorage(storage, key);
    } catch {
      // A blocked write for one field must not prevent clearing the others.
    }
  }
}

const pickRandom = (values) =>
  values[Math.floor(Math.random() * values.length)];

const pickRandomEmoji = () => pickRandom(EMOJI_OPTIONS);
const pickRandomColor = () =>
  pickRandom(PLAYER_COLOR_PICKER_OPTIONS.map((option) => option.id));

export const buildSuggestedPlayerIdentity = ({
  buildUsername = buildGeneratedPlayerUsername,
  pickEmoji = pickRandomEmoji,
  pickColor = pickRandomColor,
} = {}) => ({
  name: buildUsername(),
  emoji: pickEmoji(),
  color: normalizePlayerColorId(pickColor()),
});
