import { createGameHistoryMetadata } from "../../../metadata.js";

export { default } from "./page-content.js";

export async function generateMetadata({ params }) {
  return createGameHistoryMetadata((await params)?.username);
}
