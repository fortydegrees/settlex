import React from "react";
import { ClarityLibrary } from "./ClarityLibrary";

const meta = { title: "Foundations/Clarity guide", parameters: { layout: "fullscreen" } };
export default meta;

// Link to the owning stories so the guide doesn't need a second set of fixtures.
const references = [
  ["Foundations", [
    ["Materials", "foundations-visual-language--production-visual-language"],
    ["Type roles", "foundations-visual-language--typography-roles"],
    ["Buttons", "components-actions-button--button-family"],
    ["Keyboard focus", "foundations-keyboard-focus--pointer-and-keyboard"],
    ["Motion", "components-motion-shared-owners--interaction-contract"],
    ["Reversing a dialog", "components-overlays--repeated-dialog-reversal"],
  ]],
  ["Home and identity", [
    ["Play dock", "composed-surfaces-lobby-matchmaking-homepage-title-chrome--clarity-three-modes-idle"],
    ["Ranked login", "product-patterns-account-identity-account-entry--ranked-login"],
    ["Email code", "product-patterns-account-identity-account-entry--passwordless"],
    ["Validation", "product-patterns-account-identity-account-entry--passwordless-feedback"],
    ["Emoji search", "product-patterns-account-identity-edit-profile--browse-emoji"],
    ["Guest menu", "product-patterns-account-identity-account-menu--guest-profile-hint"],
    ["Game history", "composed-surfaces-account-identity-game-history--first-page"],
  ]],
  ["Finding a game", [
    ["Directory", "composed-surfaces-lobby-matchmaking-lobby-room--browser"],
    ["Room rules", "composed-surfaces-lobby-matchmaking-lobby-room--host-changing-dice"],
    ["Seat colours", "composed-surfaces-lobby-matchmaking-lobby-room--guest-inspecting-unavailable-colour"],
    ["Delayed chat", "composed-surfaces-lobby-matchmaking-lobby-room--chat-retry"],
    ["Search", "composed-surfaces-lobby-matchmaking-search-rescue--alert-rescue-available"],
    ["Start while waiting", "composed-surfaces-lobby-matchmaking-lobby-room--host-waiting-for-ready"],
    ["Start while offline", "composed-surfaces-lobby-matchmaking-lobby-room--start-failed"],
    ["Duel invitation", "composed-surfaces-alerts-recovery-match-alert-dialog--leave-bot-and-join"],
    ["Idle warning", "composed-surfaces-alerts-recovery-recovery-surfaces--idle-error"],
    ["Rejoin", "composed-surfaces-alerts-recovery-recovery-surfaces--reconnect-status-recipe"],
  ]],
  ["At the table", [
    ["Hand", "composed-surfaces-gameplay-compact-hud--dense-resource-cards"],
    ["Trade", "composed-surfaces-gameplay-resource-action-strip--trade-ready"],
    ["Discard", "composed-surfaces-gameplay-resource-action-strip--ready"],
    ["Log and chat", "composed-surfaces-gameplay-feed-availability--desktop-match-feed"],
    ["Live arrivals", "composed-surfaces-gameplay-game-feeds--shared-motion-updates"],
    ["Phone drawer", "composed-surfaces-gameplay-game-chrome--mobile-feed-drawer"],
  ]],
  ["Finish and review", [
    ["Winning move", "composed-surfaces-postgame-replay-live-finish--winning-move"],
    ["Ranked result", "composed-surfaces-postgame-replay-result-card--rated-win"],
    ["Match stats", "composed-surfaces-postgame-replay-match-stats--first-screen"],
    ["Replay panel", "composed-surfaces-postgame-replay-replay-panel--desktop-panel-open"],
    ["Replay log", "composed-surfaces-gameplay-game-feeds--beats-replay"],
    ["Phone tray", "composed-surfaces-postgame-replay-replay-panel--mobile-drawer-open"],
  ]],
];


export const StartHere = {
  render: () => (
    <ClarityLibrary>
      <details className="settlehex-ui-pane p-ui-4">
        <summary className="settlehex-ui-focus cursor-pointer type-action">Open individual stories</summary>
        <div className="mt-ui-4 grid gap-ui-5 sm:grid-cols-2 lg:grid-cols-5">
          {references.map(([title, links]) => (
            <section key={title}>
              <h2 className="mb-ui-2 type-action">{title}</h2>
              <ul>{links.map(([label, id]) => (
                <li key={id}>
                  <a className="settlehex-ui-link settlehex-ui-focus inline-flex min-h-11 items-center type-body-small text-ink-link"
                    href={`./?path=/story/${id}`} target="_top">{label}</a>
                </li>
              ))}</ul>
            </section>
          ))}
        </div>
      </details>
    </ClarityLibrary>
  ),
};
