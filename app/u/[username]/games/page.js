import { createGameHistoryMetadata } from "../../../metadata.js";
import { usernameFromParam } from "../../../../lib/shared/username.js";

export { default } from "./page-content.js";

export async function generateMetadata({ params }) {
  return createGameHistoryMetadata(usernameFromParam((await params)?.username));
}
