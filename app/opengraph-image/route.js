import { redirect } from "next/navigation";
import { SHARE_IMAGE_PATH } from "../metadata";

// Keep the unversioned redirect fresh as new versions of the artwork ship.
export const dynamic = "force-dynamic";

export function GET() {
  redirect(SHARE_IMAGE_PATH);
}
