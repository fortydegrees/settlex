import React from "react";
import { cn } from "./cn";

export function HeavyButton({ children, className, faceClassName, type = "button", ...props }) {
  return (
    <button
      type={type}
      className={cn("settlehex-ui-heavy settlehex-ui-focus", className)}
      {...props}
    >
      <span className={cn("settlehex-ui-heavy-face", faceClassName)}>{children}</span>
    </button>
  );
}
