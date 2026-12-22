import React, { memo } from "react";
import { CheckIcon } from "@heroicons/react/24/solid";
import { Presence } from "../../../ui/Presence";
import { HeavyButton } from "../../../ui/HeavyButton";
import { BoardPortChannels } from "../../game/board/BoardPortChannels";
import { BoardUnderlay } from "../../game/board/BoardUnderlay";
import { Tile } from "../../game/board/Tile";
import { Port } from "../../game/board/Port";
import { Node } from "../../game/board/Node";
import { Edge } from "../../game/board/Edge";
import { DEFAULT_THEME_ID as theme } from "../../theme/themes";
import { TileTypes } from "../../theme/gameAssets";
import { SEAT_FALLBACK_COLOR_IDS } from "../../theme/playerColors";
import { dealt, robberTileId, tiles } from "./opening";
import { center, checkPosition, edgeRenderById, H, nodeRenderById, radius, roadTargets, spotAt, spots, turnRoads, W } from "./map";
import { useMapInput } from "./useMapInput";
import "../../game/board/Board.css";

const boardProps = { boardCenter: center, size: radius, themeId: theme };
const pieceProps = { center, size: radius, themeId: theme };

const Island = memo(function Island({ node, claimed, inPlay }) {
  const land = spotAt(node)?.land;
  return (
    <div aria-hidden="true" className="pointer-events-none">
      <BoardUnderlay center={center} size={radius} themeId={theme} />
      <BoardPortChannels tiles={tiles} center={center} size={radius} width={W} height={H} />
      {tiles.map(({ coordinate, type, tile }) => {
        if (type === TileTypes.PORT) {
          const ids = Object.values(tile.nodes);
          const owner = inPlay && ids.map(id => dealt.buildingsByNodeId[id]).find(Boolean);
          return <Port key={tile.id} {...boardProps} coordinate={coordinate} tile={tile}
            ownerColor={owner ? SEAT_FALLBACK_COLOR_IDS[owner.ownerId] : claimed && ids.includes(node) ? "red" : null} />;
        }
        if (type !== TileTypes.LAND) return null;
        return <Tile key={tile.id} {...boardProps} absolute id={tile.id} coordinate={coordinate}
          resource={tile.resource} number={tile.number} hasRobber={tile.id === robberTileId}
          hasNodeHover={Boolean(land && !claimed)} isNodeHovered={land?.includes(tile)} />;
      })}
      {inPlay && Object.entries(dealt.roadsByEdgeId).map(([id, player]) => {
        const road = edgeRenderById[id];
        return <Edge key={id} {...pieceProps} color={SEAT_FALLBACK_COLOR_IDS[player]}
          coordinate={road.tile_coordinate} direction={road.direction} />;
      })}
      {inPlay && Object.entries(dealt.buildingsByNodeId).map(([id, building]) => {
        const site = nodeRenderById[id];
        return <Node key={"house-" + id} {...pieceProps} nodeId={Number(id)} coordinate={site.tile_coordinate}
          direction={site.direction} buildingType={building.type} buildingColor={SEAT_FALLBACK_COLOR_IDS[building.ownerId]} />;
      })}
    </div>
  );
});

function Targets({ spots: active, road, value, pressed, choose }) {
  return active.map((t, i) => {
    const description = road ? "Road " + (i + 1) : "Corner " + (i + 1) + ", " +
      t.land.map(l => [l.resource, l.number].join(" ").trim()).join(", ");
    return (
      <button key={(road ? "road" : "node") + t.id} type="button" aria-label={description} aria-pressed={t.id === value}
        className="opening-target settlehex-ui-focus" data-kind={road ? "edge" : "node"} data-id={t.id}
        data-muted={value != null && value !== t.id} data-contact={t.id === pressed}
        style={{ left: t.x, top: t.y }}
        onClick={event => {
          // Pointer gestures are resolved on the board after distinguishing a pan.
          if (event.detail === 0) choose(t.id);
        }}>
        <span className={value == null ? "animation-pulse" : undefined} aria-hidden="true" />
      </button>
    );
  });
}

function RoadOptions({ targets, selected }) {
  return targets.map(({ id }) => {
    if (id === selected) return null;
    const road = edgeRenderById[id];
    return (
      <div key={id} className="opening-road-option" data-muted={selected != null} aria-hidden="true">
        <Edge {...pieceProps} color="red" coordinate={road.tile_coordinate} direction={road.direction} />
      </div>
    );
  });
}

function Pieces({ node, edge, committed, done }) {
  const site = nodeRenderById[node], road = edgeRenderById[edge];
  return (
    <div className="opening-pieces" aria-hidden="true">
      {road && <div key={edge + String(done)} className="opening-drop" data-set={done}>
        <Edge {...pieceProps} color="red" coordinate={road.tile_coordinate} direction={road.direction} />
      </div>}
      {site && <div key={node + String(committed)} className="opening-drop" data-set={committed}>
        <Node {...pieceProps} nodeId={node} coordinate={site.tile_coordinate} direction={site.direction}
          buildingType="settlement" buildingColor="red" />
      </div>}
    </div>
  );
}

export function PlacementMap({ mapRef, state, view, setView, send, expired, inert }) {
  const { stage, method, node, edge } = state;
  const done = stage === "complete", road = stage === "road";
  const current = road ? edge : node;
  const targets = expired || done ? [] : state.hand ? turnRoads : road ? roadTargets(node) : spots;
  const select = value => send(road ? "edge" : "node", value);
  const origin = road && spotAt(node);
  const frame = useMapInput({ view, setView, targets, origin, onChoose: select, state, inert });
  const { left, top, scale, handlers } = frame;
  const check = method === "nearby" && checkPosition(targets.find(t => t.id === current), targets, origin, frame);
  const committed = done || (road && method !== "pair");
  return (
    <div className="opening-map" inert={inert} ref={mapRef} data-glide={frame.glide}>
      <div {...handlers} className="opening-touch"
        role="group" aria-label="Placement board">
        <div className="opening-world" style={{ width: W, height: H,
          transform: "translate(" + left + "px, " + top + "px) scale(" + scale + ")" }}>
          <Island node={node} claimed={committed} inPlay={Boolean(state.hand)} />
          {road && <RoadOptions targets={targets} selected={edge} />}
          <Targets spots={targets} road={road} value={current} pressed={frame.pressed} choose={select} />
          <Pieces node={node} edge={edge} committed={committed} done={done} />
        </div>
      </div>
      <Presence show={Boolean(check)} className="opening-near-layer">
        <div className="opening-near" style={check || undefined}>
          <HeavyButton aria-label={road ? "Place road" : "Place settlement"}
            className="opening-tick rounded-pill" faceClassName="mobile-primary-turn-button--end-turn"
            onClick={() => send("confirm")}>
            <CheckIcon className="size-7" aria-hidden="true" />
          </HeavyButton>
        </div>
      </Presence>
    </div>
  );
}
