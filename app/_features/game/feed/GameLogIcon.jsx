import React from "react";
import { ChatBubbleLeftIcon, SignalIcon } from "@heroicons/react/24/outline";
import { getClassicSvgPath, getThemedSvgPath, handleThemeImageError } from "../../theme/themes";
import { getPlayerColorOption } from "../../theme/playerColors";
import { DEV_CARD_SVGS } from "../cards/devCardDisplayUtils";
import { MiniDiceFace } from "../hud/MiniDiceFace";

const DEV_CARD_BACK = "/svgs/cards/development/card_devcardback.svg";
const RESOURCE_CARD_BACK = "/svgs/cards/resource/card_rescardback.svg";
const AWARD_ICONS = {
  longestRoad: "/svgs/icon_longest_road.svg",
  largestArmy: "/svgs/icon_largest_army.svg",
};

const Art = ({ src, fallback, shape = "square", rotation }) => (
  <img
    src={src}
    alt=""
    draggable={false}
    className="settlehex-ui-log-icon-art"
    data-shape={shape}
    style={rotation == null ? undefined : { rotate: `${rotation}deg` }}
    onError={fallback ? (event) => handleThemeImageError(event, fallback) : undefined}
  />
);

// The leading slot of a log line: the event's own art, never the player's
// avatar. The player is already named, in their colour, on the line.
export const GameLogIcon = ({ icon, playerMap = {}, themeId }) => {
  if (!icon) return <span className="settlehex-ui-log-icon" aria-hidden="true" />;
  let art = null;
  switch (icon.kind) {
    case "dice":
      art = icon.dice.length === 2 ? (
        <span className="settlehex-ui-log-dice">
          {icon.dice.map((value, index) => (
            <MiniDiceFace key={index} value={value} className="settlehex-ui-log-dice-face" withShadow={false} aria-hidden="true" />
          ))}
        </span>
      ) : <Art src={RESOURCE_CARD_BACK} shape="card" />;
      break;
    case "piece": {
      // Unknown colours fall back to a seat colour that has piece art.
      const color = getPlayerColorOption(playerMap?.[icon.playerId]?.color).id;
      art = <Art src={`/svgs/pieces/${icon.piece}_${color}.svg`}
        shape={icon.piece === "road" ? "road" : "square"} rotation={icon.rotation} />;
      break;
    }
    case "robber":
      art = <Art src={getThemedSvgPath(themeId, "icon_robber.svg")} fallback={getClassicSvgPath("icon_robber.svg")} />;
      break;
    case "trade":
      art = <Art src="/svgs/icon_trade.svg" />;
      break;
    case "devCard":
      art = <Art src={DEV_CARD_SVGS[icon.cardType] ?? DEV_CARD_BACK} shape="card" />;
      break;
    case "award":
      art = <Art src={AWARD_ICONS[icon.award]} />;
      break;
    case "speech":
      art = <ChatBubbleLeftIcon className="settlehex-ui-log-icon-glyph" />;
      break;
    case "server":
      art = <SignalIcon className="settlehex-ui-log-icon-glyph" />;
      break;
    default:
      art = <Art src={RESOURCE_CARD_BACK} shape="card" />;
  }
  return <span className="settlehex-ui-log-icon" aria-hidden="true">{art}</span>;
};
