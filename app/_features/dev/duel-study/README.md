# Local 1v1 playtest

Use /dev/duel-study for two seats in one browser. No account, match server, paid model, storage or archive is required. Compare the same states in /dev/sandbox?viewportWall=1.

The study uses the [same game components as a seated phone duel](../../../../docs/agent/MOBILE_1V1_REVIEW.md). GameScreen and game/mobile-duel own the board, gestures, confirmations and feedback. MobilePlayerCockpit and useLocalPlayerDockModel own affordable actions, resources and cards. MobilePrimaryTurnButton owns rolling and ending the turn. MobileMetaDrawer owns chat and log. The study supplies the local reducer, scene menu, playback and an opponent that ranks legal moves from its own seat. It never calls a model or creates a public match.

Buying a development card and ending the turn take one tap by default. Under **Settings**, **Confirm dev card purchases** and **Hold to end turn** are independent preferences saved in this browser for phone duels on the same origin. Neither changes placement or card play.

Start with `pnpm dev` and open `/dev/duel-study` in a phone viewport. This is a manual development preview. It adds no CI, deploy or agent checks. Use the menu to start a new game or review the recorded moves. Each URL hash below also works on a fresh load.

Use the match menu's **Dice position** during a turn to compare **Above your hand**, **Below Ash** and **Fade out** on the same roll. The choice survives New game until the page reloads. For an optional dice check, open `/dev/duel-study#hand` or `/dev/duel-study#seven` and run Playwright CLI `run-code --filename=scripts/design-system/duel-roll.js`. It compares the displayed pips with the game log. Check both players visually as well.

| Start | URL suffix | What to try |
| --- | --- | --- |
| Play from start | None | Confirm both settlement and road pairs, then roll and tap End Turn. |
| Timed game | `#timed` | Standard clocks and timeout moves. Reviewing restarts the current stage clock on return. |
| Full hand | `#hand` | Try a card before rolling, or roll and buy a road, settlement or city. Trade resources with the bank. |
| Roll a seven | `#seven` | Roll, discard five resources and move the robber. |
| Opponent trade | `#trade` | Watch Ash roll, trade wood for brick and build a road. Check the status against the log. |

The shortcuts play the opening with the reducer and transfer the extra cards from the existing supply. Their first roll is seeded. The replay starts at the position dealt to the player. Only the local seat's masked view is recorded for each move. Playback is a sequence of positions, without a published archive. Reloading clears the game and local chat.

| State | Expected command and board | Drawer |
| --- | --- | --- |
| Opening | Reserve the build row from the start. No camera change on the last road. Tap a legal circle to preview, X to clear, tick to commit. Drag, double tap and long press never spend a piece or select HUD text. | Log or chat preserves the selection. Chat text stays editable. |
| Waiting | Show the opponent's latest visible move in the status box until the next action. Preserve the clock, give local decisions priority and clear on handover. | Log and chat remain available. |
| Both players' rolls | After both dice stop, let them sit still for 250 ms before the small pulse. Hold the centre for another half second through the pulse, then glide to the chosen corner and dim to the desktop tone, or fade in place. With Reduce Motion show the result directly. Keep the result in the log. | Dice never intercept a tap or obscure the drawer. |
| Cards display | Keep the five resource faces at hand size with counts overlapping their lower edges. A payout or trade lands at the size and centre of a single face or public back. | Check an empty hand, a crowded hand and both sides of the same roll. |
| Pre-roll | Roll or play an eligible card. No paid builds. | Close to return to the command. |
| Post-roll | One tap ends the turn. A repeated tap on Roll or a placement must never hit the new End Turn button. With hold enabled, an early release cancels and a full hold commits once. | Close to return to the turn. |
| Dev card purchase | Only an affordable purchase with a card in stock is enabled. Tap to buy once, or confirm or cancel when purchase confirmation is enabled. An active reveal blocks repeat purchases. | Playing a card from the tray still requires confirmation. |
| Road, settlement, city | Choose a legal target, confirm once or cancel. An unconfirmed piece spends nothing. | Do not commit from a drawer. |
| Discard, robber, free roads | Resolve the required count or legal target before ending the turn. | Keep the forced action on dismissal. |
| Empty, newly bought or full hand | No false play action. Preserve counts, payment and card tray. | Do not obscure the active choice on dismissal. |
| Game over and replay | No moves. Inspect recorded positions and return or restart. | Only show the log up to that point. |
| Spectator, disconnect, reconnect | The study is entirely local with one human player. Live transport and spectator flows remain owned by the match room. | No simulated connection states. |
