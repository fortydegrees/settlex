import React, { useId, useLayoutEffect, useRef } from "react";

// Project the six perimeter corners of a solid cube. The rounded stroke
// fills the bevels between the pip faces even when a side is edge-on.
function cubeOutline(m) {
  // A core of 60 units plus a round bevel of 20 on each end gives
  // the 100-unit face the same silhouette at every angle.
  const x = m.m13 < 0 ? -30 : 30;
  const y = m.m23 < 0 ? -30 : 30;
  const z = m.m33 < 0 ? -30 : 30;
  return [[-x, y, z], [-x, -y, z], [x, -y, z], [x, -y, -z], [x, y, -z], [-x, y, -z]]
    .map(([a, b, c]) => `${a * m.m11 + b * m.m21 + c * m.m31},${a * m.m12 + b * m.m22 + c * m.m32}`)
    .join(" ");
}

// WebKit can flatten the nested CSS cube when the HUD fades. Use one SVG
// for the whole solid, following the game's animated rotation and pip layout.
export function SolidDieFaces({ bodyRef, rotation, rollMs, rollId, faces, faceRotations }) {
  const mask = useId();
  const layer = useRef(null);
  useLayoutEffect(() => {
    const outline = layer.current.querySelector("polygon");
    const sides = layer.current.querySelectorAll("[data-die-side]");
    const rotations = faceRotations.map(value => new DOMMatrixReadOnly(value));
    let frame;
    function paint(transform) {
      const cube = new DOMMatrixReadOnly(transform);
      outline.setAttribute("points", cubeOutline(cube));
      sides.forEach((node, i) => {
        const m = cube.multiply(rotations[i]);
        node.style.visibility = m.m33 > 0.001 ? "visible" : "hidden";
        if (m.m33 <= 0.001) return;
        // Set the face plane half a die along its normal. Light from above
        // and to the left so the two side faces remain distinct at rest.
        node.setAttribute("transform", `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${50 * m.m31} ${50 * m.m32})`);
        const light = Math.min(1, Math.max(0, m.m33 - 0.24 * m.m31 - 0.32 * m.m32));
        node.setAttribute("fill", `rgb(${181 + 74 * light},${201 + 54 * light},${224 + 31 * light})`);
      });
    }
    function follow() {
      paint(getComputedStyle(bodyRef.current).transform);
      frame = requestAnimationFrame(follow);
    }
    paint(rotation);
    if (rollMs) frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [bodyRef, rotation, rollMs, rollId, faceRotations]);

  // At rest the bevel projects to 60√2 + 40 units. Frame it at the same
  // apparent width as the desktop die's full diagonal (√2 times its side).
  return (
    <svg ref={layer} aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible" viewBox="-44.5 -44.5 89 89">
      <radialGradient id={mask + "-face"}>
        <stop stopColor="#172539" stopOpacity=".09" />
        <stop offset="1" stopColor="#172539" stopOpacity="0" />
      </radialGradient>
      <mask id={mask} maskUnits="userSpaceOnUse" x="-90" y="-90" width="180" height="180">
        <polygon fill="white" stroke="white" strokeWidth="40" strokeLinejoin="round" />
      </mask>
      <g mask={`url(#${mask})`}>
        <rect x="-90" y="-90" width="180" height="180" fill="#d7e2ee" />
        {faces.map((pips, i) => (
          <g key={i} data-die-side="">
            <rect x="-50" y="-50" width="100" height="100" rx="29" />
            <rect x="-50" y="-50" width="100" height="100" rx="29" fill={`url(#${mask}-face)`} />
            <g transform="scale(.93) translate(-50 -50)" fill="#0c1522">{pips.props.children}</g>
          </g>
        ))}
      </g>
    </svg>
  );
}
