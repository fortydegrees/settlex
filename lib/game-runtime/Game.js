// https://boardgame.io/documentation/#/phases

import { TurnOrder } from "boardgame.io/dist/cjs/core.js";
import { checkAndApplyWin } from "@settlehex/game-core";
import { getRuntimeVersion } from "./runtimeVersion.js";
import {
  placeCity,
  placeRoad,
  placeSettlement,
  updateValids
} from "./moves/buildMoves.js";
import {
  autoPlaceRoad,
  autoPlaceSettlement
} from "./moves/forcedPlacementMoves.js";
import { autoStartGame, readyUp } from "./moves/preGameMoves.js";
import { autoMoveRobber, moveRobber } from "./moves/robberMoves.js";
import {
  autoDiscard,
  autoEndTurn,
  autoRoll,
  discardResources,
  endTurn,
  rollDice
} from "./moves/turnMoves.js";
import {
  autoResolveDevCard,
  autoPlaceRoadFromDevCard,
  buyDevCard,
  cancelDevCardPlay,
  confirmDevCardPlay,
  confirmDevCardSelection,
  placeRoadFromDevCard,
  playDevCardStart,
  setDevCardSelection
} from "./moves/devCardMoves.js";
import { maritimeTrade } from "./moves/tradeMoves.js";
import { maybeLogGameOver } from "./moves/gameOver.js";
import {
  resign,
  resolveDisconnectForfeit,
  resolveIdleForfeit
} from "./moves/terminalMoves.js";
import { DEBUG_MOVES } from "./moves/debugMoves.js";
import { withTableTalk } from "./moves/tableTalk.js";
import { appendGameLog } from "./log/gameLog.js";
import { EffectsPlugin } from "bgio-effects/dist/plugin.js";
import { getPlacementEffectDuration } from "../shared/placementEffectTiming.js";
import {
  applyDevScenarioSetup,
  isDebugEnvironment,
  validateScenarioSetupData
} from "./setup/devScenarios.js";
import { createInitialGameState } from "./setup/initialState.js";
import { maskPlayerView } from "./setup/playerView.js";
import { maskEffectsPlayerView } from "./setup/effectsPlayerView.js";
export { getPlacementOrder } from "./setup/initialState.js";

const configuredEffectsPlugin = {
  ...EffectsPlugin({
    effects: {
      distributeCardsFromTile: {
        create: (value) => value,
        duration: 2
      },
      roll: {
        create: (value) => value,
        duration: 1.5
      },
      robberBlocked: {
        create: (value) => value,
        duration: 1.5
      },
      placePiece: {
        create: (value) => value,
        duration: getPlacementEffectDuration()
      },
      buyDevCardReveal: {
        create: (value) => value,
        duration: 0
      },
      robberSteal: {
        create: (value) => value,
        duration: 0
      },
      robberMove: {
        create: (value) => value,
        duration: 0
      },
      awardClaimed: {
        create: (value) => value,
        duration: 0
      },
      awardLost: {
        create: (value) => value,
        duration: 0
      },
      maritimeTrade: {
        create: (value) => value,
        duration: 0
      },
      discardResources: {
        create: (value) => value,
        duration: 0
      },
      devCardPlayStarted: {
        create: (value) => value,
        duration: 0
      },
      devCardPlayResolved: {
        create: (value) => value,
        duration: 0
      }
    }
  }),
  playerView: maskEffectsPlayerView
};

export const createCatanGame = ({
  includeDebugMoves = isDebugEnvironment(),
  includeEffects = true,
  includeServerMoves = false,
  replayLegacyMoves = false
} = {}) => {
  const archivedMove = (move, ignoredResult = false) => {
    if (!replayLegacyMoves) return move;
    return {
      ...move,
      move: (context, ...args) => {
        const result = move.move({ ...context, replayLegacyMoves: true }, ...args);
        return ignoredResult ? undefined : result;
      }
    };
  };
  const legacyRoadMove = replayLegacyMoves
    ? { placeRoadFromDevCard: archivedMove(placeRoadFromDevCard) }
    : {};
  const debugMoves = includeDebugMoves ? DEBUG_MOVES : {};
  const serverMoves = includeServerMoves
    ? { resolveDisconnectForfeit, resolveIdleForfeit }
    : {};
  const terminalStageMoves = { resign: archivedMove(resign), ...serverMoves };
  const plugins = includeEffects ? [configuredEffectsPlugin] : [];
  const game = {
    name: "catan",
    disableUndo: true,
    plugins,
    minPlayers: 2,
    maxPlayers: 4,
    validateSetupData: (setupData, numPlayers) =>
      validateScenarioSetupData(setupData, numPlayers),
    playerView: maskPlayerView,
    setup: ({ ctx, random }, setupData) => {
      const initialState = createInitialGameState({ ctx, random, setupData });

      return applyDevScenarioSetup({
        initialState,
        ctx,
        setupData
      });
    },
    // Mark the whole match finished so the server archives it.
    endIf: ({ G }) => G.core?.gameOver ?? undefined,
    phases: {
      preGame: {
        turn: {
          activePlayers: { all: "waiting" },
          stages: {
            waiting: {
              moves: {
                readyUp,
                ...(includeServerMoves ? { autoStartGame } : {}),
                ...terminalStageMoves,
                ...debugMoves
              }
            }
          }
        },
        start: true,
        next: "placement"
      },
      placement: {
        turn: {
          order: TurnOrder.CUSTOM_FROM("placementOrder"),
          activePlayers: { currentPlayer: "settlement", others: null },
          onBegin: (context) => {
            if (context.G?.core) {
              context.G.core.phase = "placement";
            }
            const currentStage =
              context.ctx?.activePlayers?.[context.ctx.currentPlayer] ?? "settlement";
            const pendingRoadNodeId =
              context.G?.core?.pendingRoadFromNodeIdByPlayer?.[
                context.ctx.currentPlayer
              ];
            updateValids(
              context,
              currentStage,
              currentStage === "road" ? pendingRoadNodeId : undefined
            );
          },
          stages: {
            settlement: {
              moves: {
                placeSettlement,
                autoPlaceSettlement,
                ...terminalStageMoves,
                ...debugMoves
              }
            },
            road: {
              moves: {
                placeRoad,
                autoPlaceRoad,
                ...terminalStageMoves,
                ...debugMoves
              }
            }
          }
        },
        endIf: ({ G }) => {
          // End placement when all players have placed 2 settlements AND 2 roads
          const ruleset = G.core.ruleset;
          const startingSettlements = ruleset.pieceLimits.settlements;
          const startingRoads = ruleset.pieceLimits.roads;
          return G.core.players.every((id) => {
            const playerState = G.core.playerStateById[id];
            return (
              playerState.settlementsRemaining === startingSettlements - 2 &&
              playerState.roadsRemaining === startingRoads - 2
            );
          });
        },
        next: "main",
        start: false,
        onEnd: ({ G, ctx }) => {
          if (G.core) {
            G.core.phase = "normal";
          }
          appendGameLog(G, ctx, {
            type: "phase:main",
            actorId: "system",
            data: {}
          });
        }
      },
      main: {
        turn: {
          onBegin: (context) => {
            if (getRuntimeVersion(context.G) >= 1) {
              checkAndApplyWin(context.G.core, context.ctx.currentPlayer);
              maybeLogGameOver(context.G, context.ctx);
            }
            const currentStage =
              context.ctx?.activePlayers?.[context.ctx.currentPlayer] ?? "preRoll";
            updateValids(context, currentStage);
          },
          order: TurnOrder.DEFAULT,
          activePlayers: { currentPlayer: "preRoll", others: null },
          stages: {
            preRoll: {
              moves: {
                rollDice,
                autoRoll,
                playDevCardStart,
                ...legacyRoadMove,
                ...terminalStageMoves,
                ...debugMoves
              }
            },
            robberDiscard: {
              moves: {
                discardResources,
                autoDiscard,
                ...terminalStageMoves,
                ...debugMoves
              }
            },
            postRoll: {
              moves: {
                placeRoad,
                placeSettlement,
                placeCity,
                maritimeTrade,
                buyDevCard,
                playDevCardStart,
                ...legacyRoadMove,
                ...terminalStageMoves,
                endTurn,
                autoEndTurn,
                ...debugMoves
              }
            },
            moveRobber: {
              moves: {
                moveRobber,
                autoMoveRobber,
                ...terminalStageMoves,
                ...debugMoves
              }
            },
            devCardChoice: {
              moves: {
                setDevCardSelection,
                confirmDevCardSelection,
                confirmDevCardPlay: archivedMove(confirmDevCardPlay),
                autoResolveDevCard: archivedMove(autoResolveDevCard, true),
                ...terminalStageMoves,
                ...debugMoves
              }
            },
            roadBuilding: {
              moves: {
                placeRoadFromDevCard: archivedMove(placeRoadFromDevCard),
                autoPlaceRoadFromDevCard: archivedMove(autoPlaceRoadFromDevCard, true),
                cancelDevCardPlay: archivedMove(cancelDevCardPlay),
                endTurn,
                autoEndTurn,
                ...terminalStageMoves,
                ...debugMoves
              }
            }
          }
        }
      }
    },
    moves: {
      resign: terminalStageMoves.resign,
      ...serverMoves,
      ...debugMoves
    }
  };
  for (const phase of Object.values(game.phases)) {
    for (const stage of Object.values(phase.turn.stages)) {
      for (const [name, move] of Object.entries(stage.moves)) {
        stage.moves[name] = withTableTalk(move, includeServerMoves);
      }
    }
  }
  return game;
};

export const Catan = createCatanGame();
