/* eslint-disable @next/next/no-img-element -- shipped game-piece and tile SVGs are already sized. */
import { MiniDiceFace } from "../../game/hud/MiniDiceFace";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { DEFAULT_THEME_ID, getThemedSvgPath, getTileFile } from "../../theme/themes";
import styles from "./LobbyRoom.module.css";

// Game art for each lobby rule, so the rules read as pieces of the game
// rather than form fields. Every picture is decoration: the value and label
// beside it carry the meaning.

const tile = (resource) => getThemedSvgPath(DEFAULT_THEME_ID, getTileFile(resource));

// Pointy-top hexes in hex units: x across, y in rows (each 3/4 of a hex tall).
const FLOWER = [[0.5, 0], [1.5, 0], [0, 1], [1, 1], [2, 1], [0.5, 2], [1.5, 2]];
const BOARD_LAYOUTS = {
  "duel-fair-official-v1": { cells: FLOWER, tiles: ["Wood", "Sheep", "Wheat", "Desert", "Brick", "Ore", "Sheep"] },
  "duel-fair-freeform-v1": {
    cells: [[0, 0], [1, 0], [1.5, 1], [0.5, 1], [2.5, 1], [1, 2], [2, 2]],
    tiles: ["Sheep", "Wood", "Wheat", "Ore", "Brick", "Wood", "Wheat"],
  },
  "generated-official-spiral-v1": { cells: FLOWER, tiles: ["Ore", "Wheat", "Brick", "Wood", "Sheep", "Wheat", "Desert"] },
  "generated-random-v1": {
    cells: [[0.5, 0], [2.5, 0], [0, 1], [1, 1], [2, 1], [1.5, 2], [0.5, 2]],
    tiles: ["Brick", "Brick", "Wheat", "Ore", "Desert", "Wood", "Ore"],
  },
};

export function BoardArt({ board, small = false }) {
  const layout = BOARD_LAYOUTS[board] ?? BOARD_LAYOUTS["duel-fair-official-v1"];
  return (
    <span aria-hidden="true" className={`${styles.board} ${small ? styles.boardSmall : ""}`}>
      {layout.cells.map(([x, y], index) => (
        <img key={`${x}-${y}`} src={tile(layout.tiles[index])} alt="" style={{ "--hx": x, "--hy": y }} />
      ))}
    </span>
  );
}

// Balanced dice share out sevens, so they show one; random dice anything.
const DICE_FACES = { balanced: [3, 4], random: [6, 2] };

export function DiceArt({ dice, small = false }) {
  const [left, right] = DICE_FACES[dice] ?? DICE_FACES.balanced;
  return (
    <span aria-hidden="true" className={`${styles.dice} ${small ? styles.diceSmall : ""}`}>
      <span className={styles.die}><MiniDiceFace value={left} aria-hidden="true" /></span>
      <span className={styles.die}><MiniDiceFace value={right} aria-hidden="true" /></span>
    </span>
  );
}

export function TimerArt({ timer, small = false }) {
  return (
    <span aria-hidden="true" className={`${styles.clock} ${small ? styles.clockSmall : ""}`} data-off={timer === "off" ? "" : undefined}>
      <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {timer === "off"
          ? <path d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM4 4l16 16" />
          : <path d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />}
      </svg>
    </span>
  );
}

export function PointsArt() {
  return <img aria-hidden="true" className={styles.card} src="/svgs/cards/development/victory_point.svg" alt="" />;
}

export function DiscardArt() {
  return (
    <span aria-hidden="true" className={styles.fan}>
      {[0, 1, 2].map((index) => <img key={index} src="/svgs/cards/resource/card_rescardback.svg" alt="" />)}
    </span>
  );
}

// Who places first, in the players' own colours. A seat nobody has taken yet
// shows faded.
export function FirstPlayerArt({ firstPlayer, hostColor, guestColor, small = false }) {
  const host = <img src={getPieceSvgPath("settlement", hostColor)} alt="" />;
  const guest = <img src={getPieceSvgPath("settlement", guestColor ?? "white")} alt="" data-waiting={guestColor ? undefined : ""} />;
  return (
    <span aria-hidden="true" className={`${styles.first} ${small ? styles.firstSmall : ""}`}>
      {firstPlayer === "guest" ? guest : host}
      {firstPlayer === "random" ? (
        <>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-muted">
          <path d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
        </svg>
        {guest}
        </>
      ) : null}
    </span>
  );
}
