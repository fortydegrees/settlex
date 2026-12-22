import React from "react";
import { formatLogEntryText } from "../../../../lib/shared/gameText";
import { ResourceFace } from "../cards/ResourceFace";
import { latestOpponentMove } from "./latestOpponentMove";

function Resources({ cards, themeId }) {
  return Object.entries(cards).map(([resource, count]) => (
    <span key={resource} className="inline-flex items-center gap-ui-1">
      {count}
      <ResourceFace themeId={themeId} resource={resource} alt={resource} className="h-5 w-5 object-contain" />
    </span>
  ));
}

function describe(entry, name, themeId) {
  const { type, data, actorId } = entry;
  switch (type) {
    case "trade:maritime":
      return (
        <>
          {name} traded <Resources cards={data.give} themeId={themeId} /> for{" "}
          <Resources cards={data.receive} themeId={themeId} />
        </>
      );
    case "dev:buy":
      return name + " bought a dev card";
    case "discard": {
      const count = Object.values(data.resources).reduce((n, value) => n + value, 0);
      return name + " discarded " + count + (count === 1 ? " card" : " cards");
    }
    case "dev:monopolyResult":
      return data.amountStolen
        ? <>{name} took <Resources cards={{ [data.resource]: data.amountStolen }} themeId={themeId} /></>
        : name + " took no cards";
    case "robber:steal":
      return data.resource
        ? <>{name} stole <Resources cards={{ [data.resource]: 1 }} themeId={themeId} /> from you</>
        : name + " stole a card";
    case "robber:move":
      return name + " moved the robber";
    default:
      return formatLogEntryText(entry, { [actorId]: name });
  }
}

export function opponentMoveStatus({ entries, ctx, playerID, name, themeId }) {
  const entry = latestOpponentMove(entries, ctx, playerID);
  if (!entry || !name) return null;
  return (
    <span key={entry.id} role="status" className="settlehex-ui-motion-arrive" data-duel-move={entry.type}>
      {describe(entry, name, themeId)}
    </span>
  );
}
