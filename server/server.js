import environment from "../lib/config/environment.cjs";
const { readEnvironment } = environment;
// src/server.js
import { Server, Origins, SocketIO } from "boardgame.io/dist/cjs/server.js"
import koaBody from "koa-body"
import { ServerCatan, SocketCatan } from "./serverGame.js"
import { TimerManager } from "./timers/TimerManager.js"
import { createTimerPubSub } from "./timers/timerPubSub.js"
import { DisconnectPresenceManager } from "./presence/DisconnectPresenceManager.js"
import { IdlePresenceManager } from "./presence/IdlePresenceManager.js"
import { acknowledgeIdle } from "./presence/acknowledgeIdle.js"
import { createBotManagerFromEnv } from "./bots/BotManager.js"
import { dispatchMatchUpdate } from "./dispatch/dispatchMatchUpdate.js"
import { getPool } from "../lib/server/db/getPool.js"
import { ArchiveManager } from "./archive/ArchiveManager.js"
import { archiveFinishedMatch } from "./archive/archiveFinishedMatch.js"
import { createGameAnalysisRunnerFromEnv } from "./archive/analysis/createGameAnalysisRunner.js"
import { installMatchWipeCleanup } from "./archive/cleanupArchivedMatch.js"
import { MatchChatStore } from "./chat/MatchChatStore.js"
import { FinishedMatchRetentionManager } from "./lifecycle/FinishedMatchRetentionManager.js"
import { getInterruptedDuelStatus } from "./lifecycle/interruptedDuelStatus.js"
import { resolveListenAddress, resolveServerPorts } from "./runtimeConfig.js"
import { generateMatchPlayerCredentials } from "../lib/server/matches/matchmakingMutation.js"
import { installGameSocketGuard } from "./transport/gameSocketGuard.js"
import { isClientCallableMove } from "./transport/clientMovePolicy.js"
const DEFAULT_BOT_MOVE_DELAY_MS = 450
const DEFAULT_FINISHED_MATCH_CLEANUP_GRACE_MS = 300_000
// Moves and chat are a few hundred bytes; socket.io's default allows 1 MB frames.
const GAME_SOCKET_MAX_MESSAGE_BYTES = 32 * 1024

// Live matches exist only in this process. boardgame.io's socket listeners are
// async with no error handling, so without this a single unexpected throw is an
// unhandled rejection that ends the process and every match with it.
process.on("unhandledRejection", (reason) => {
  console.error("[game-server] unhandled promise rejection; continuing", reason)
})

let serverInstance
const matchChatStore = new MatchChatStore()
const botManager = createBotManagerFromEnv({ getTableChat: matchChatStore.getTableChat.bind(matchChatStore) })

const applyCors = (ctx) => {
  ctx.set("Access-Control-Allow-Origin", "*")
  ctx.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
  ctx.set("Access-Control-Allow-Headers", "Content-Type")
}

const dispatch = async ({ matchID, move, playerID }) => {
  const apply = () => dispatchMatchUpdate({
    serverInstance,
    botManager,
    move,
    playerID,
    matchID,
    game: ServerCatan
  })
  // Resolve against all edits already received for this match. A later edit
  // will reach a closed picker and cannot overwrite the timeout result.
  if (move === "autoResolveDevCard") return transport.getMatchQueue(matchID).add(apply)
  return apply()
}

const parsedBotDelay = Number(readEnvironment(process.env, "SETTLEHEX_BOT_MOVE_DELAY_MS"))
const botMoveDelayMs = Number.isFinite(parsedBotDelay)
  ? parsedBotDelay
  : DEFAULT_BOT_MOVE_DELAY_MS

const timerManager = new TimerManager({
  dispatch,
  isBotPlayer: ({ matchID, playerID }) =>
    botManager.isBotPlayerForMatch(matchID, playerID),
  isLlmPlayer: ({ matchID, playerID }) => botManager.isLlmPlayerForMatch(matchID, playerID),
  isSettleGraphPlayer: ({ matchID, playerID }) => botManager.isSettleGraphPlayerForMatch(matchID, playerID),
  botMoveDelayMs
})
const disconnectManager = new DisconnectPresenceManager({ dispatch })
const idleManager = new IdlePresenceManager({
  dispatch,
  isBotPlayer: ({ matchID, playerID }) =>
    botManager.isBotPlayerForMatch(matchID, playerID)
})
const parsedFinishedMatchCleanupGraceMs = Number(
  readEnvironment(process.env, "SETTLEHEX_FINISHED_MATCH_CLEANUP_GRACE_MS")
)
const finishedMatchCleanupGraceMs = Number.isFinite(
  parsedFinishedMatchCleanupGraceMs
)
  ? parsedFinishedMatchCleanupGraceMs
  : DEFAULT_FINISHED_MATCH_CLEANUP_GRACE_MS
let pubSub
const finishedMatchRetentionManager = new FinishedMatchRetentionManager({
  cleanupArchivedMatch: ({ matchID }) => serverInstance.db.wipe(matchID),
  graceMs: finishedMatchCleanupGraceMs
})
// Post-game SettleGraph analysis, after archiving and off the live path.
const gameAnalysisRunner = createGameAnalysisRunnerFromEnv({ getPool })
const archiveManager = new ArchiveManager({
  archiveFinishedMatch: async ({ matchID, playStartedAt }) => {
    const result = await archiveFinishedMatch({
      pool: getPool(),
      serverDb: serverInstance?.db,
      matchID,
      playStartedAt,
      chatMessages: matchChatStore.getMessages(matchID)
    })
    if (result?.archivedMatchId) {
      finishedMatchRetentionManager.onArchived(matchID)
    }
    if (result?.archived) gameAnalysisRunner?.enqueue(result.archivedMatchId)
    return result
  }
})
pubSub = createTimerPubSub(timerManager, {
  botManager,
  disconnectManager,
  idleManager,
  archiveManager,
  chatStore: matchChatStore,
  finishedMatchRetentionManager,
  getConnectedPlayerIDs: (matchID) => {
    const connected = new Set()
    for (const socketID of transport.roomInfo.get(matchID) ?? []) {
      const client = transport.clientInfo.get(socketID)
      if (client?.socket.connected && client.playerID != null) connected.add(String(client.playerID))
    }
    return connected
  },
  stateLoader: async (matchID) => {
    const response = await serverInstance?.db?.fetch(matchID, { state: true })
    return response?.state ?? null
  }
})
const transport = new SocketIO({
  pubSub,
  socketOpts: { maxHttpBufferSize: GAME_SOCKET_MAX_MESSAGE_BYTES }
})

const server = Server({
  games: [SocketCatan],
  generateCredentials: (context) =>
    generateMatchPlayerCredentials({ context }),
  origins: [Origins.LOCALHOST_IN_DEVELOPMENT],
  transport,
})

serverInstance = server
installMatchWipeCleanup(server.db, (matchID) => {
  matchChatStore.clear(matchID)
  timerManager.deleteMatch(matchID)
  disconnectManager.deleteMatch(matchID)
  idleManager.deleteMatch(matchID)
  archiveManager.deleteMatch(matchID)
  botManager.deleteMatch(matchID)
  finishedMatchRetentionManager.deleteMatch(matchID)
  pubSub.deleteMatch(matchID)
  // Finished archives consume their registration transactionally. A seeker
  // who cancels before another player joins is wiped without an archive.
  void Promise.resolve()
    .then(() => getPool().query("DELETE FROM public_matchmaking_matches WHERE match_id = $1", [matchID]))
    .catch((error) => console.error("Failed to clear public matchmaking registration", { matchID, error }))
})

// Every socket packet is validated here before boardgame.io handles it.
installGameSocketGuard({
  io: server.app._io,
  gameName: SocketCatan.name,
  isClientMove: isClientCallableMove,
  matchExists: async (matchID) => {
    const { metadata } = await server.db.fetch(matchID, { metadata: true })
    return Boolean(metadata)
  }
})

server.router.options("/timer/:matchID", (ctx) => {
  applyCors(ctx)
  ctx.status = 204
})

server.router.get("/timer/:matchID", async (ctx) => {
  applyCors(ctx)
  const matchID = ctx.params.matchID
  const { state } = await serverInstance.db.fetch(matchID, { state: true })
  if (!state) {
    ctx.status = 404
    ctx.body = { error: "match not found" }
    return
  }
  const timer = timerManager.getTimerSnapshot(matchID, state)
  ctx.body = { matchID, timer, serverTimeMs: Date.now() }
})

server.router.options("/idle/:matchID/ack", (ctx) => {
  applyCors(ctx)
  ctx.status = 204
})

server.router.post("/idle/:matchID/ack", koaBody(), async (ctx) => {
  applyCors(ctx)
  const matchID = ctx.params.matchID
  const { playerID, credentials } = ctx.request.body ?? {}

  try {
    const result = await acknowledgeIdle({
      serverInstance,
      idleManager,
      matchID,
      playerID,
      credentials
    })
    ctx.status = 200
    ctx.body = result
  } catch (error) {
    ctx.status = error?.status ?? 500
    ctx.body = { error: error?.message ?? "idle acknowledge failed" }
  }
})

// Internal lobby API. Caddy only exposes the public timer and idle routes.
server.router.post("/internal/interrupted-duel/:matchID", koaBody(), async (ctx) => {
  try {
    const status = await getInterruptedDuelStatus(server, {
      ...ctx.request.body, matchID: ctx.params.matchID,
    })
    ctx.body = { status }
  } catch (error) {
    ctx.status = error?.status ?? 500
    ctx.body = { error: "Couldn’t verify the duel." }
  }
})

const { gamePort, lobbyApiPort } = resolveServerPorts()
const lobbyConfig = {
  apiPort: resolveListenAddress(lobbyApiPort),
  apiCallback: () => console.log(`Running Lobby API on port ${lobbyApiPort}...`),
}

server.run({ port: resolveListenAddress(gamePort), lobbyConfig })
