import React from "react";
import { Presence } from "./Presence";

// Keep this mounted and clear the message to close it. Spacing and optional
// actions fold with the text. Only the message belongs in the live region.
export function InlineNotice({ children, role = "alert", className, actions }) {
  return (
    <Presence show={Boolean(children)} collapse>
      <div className={className}>
        <span role={role}>{children}</span>
        {actions}
      </div>
    </Presence>
  );
}
