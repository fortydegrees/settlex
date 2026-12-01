import { createProfileMetadata } from "../../metadata.js";

export { default } from "./page-content.js";

export async function generateMetadata({ params }) {
  return createProfileMetadata((await params)?.username);
}
