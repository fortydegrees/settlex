# SettleHex Display — J Black v0.4

Approved custom partial display face from the "Explore SettleX wordmark redesign"
task (01a0c85b-261f-7ac0-9d61-a343f5676776). Copied without modification from
`wordmark-research/app-validation/SettleHexJStudy-Black.woff2`, 22 September 2026.
The original v0.3 e and existing metrics/outlines are retained; v0.4 adds w.

`BrandWordmark` uses the outlines from this file in `app/ui/wordmarkPath.js`.
The SVG keeps the fitted spacing when web fonts are unavailable. To reproduce
it, draw SettleHex in a 1000-unit em, with the baseline at 810, flip the glyph
y-axis and reduce the first eight advances by 18.9333, 40, 64, 32, 24, 48, 24
and 53.8 units before rounding the path coordinates.

Keep headings as live text with normal spacing. Regular UI remains Outfit. This font only
has Black/900; do not synthesize other weights or italics.

Coverage is recorded in `app/ui/displayFont.js`. `DisplayText` falls back to the
UI face for the whole string if any character is missing. Approved examples:
SettleHex, Victory!, You win!, Your turn, Settings, Rematch. Do not assume support
for arbitrary names, numbers or localization. FontBakery in the source task:
74 pass, 2 fail (incomplete case pairs and OS/2 code-page flags), 48 skip, 3 info.
This is not a complete production alphabet or a claim of cross-browser QA.

## Source lineage

A 20 October 2026 source audit verified that the shipped WOFF2 is byte-identical
to the retained v0.4 validation output (SHA-256
`e5cea15307d2afb7000b14bf31dc35a7fe481088e34cd460e89d4903070dc4df`).
The font builder assembles explicit SVG glyph paths with fontTools; the v0.4
step adds lowercase w to the v0.3 path set. It does not import outlines from an
existing font into the emitted glyph tables in the inspected build path.

The paths' visual reference was generated concept J. Its retained prompt used a
typeset Outfit Bold proof as the primary reference and an earlier generated
study as a secondary reference. Keep that design lineage visible: manually
constructing paths does not by itself establish independent design or settle
redistribution terms. Outfit's notice is retained separately. The custom face's
license/distribution decision remains open; no license is granted by this README.
