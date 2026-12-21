# Third-party notices

Bundled third-party source, artwork and font notices are listed below, followed
by authorship records for project assets. Package-manager dependencies retain
their respective licenses.

## Unicode emoji names and sequences

[Emoji picker data](../app/_features/account/emojiData.json) is derived from
[Unicode Emoji 17.0](https://www.unicode.org/Public/17.0.0/emoji/emoji-test.txt)
under the [Unicode License v3](../LICENSES/Unicode-3.0.txt). It contains each
fully qualified emoji and standalone component with its English name, grouped
in source order. The picker uses the device’s emoji font outside the bundled
Fluent artwork.

## Microsoft Fluent Emoji artwork

This repository includes artwork from
[Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji),
copyright (c) Microsoft Corporation, under the MIT License. The complete
[Microsoft MIT notice](../LICENSES/Microsoft-Fluent-Emoji-MIT.txt) is retained
for these assets and adaptations of them.

The following shipped SVGs match upstream files at revision
[`1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets),
checked on 10 November 2026. Upstream paths are relative to `assets/`.

| Shipped file | Upstream file |
| --- | --- |
| `public/svgs/palette-themes/emoji/icon_desert.svg` | `Cactus/Flat/cactus_flat.svg` |
| `public/svgs/palette-themes/emoji/icon_ore.svg` | `Rock/Flat/rock_flat.svg` |
| `public/svgs/palette-themes/emoji/icon_sheep.svg` | `Ewe/Flat/ewe_flat.svg` |
| `public/svgs/palette-themes/emoji/icon_wheat.svg` | `Sheaf of rice/Flat/sheaf_of_rice_flat.svg` |
| `public/svgs/palette-themes/emoji/icon_wood.svg` | `Wood/Flat/wood_flat.svg` |
| `public/svgs/plus/plus.svg` | `Plus/Color/plus_color.svg` |

These symbols use the same revision with local changes to keep their
edges sharp around filtered shading in WebKit.

| Adapted file | Upstream file |
| --- | --- |
| `public/svgs/plus/check_mark_button.svg` | `Check mark button/Color/check_mark_button_color.svg` |
| `public/svgs/plus/circled_m.svg` | `Circled m/Color/circled_m_color.svg` |

The player avatar SVGs below use the same upstream revision. The MIT notice
is also served with the [avatar artwork](../public/svgs/avatars/LICENSE.txt).

| Shipped file | Upstream file |
| --- | --- |
| `public/svgs/avatars/1f600.svg` | `Grinning face/Color/grinning_face_color.svg` |
| `public/svgs/avatars/1f603.svg` | `Grinning face with big eyes/Color/grinning_face_with_big_eyes_color.svg` |
| `public/svgs/avatars/1f604.svg` | `Grinning face with smiling eyes/Color/grinning_face_with_smiling_eyes_color.svg` |
| `public/svgs/avatars/1f601.svg` | `Beaming face with smiling eyes/Color/beaming_face_with_smiling_eyes_color.svg` |
| `public/svgs/avatars/1f606.svg` | `Grinning squinting face/Color/grinning_squinting_face_color.svg` |
| `public/svgs/avatars/1f60e.svg` | `Smiling face with sunglasses/Color/smiling_face_with_sunglasses_color.svg` |
| `public/svgs/avatars/1f929.svg` | `Star-struck/Color/star-struck_color.svg` |
| `public/svgs/avatars/1f973.svg` | `Partying face/Color/partying_face_color.svg` |
| `public/svgs/avatars/1f60f.svg` | `Smirking face/Color/smirking_face_color.svg` |
| `public/svgs/avatars/1f920.svg` | `Cowboy hat face/Color/cowboy_hat_face_color.svg` |
| `public/svgs/avatars/1f913.svg` | `Nerd face/Color/nerd_face_color.svg` |
| `public/svgs/avatars/1f608.svg` | `Smiling face with horns/Color/smiling_face_with_horns_color.svg` |
| `public/svgs/avatars/1f978.svg` | `Disguised face/Color/disguised_face_color.svg` |
| `public/svgs/avatars/1f607.svg` | `Smiling face with halo/Color/smiling_face_with_halo_color.svg` |
| `public/svgs/avatars/1f911.svg` | `Money-mouth face/Color/money-mouth_face_color.svg` |
| `public/svgs/avatars/1f92a.svg` | `Zany face/Color/zany_face_color.svg` |
| `public/svgs/avatars/1f916.svg` | `Robot/Color/robot_color.svg` |

The [avatar sheets](../public/svgs/avatars/fluent/) contain 3,127 additional
Color SVGs rasterised from that revision under the same Microsoft MIT
licence. The [asset map](../app/_features/account/fluentAvatars.json) lists
the emoji on each WebP sheet in row order. The [licence](../public/svgs/avatars/LICENSE.txt)
is served alongside the artwork.

To rebuild the sheets, match each upstream `metadata.json` field `unicode`
or `unicodeSkintones` to the [picker data](../app/_features/account/emojiData.json),
ignoring U+FE0F only. Skin tone folders run Default, Light, Medium-Light,
Medium, Medium-Dark and Dark. For each category, split the picker data into
pages of 24, then skip missing matches and standalone avatar SVGs, including
the custom SettleHex guest. Omit empty sheets. Render the corresponding
`Color` SVGs with Sharp 0.35.5 at density 288, contained in 96×96 pixels with
4 transparent pixels on each side. Pack six 104-pixel cells per row, encode
WebP at quality 90, alpha quality 100 and effort 4, and name each file for
the first 12 hex digits of the encoded file’s SHA-256.

`public/svgs/plus/circled_plus_green copy.svg` also retains path geometry from
Fluent Emoji's Plus and Circled m artwork, with local composition, colour
and shading changes. The upstream notice applies to the retained Microsoft artwork.
This mapping records verified sources; it is not a complete provenance inventory
for every SVG in the repository.

## Fredoka and Outfit web fonts

The site serves local variable fonts from `app/fonts/`. The WOFF2 files
are losslessly compressed from the full upstream TrueType fonts at Google
Fonts revision `7af0d90b4d532ffa4b041937b560c6df4e7b1e95`.

- Fredoka is copyright 2016 The Fredoka Project Authors and distributed
  under SIL Open Font License 1.1. [Source](https://github.com/google/fonts/tree/7af0d90b4d532ffa4b041937b560c6df4e7b1e95/ofl/fredoka) · [Included notice](../public/fonts/Fredoka-OFL.txt)
- Outfit is copyright 2021 The Outfit Project Authors and distributed
  under SIL Open Font License 1.1. [Source](https://github.com/google/fonts/tree/7af0d90b4d532ffa4b041937b560c6df4e7b1e95/ofl/outfit) · [Included notice](../public/fonts/Outfit-OFL.txt)

## Static Outfit fonts

Files: `public/fonts/Outfit-Bold.ttf`, `Outfit-Black.ttf`, and
`Outfit-Medium.ttf`.

Copyright 2021 The Outfit Project Authors
(https://github.com/Outfitio/Outfit-Fonts).

The files identify SIL Open Font License 1.1 in their embedded metadata.
The complete notice is included in [Outfit-OFL.txt](../public/fonts/Outfit-OFL.txt),
retrieved from the [Google Fonts Outfit distribution](https://github.com/google/fonts/tree/main/ofl/outfit).

## settlers-setup board specification

`game-core/src/spec.ts` cites and adapts the standard-board specification from
[settlers-setup](https://github.com/cgagliardi/settlers-setup/blob/5ae568ae5cbaf5a35a25f20bfd54a6c38d4c5b0a/src/app/board/specs/standard.ts).
The resource-count construction, board-spec fields and roll-number list retain
recognizable upstream structure; local geometry, ports and bank setup differ.

Copyright (c) 2020 Cory Gagliardi. The pinned upstream
[MIT notice](../LICENSES/settlers-setup-MIT.txt) is preserved in full. This is the
notice for that source, not a selection of the overall project's license.

## Button Sounds press samples

`public/sounds/button-sounds/low-thumps.mp3` and `hi75-soft.mp3` are sample
sprites from [Button Sounds](https://buttons.joshwcomeau.com/)
(npm `button-sounds` 1.0.0, `assets/`), copied on 3 December 2026. On
12 December 2026 both were re-encoded as variable-bitrate MP3s with FFmpeg
(`libmp3lame -q:a 2`). The sample positions are unchanged.
Copyright (c) 2026-present Josh Comeau, under the MIT License; the complete
[MIT notice](../LICENSES/button-sounds-MIT.txt) is retained. The package
itself is not a dependency: `app/ui/pressSounds.js` plays the files with the
project's existing Howler, using the package's sprite layout.

`public/sounds/chat-message.mp3` is a modified excerpt of the same package's
`mx-master-3.mp3`: the first 7 ms of its first press sample, low-passed at
2 kHz, given a rounded 2 ms start, faded out and lowered in level (3 December
2026). The same copyright and MIT notice apply.

## Other source and assets

David Pratt created the current settlement, city and road artwork in Inkscape.
He also confirmed on 10 November 2026 that he created all currently shipped
sounds in `public/sounds/`, apart from the Button Sounds samples in
`public/sounds/button-sounds/` and the `chat-message.mp3` excerpt listed above. This supersedes the earlier uncertainty about the
authorship of the older effects; the private synthesis kit is not the source
of every clip.

`public/sounds/city-lift.mp3` is a reversed, trimmed and filtered excerpt of
David Pratt's `public/sounds/settle.mp3` (15 December 2026). It uses the
same source recording and contains no additional samples.

`public/sounds/placement-complete.mp3` (Ripple, 21 December 2026) was
synthesised for SettleHex using David Pratt's private sound kit. It quotes
the opening jingle and uses no external samples. No third-party licence
or credit applies to this cue.

See the custom [display font source](../public/fonts/settlehex-display/README.md)
and [native source provenance](../native/settlegraph/PROVENANCE.md).
These notices do not select an overall project license or resolve all asset terms.
