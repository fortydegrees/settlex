import { MAX_USERNAME_LENGTH, USERNAME_PATTERN } from "../../shared/username.js";
import { containsSlur } from "../../shared/chatModeration.js";

const createInputError = (message) =>
  Object.assign(new Error(message), {
    code: "INVALID_ACCOUNT_IDENTITY",
    status: 400,
  });

export { MAX_USERNAME_LENGTH };

export const normalizeUsername = (value) => {
  if (typeof value !== "string") {
    throw createInputError("Username is required");
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (!normalized) {
    throw createInputError("Username is required");
  }

  if (normalized.length > MAX_USERNAME_LENGTH) {
    throw createInputError(`Username must be ${MAX_USERNAME_LENGTH} characters or fewer`);
  }

  if (!USERNAME_PATTERN.test(normalized)) {
    throw createInputError(
      "Username can only use English letters, numbers, and underscores"
    );
  }

  if (containsSlur(normalized)) throw createInputError("Choose another username.");
  return normalized;
};

export const normalizeAvatarValue = (value, fieldName) => {
  if (typeof value !== "string" || !value.trim()) {
    throw createInputError(`${fieldName} is required`);
  }

  return value.trim();
};
