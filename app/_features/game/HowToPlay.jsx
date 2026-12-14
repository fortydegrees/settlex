import React from "react";
import Image from "next/image";
import { getResourceIconPath } from "../theme/themes";

const builds = [
  ["road", "Road"],
  ["settlement", "Settlement"],
  ["city", "City"],
  ["devCard", "Development card"],
];

// The public guide describes a duel. In a match the same guide reflects the
// host's settings, including the victory target, discard limit and card rules.
export function HowToPlay({ ruleset, themeId }) {
  const { tradeRates, friendlyRobber, devCardsEnabled } = ruleset;
  return (
    <div className="space-y-ui-4 type-body-small text-ink-primary">
      <p>
        <strong>First to {ruleset.victoryPointsToWin} victory points wins.</strong>{" "}
        Each settlement is worth 1 point, each city 2.
      </p>
      <ol className="list-decimal space-y-ui-2 pl-ui-5">
        <li>
          <strong>Pick two starting spots.</strong> Take turns placing a settlement and a road,
          then go again in reverse order. More dots mean more likely rolls. Your second
          settlement gives you your starting resources.
        </li>
        <li>
          <strong>Roll and collect.</strong> On anyone’s roll, each matching tile pays
          one resource per settlement touching it, or two per city. The robber blocks its tile.
        </li>
        <li>
          <strong>Trade and build.</strong> Swap {tradeRates.bank} of one resource for 1
          at the bank, or use a port for a better rate. Build along your roads and leave
          at least one empty corner between buildings. Then end your turn.
        </li>
      </ol>
      <div className="settlehex-ui-inset px-ui-3 py-ui-2">
        <h3 className="type-action-small">Building costs</h3>
        <dl className="mt-ui-1 divide-y divide-edge-subtle">
          {builds.map(([key, label]) => {
            if (key === "devCard" && !devCardsEnabled) return null;
            return (
              <div key={key} className="flex flex-col gap-x-ui-2 gap-y-ui-1 py-ui-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <dt className="type-label">{label}</dt>
                <dd className="flex flex-wrap gap-x-ui-3 gap-y-ui-1">
                  {Object.entries(ruleset.buildCosts[key]).map(([resource, count]) => (
                    <span key={resource} className="inline-flex items-center gap-ui-1 type-caption">
                      <Image src={getResourceIconPath(themeId, resource)} width={20} height={20} alt="" draggable={false} />
                      {count > 1 ? `${count} ` : ""}{resource}
                    </span>
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      <p>
        <strong>Rolled a 7?</strong> Anyone holding more than {ruleset.discardLimit} resource
        cards discards half, rounded down. Move the robber and steal a random resource
        from a player on that tile if you can.
        {friendlyRobber.enabled && ` You can’t block players with ${friendlyRobber.vpThreshold} visible points or fewer.`}
      </p>
      <p>
        <strong>Bonus points.</strong> Connect {ruleset.longestRoadMinLength} roads in a
        continuous path for Longest Road (2 points).
        {devCardsEnabled && ` Play ${ruleset.largestArmyMinKnights} knight cards for Largest Army (2 points). Some development cards are worth 1 point.`}
        {" "}Beat the current holder’s total to take an award.
      </p>
    </div>
  );
}
