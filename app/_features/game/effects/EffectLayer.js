import React, { forwardRef } from "react";
import ReactDOM from "react-dom";

export const EffectLayer = forwardRef(function EffectLayer(_, ref) {
  if (typeof document === "undefined") {
    return null;
  }

  const node = (
    <div
      ref={ref}
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: "var(--settlehex-ui-z-game-effect)"
      }}
    />
  );

  return ReactDOM.createPortal(node, document.body);
});
