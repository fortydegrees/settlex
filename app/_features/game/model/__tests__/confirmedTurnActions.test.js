import { Client } from "boardgame.io/client";
import { Local } from "boardgame.io/multiplayer";
import { expect, it, vi } from "vitest";
import { createSandboxGame } from "../../../dev/sandbox/createSandboxGame";
import { cloneSandboxPreset } from "../../../dev/sandbox/presets";
import { getExplicitBuildableRoads } from "../../board/boardBuildInteraction";
import { getTurnCommandState } from "../gameScreenCommandState";
import { getTurnInteractionFrame } from "../turnInteractionFrame";

async function withDelayedMatch(presetId, check) {
  const preset = cloneSandboxPreset(presetId);
  const transport = Local();
  const replies = [];
  const client = Client({
    game: createSandboxGame(preset),
    playerID: "0",
    numPlayers: preset.numPlayers,
    multiplayer: (options) => transport({
      ...options,
      transportDataCallback: (message) => replies.push(() => options.transportDataCallback(message)),
    }),
  });

  async function deliverReply() {
    await vi.waitFor(() => expect(replies.length).toBeGreaterThan(0));
    replies.splice(0).forEach(deliver => deliver());
  }

  client.start();
  try {
    await deliverReply();
    await check(client, deliverReply);
  } finally {
    client.stop();
  }
}

it("opens End Turn only on the paying roll confirmation, then hands off with both payouts intact", async () => {
  await withDelayedMatch("production-eight-current", async (client, deliverReply) => {
    const presenting = client.getState();
    const commands = (isConnected = true) => {
      const live = client.getState();
      const { ctx, G: { core } } = getTurnInteractionFrame(presenting, live);
      return getTurnCommandState({ isConnected, playerID: "0", ctx, liveCtx: live.ctx, core, coreTurn: core.turn });
    };
    const handSize = () => client.getState().G.core.playerStateById["0"].resources.length;
    const initialHand = handSize();
    client.moves.rollDice();
    expect(commands().canEnd).toBe(false);
    await deliverReply();
    expect(commands()).toEqual({ canEnd: true, canRoll: false });
    expect(commands(false).canEnd).toBe(false);
    expect(client.getState().plugins.effects.data.duration).toBeGreaterThan(3);
    expect(handSize()).toBe(initialHand + 2);
    client.moves.endTurn();
    await deliverReply();
    expect(commands()).toEqual({ canEnd: false, canRoll: false });
    expect(client.getState().ctx.currentPlayer).toBe("1");
    expect(handSize()).toBe(initialHand + 2);
  });
});

it("offers opening roads only after the settlement confirmation and retires them on handover", async () => {
  await withDelayedMatch("settlement-placement", async (client, deliverReply) => {
    const presenting = client.getState();
    const input = () => getTurnInteractionFrame(presenting, client.getState());
    const node = presenting.G.valids.nodes[0];
    client.moves.placeSettlement(node);
    expect(input().ctx.activePlayers["0"]).toBe("settlement");
    await deliverReply();
    expect(input().ctx.activePlayers["0"]).toBe("road");
    expect(input().G.valids.edges.length).toBeGreaterThan(0);
    const edge = input().G.valids.edges[0];
    client.moves.placeRoad(edge);
    await deliverReply();
    expect(input().ctx.currentPlayer).toBe("1");
    expect(input().G.core.roadsByEdgeId[edge]).toBe("0");
  });
});

it("unlocks a newly connected free road only when the first road has been accepted", async () => {
  await withDelayedMatch("dev-card-ready", async (client, deliverReply) => {
    client.events.setActivePlayers({ value: { "0": "postRoll" } });
    await deliverReply();
    client.moves.DEBUG_takeDevCards("0", ["roadBuilding"]);
    await deliverReply();
    const presenting = client.getState();
    const input = () => getTurnInteractionFrame(presenting, client.getState());
    const roads = () => getExplicitBuildableRoads({
      ...input(), playerID: "0", playerAction: "roadBuilding", isCurrentPlayerPerspective: true,
    });
    client.moves.playDevCardStart("roadBuilding");
    expect(input().ctx.activePlayers["0"]).toBe("postRoll");
    await deliverReply();
    expect(input().ctx.activePlayers["0"]).toBe("roadBuilding");
    const first = "0,7";
    const extension = "7,18";
    expect(roads()).toContain(first);
    client.moves.placeRoadFromDevCard(first);
    expect(roads()).not.toContain(extension);
    await deliverReply();
    expect(roads()).toContain(extension);
    expect(roads()).not.toContain(first);
    client.moves.placeRoadFromDevCard(extension);
    await deliverReply();
    expect(client.getState().ctx.activePlayers["0"]).toBe("postRoll");
    expect(client.getState().G.devCardPlay).toBeNull();
    expect(client.getState().G.core.roadsByEdgeId[extension]).toBe("0");
  });
});
