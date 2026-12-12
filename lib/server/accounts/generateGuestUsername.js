import { randomInt } from "node:crypto";
import { buildGeneratedGuestUsername, buildGeneratedPlayerUsername } from "../../shared/guestUsername.js";

const inclusiveRandomInt = (min, max) => randomInt(min, max + 1);

export const generateGuestUsername = (attempt = 0) =>
  buildGeneratedGuestUsername({ randomInt: inclusiveRandomInt, attempt });

export const generatePlayerUsername = () =>
  buildGeneratedPlayerUsername({ randomInt: inclusiveRandomInt });
