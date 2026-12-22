"use client";

import React, { useEffect } from "react";
import { CheckIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { DEV_CARD_SVGS, DEV_CARD_TEXT } from "../cards/devCardDisplayUtils";
import { HeavyButton } from "../../../ui/HeavyButton";
import { useLiveTurnTimer } from "../hud/LiveTurnTimer";
import { SQRT3, getNodeDelta, tilePixelVector } from "../board/coordinates";
import { Node } from "../board/Node";
import { Edge } from "../board/Edge";
import { getPieceSvgFile } from "../../theme/pieceAssets";
import { DEFAULT_THEME_ID, getThemedSvgPath } from "../../theme/themes";
import { getDuelBuild } from "./mobileDuel";

export function commandFor(duel, pickup, trade, resource) {
  if (trade) return TradeCommand;
  if (resource?.kind === "dev-yop" || resource?.kind === "dev-monopoly") return CardStatus;
  if (duel.card) return CardCommand;
  return getDuelBuild(duel.input, pickup) ? BuildCommand : null;
}

function CardStatus({ resource }) {
  return (
    <div className="mobile-command-row__status settlehex-ui-motion-arrive flex min-h-[2.75rem] items-center justify-center border type-hud-status">
      {resource.kind === "dev-yop" ? "Year of Plenty" : "Monopoly"}
    </div>
  );
}

function CardCommand({ duel, setPlayerAction, setBuildPickup, buyCard, playCard }) {
  const { card, selectCard } = duel;
  const buy = card === "buy";
  const label = buy ? "Buy dev card" : "Play " + DEV_CARD_TEXT[card].name;
  return (
    <div className="duel-build settlehex-ui-motion-arrive" data-card-choice="" data-back="true">
      <HeavyButton
        className="duel-back mobile-primary-turn-button"
        faceClassName="border"
        aria-label="Cancel card"
        onClick={() => selectCard(null)}
      >
        <XMarkIcon aria-hidden="true" />
      </HeavyButton>
      <HeavyButton
        className="duel-primary mobile-primary-turn-button type-hud-status"
        faceClassName="mobile-primary-turn-button--end-turn border"
        aria-label={label}
        onClick={(event) => {
          setPlayerAction(null);
          setBuildPickup(null);
          selectCard(null);
          if (buy) buyCard({ triggerRect: event.currentTarget.getBoundingClientRect() });
          else playCard(card, event.currentTarget);
        }}
      >
        <span className="duel-command">
          <span className="duel-action">
            <span className="duel-label">
              {buy ? (
                <CheckIcon />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- Same artwork as the tray.
                <img alt="" src={DEV_CARD_SVGS[card]} data-devcard-front="true" />
              )}
              <span>{label}</span>
            </span>
          </span>
        </span>
      </HeavyButton>
    </div>
  );
}

function TradeCommand({ trade }) {
  return (
    <HeavyButton
      className="duel-back duel-close-trade mobile-primary-turn-button"
      faceClassName="border"
      aria-label="Close trade"
      onClick={trade.close}
    >
      <span className="duel-label type-hud-status">
        <XMarkIcon aria-hidden="true" />
        Close trade
      </span>
    </HeavyButton>
  );
}

function BuildCommand({ duel, buildPickup, timerSnapshot, setPlayerAction, setBuildPickup, color, themeId }) {
  const { draft, setDraft, input: frame, begin, pending } = duel;
  const { piece, move, paid } = getDuelBuild(frame, buildPickup);
  const ready = draft?.move === move;
  const back = ready || !!paid;
  const label = piece === "robber" ? "Move robber" : (ready || piece !== "road" ? "Place " : "Choose ") + piece;
  const { timerText, isLowTimerAlertActive } = useLiveTurnTimer({ timerSnapshot, enabled: true });
  function clear() {
    setDraft(null);
    if (paid) {
      setPlayerAction(null);
      setBuildPickup(null);
    }
  }
  return (
    <div className="duel-build" data-back={back} data-action-circle="true">
      <HeavyButton
        className="duel-back mobile-primary-turn-button"
        faceClassName="border"
        aria-label={paid ? "Cancel build" : "Clear selection"}
        disabled={!back || pending}
        aria-hidden={!back}
        onClick={clear}
      >
        <XMarkIcon aria-hidden="true" />
      </HeavyButton>
      <HeavyButton
        className="duel-primary mobile-primary-turn-button type-hud-status"
        faceClassName="mobile-primary-turn-button--end-turn border"
        aria-label={label}
        aria-busy={pending || undefined}
        disabled={!ready || pending}
        onClick={() => {
          if (!ready || !begin()) return;
          if (piece === "robber") draft.onPlaceRobber(draft.id);
          else frame.moves[move](draft.id);
        }}
      >
        <span className="duel-command">
          <span className="duel-action" aria-live="polite">
            <span key={label + ready} className="duel-label settlehex-ui-motion-arrive">
              {pending ? (
                <span className="settlehex-ui-spinner" aria-hidden="true" />
              ) : ready ? (
                <CheckIcon />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- Same local game piece as the map.
                <img
                  alt=""
                  draggable={false}
                  src={getThemedSvgPath(
                    themeId ?? DEFAULT_THEME_ID,
                    piece === "robber" ? "icon_robber.svg" : getPieceSvgFile(piece, color),
                  )}
                />
              )}
              <span>{label}</span>
            </span>
          </span>
          {timerText && (
            <span className="duel-clock type-caption tabular-nums" data-urgent={isLowTimerAlertActive}>
              {timerText}
            </span>
          )}
        </span>
      </HeavyButton>
    </div>
  );
}

export function Targets({ duel, playerID, buildPickup, ...rest }) {
  const frame = duel.input;
  const build = getDuelBuild(frame, buildPickup);
  if (!build) return null;
  return <Sites duel={duel} key={frame._stateID + build.move} {...rest} {...build} frame={frame} playerID={playerID} />;
}

function Sites({
  duel,
  frame,
  playerID,
  piece,
  move,
  nodes,
  edges,
  robberTiles,
  onPlaceRobber,
  nodeRenderById,
  edgeRenderById,
  center,
  size,
  color,
  themeId,
}) {
  const { draft, setDraft, taps } = duel;
  const { G } = frame;
  const selected = draft?.move === move ? draft.id : null;
  const road = piece === "road";
  const robber = piece === "robber";
  useEffect(() => taps.cancel, [taps]);
  function point(id) {
    const { tile_coordinate, direction } = nodeRenderById[id];
    const [x, y] = tilePixelVector(tile_coordinate, size, ...center);
    const [dx, dy] = getNodeDelta(direction, SQRT3 * size, 2 * size);
    return { x: x + dx, y: y + dy };
  }
  function position(id) {
    if (robber) {
      const { coordinate, tile } = G.tiles.find((entry) => entry.tile.id === id);
      const [x, y] = tilePixelVector(coordinate, size, ...center);
      return { x, y: y - size * 0.23, label: "Move robber to " + tile.resource + " " + (tile.number || "") };
    }
    if (!road) return point(id);
    const [a, b] = G.coreTopology.edgeNodes[id];
    const start = G.core.pendingRoadFromNodeIdByPlayer?.[playerID];
    const ratio = a === start ? 0.76 : b === start ? 0.24 : 0.5;
    const from = point(a),
      to = point(b);
    return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
  }
  function choose(id) {
    setDraft({ id, move, onPlaceRobber: robber ? onPlaceRobber : undefined });
  }
  function up(event) {
    const { clientX: x, clientY: y } = event;
    // On a small island several 44px tap areas overlap. Use the nearest legal
    // centre in screen pixels, including after pan/zoom or a change of orientation.
    let best = robber ? Math.max(23, size * 0.8) : 23,
      id = null;
    for (const button of event.currentTarget.querySelectorAll("[data-id]")) {
      const box = button.getBoundingClientRect();
      const distance = Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y);
      if (distance < best) {
        id = road ? button.dataset.id : Number(button.dataset.id);
        best = distance;
      }
    }
    taps.up(event, id == null ? undefined : () => choose(id));
  }
  const pieceProps = { center, size, themeId };
  const diameter = robber ? size * 0.83 : Math.max(14, size * 0.44);
  return (
    <div className="duel-sites" data-piece={piece} data-action-circle="true" inert={duel.pending} onPointerUp={up}>
      {(duel.pending && selected != null ? [selected] : robber ? robberTiles : road ? edges : nodes).map((id) => {
        const { x, y, label } = position(id);
        const active = id === selected;
        const site = (road ? edgeRenderById : nodeRenderById)[id];
        const props = !robber && { ...pieceProps, coordinate: site.tile_coordinate, direction: site.direction };
        return (
          <React.Fragment key={id}>
            {road && (
              <div
                aria-hidden="true"
                className="duel-ghost"
                data-picked={active}
                data-muted={selected != null && !active}
              >
                <Edge {...props} id={id} color={color} />
              </div>
            )}
            {!robber && !road && active && (
              <div aria-hidden="true" className="duel-ghost settlehex-ui-motion-arrive" data-picked="true">
                <Node {...props} nodeId={id} buildingType={piece} buildingColor={color} />
              </div>
            )}
            <button
              type="button"
              aria-label={label || (road ? "Road " : piece === "city" ? "City " : "Corner ") + id}
              aria-pressed={active}
              data-id={id}
              data-kind={robber ? "tile" : road ? "edge" : "node"}
              className="duel-target settlehex-ui-focus"
              data-muted={selected != null && !active}
              style={{ left: x, top: y }}
              onClick={(event) => {
                if (event.detail === 0) choose(id);
              }}
            >
              <span
                aria-hidden="true"
                className={selected == null ? "animation-pulse" : undefined}
                style={{ width: diameter, height: diameter }}
              />
              {robber && active && (
                // eslint-disable-next-line @next/next/no-img-element -- Same robber as the board.
                <img
                  className="absolute settlehex-ui-motion-arrive"
                  width={size}
                  src={getThemedSvgPath(themeId, "icon_robber.svg")}
                  alt=""
                />
              )}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
