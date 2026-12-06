import { describe, expect, it } from 'vitest';
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../../../../lib/game-runtime/Game";
import { buildGameLogRows } from '../gameLogRows';
import { buildGameLogSeekRows, findGameLogGroupKey, groupGameLogRows } from '../gameLogGroups';
import { formatLogTokensToText } from '../../../../../lib/shared/gameText';

const players = {
  '0': { name: 'HarbourFox', emoji: '🦊', color: 'royal' },
  '1': { name: 'BoldTrader', emoji: '🐻', color: 'red' },
};
const group = (entries, options = {}) =>
  groupGameLogRows(buildGameLogRows(entries, players, options), options.seekIndexByKey);
const beats = (entries) => group(entries).filter((row) => row.isBeat);
const types = (beat) => beat.lines.map((line) => line.entry.type);
const text = (line) => formatLogTokensToText(line.tokens.filter((token) => token.kind !== 'diceTotal'));

describe('game log beats', () => {
  it('puts each player’s payout under the roll that caused it, naming both', () => {
    const result = beats([
      { id: 1, type: 'roll', actorId: '0', turn: 9, data: { dice: [4, 4], total: 8 } },
      { id: 2, type: 'resource:gain', actorId: '0', turn: 9, data: { resources: { Ore: 1 } } },
      { id: 3, type: 'resource:gain', actorId: '1', turn: 9, data: { resources: { Ore: 2 } } },
      { id: 4, type: 'resource:shortage', turn: 9, data: { resource: 'Ore', required: 3, available: 2, allocatedByPlayerId: {} } },
      { id: 5, type: 'build:city', actorId: '0', turn: 9, data: { nodeId: 1 } },
    ]);
    expect(result.map(types)).toEqual([['roll', 'resource:gain', 'resource:gain', 'resource:shortage'], ['build:city']]);
    const [roll, gain, otherGain] = result[0].lines;
    expect(roll.icon).toEqual({ kind: 'dice', dice: [4, 4] });
    expect(roll.tokens).toContainEqual({ kind: 'diceTotal', value: 8 });
    expect([gain.nested, gain.icon, text(gain), text(otherGain)]).toEqual([true, null, 'HarbourFox got Ore', 'BoldTrader got Ore Ore']);
    expect(result[0].entryKeys).toEqual(['1', '2', '3', '4']);
  });

  it('nests discards under a 7 and the steal under the robber move, dropping the repeated name', () => {
    const result = beats([
      { id: 1, type: 'roll', actorId: '0', turn: 9, data: { dice: [3, 4] } },
      { id: 2, type: 'discard', actorId: '1', turn: 9, data: { resources: { Brick: 2 } } },
      { id: 3, type: 'robber:move', actorId: '0', turn: 9, data: { tileResource: 'Ore', tileNumber: 10 } },
      { id: 4, type: 'robber:steal', actorId: '0', turn: 9, data: { victimId: '1', resource: 'Ore' } },
    ]);
    expect(result.map(types)).toEqual([['roll', 'discard'], ['robber:move', 'robber:steal']]);
    expect(text(result[0].lines[1])).toBe('BoldTrader discarded Brick Brick');
    expect(text(result[1].lines[1])).toBe('Stole Ore from BoldTrader');
    expect(result[1].lines[0].icon).toEqual({ kind: 'robber' });
  });

  it('keeps a Knight’s award, robber move and steal in the Knight’s beat, awards with their icon', () => {
    const result = beats([
      { id: 1, type: 'dev:play', actorId: '1', turn: 10, data: { cardType: 'knight' } },
      { id: 2, type: 'award:largestArmy', actorId: '1', turn: 10, data: { previousOwnerId: '0' } },
      { id: 3, type: 'robber:move', actorId: '1', turn: 10, data: { tileResource: 'Grain', tileNumber: 9 } },
      { id: 4, type: 'robber:steal', actorId: '1', turn: 10, data: { victimId: '0' } },
      { id: 5, type: 'roll', actorId: '1', turn: 10, data: { dice: [1, 2] } },
    ]);
    expect(result.map(types)).toEqual([
      ['dev:play', 'award:largestArmy', 'robber:move', 'robber:steal'], ['roll'],
    ]);
    const [play, award, move, steal] = result[0].lines;
    expect(play.icon).toEqual({ kind: 'devCard', cardType: 'knight' });
    expect(award.icon).toEqual({ kind: 'award', award: 'largestArmy' });
    expect([move.icon, text(move), text(steal)]).toEqual([null, 'Moved the robber to Grain 9', 'Stole a card from HarbourFox']);
  });

  it('groups the other dev cards with their results only', () => {
    const result = beats([
      { id: 1, type: 'dev:play', actorId: '0', turn: 4, data: { cardType: 'yearOfPlenty' } },
      { id: 2, type: 'resource:gain', actorId: '0', turn: 4, data: { resources: { Wool: 2 } } },
      { id: 3, type: 'dev:play', actorId: '0', turn: 6, data: { cardType: 'monopoly' } },
      { id: 4, type: 'dev:monopolyResult', actorId: '0', turn: 6, data: { resource: 'Grain', amountStolen: 3 } },
      { id: 5, type: 'dev:play', actorId: '0', turn: 8, data: { cardType: 'roadBuilding' } },
      { id: 6, type: 'build:road', actorId: '0', turn: 8, data: { via: 'devCard', free: true } },
      { id: 7, type: 'build:road', actorId: '0', turn: 8, data: { via: 'devCard', free: true } },
      { id: 8, type: 'award:longestRoad', actorId: '0', turn: 8, data: {} },
      { id: 9, type: 'build:road', actorId: '0', turn: 8, data: {} },
    ]);
    expect(result.map(types)).toEqual([
      ['dev:play', 'resource:gain'], ['dev:play', 'dev:monopolyResult'],
      ['dev:play', 'build:road', 'build:road', 'award:longestRoad'], ['build:road'],
    ]);
    expect(text(result[1].lines[1])).toBe('Took Grain Grain Grain');
    expect(result[2].lines[1].icon).toMatchObject({ kind: 'piece', piece: 'road', playerId: '0' });
  });

  it('never joins entries across turns, turn boundaries or players’ setup pieces', () => {
    const result = beats([
      { id: 1, type: 'roll', actorId: '0', turn: 9, data: { dice: [2, 2] } },
      { id: 2, type: 'resource:gain', actorId: '0', turn: 10, data: { resources: { Ore: 1 } } },
      { id: 3, type: 'build:settlement', actorId: '0', turn: 1, phase: 'placement', data: { initialPlacement: true } },
      { id: 4, type: 'build:road', actorId: '1', turn: 1, phase: 'placement', data: { initialPlacement: true } },
    ]);
    expect(result.map(types)).toEqual([['roll'], ['resource:gain'], ['build:settlement'], ['build:road']]);
  });

  it('shows table talk after the beat it interrupts', () => {
    const result = beats([
      { id: 1, type: 'roll', actorId: '1', turn: 9, data: { dice: [4, 4] } },
      { id: 2, type: 'table:talk', actorId: '1', turn: 9, data: { text: 'Nice.' } },
      { id: 3, type: 'resource:gain', actorId: '0', turn: 9, data: { resources: { Ore: 1 } } },
    ]);
    expect(result.map(types)).toEqual([['roll', 'resource:gain'], ['table:talk']]);
    expect(result[1].lines[0].icon).toEqual({ kind: 'speech' });
  });

  it('marks other timeouts, leaving automatic dice rolls untagged', () => {
    const [roll, road] = beats([
      { id: 1, type: 'roll', actorId: '0', turn: 9, forced: true, data: { dice: [1, 1] } },
      { id: 2, type: 'build:road', actorId: '0', turn: 10, forced: true, data: {} },
    ]).map((beat) => beat.lines[0]);
    expect([roll.timedOut, road.timedOut]).toEqual([false, true]);
    expect(text(road)).toBe('HarbourFox built a road');
  });

  it('clusters cards of one resource and drops the emoji before names', () => {
    const [line] = beats([{ id: 1, type: 'discard', actorId: '0', turn: 2, data: { resources: { Brick: 2, Ore: 1 } } }])[0].lines;
    expect(line.tokens.filter((token) => token.kind === 'resource').map((token) => token.cluster)).toEqual(['first', 'same', 'next']);
    expect(line.tokens[0]).toMatchObject({ kind: 'player', name: 'HarbourFox', emoji: null });
  });
});

describe('game log turns and results', () => {
  it('numbers turns as the replay panel does, from the first main-game turn', () => {
    const rows = group([
      { id: 1, type: 'build:settlement', actorId: '0', turn: 4, phase: 'placement', data: { initialPlacement: true } },
      { id: 2, type: 'phase:main', actorId: 'system', turn: 4 },
      { id: 3, type: 'roll', actorId: '1', turn: 5, phase: 'main', data: { dice: [1, 2] } },
      { id: 4, type: 'turn:end', actorId: '1', turn: 5, phase: 'main' },
      { id: 5, type: 'roll', actorId: '0', turn: 6, phase: 'main', data: { dice: [2, 2] } },
    ]);
    const turn = rows.find((row) => row.isDivider && !row.isPhase);
    expect(turn).toMatchObject({ turnNumber: 2, player: { name: 'HarbourFox', emoji: null } });
  });

  it('tells a resignation once, on the result card', () => {
    const rows = group([
      { id: 1, type: 'roll', actorId: '0', turn: 30, data: { dice: [6, 6] } },
      { id: 2, type: 'turn:end', actorId: '0', turn: 30 },
      { id: 3, type: 'server:resign', actorId: 'system', data: { playerId: '1', winnerId: '0' } },
      { id: 4, type: 'game:over', actorId: '0', data: { winnerId: '0', reason: 'Resignation' } },
    ]);
    const win = rows.at(-1);
    expect(rows.filter((row) => row.isBeat).map(types)).toEqual([['roll']]);
    expect(win).toMatchObject({ isWin: true, reason: 'Resignation', loserId: '1', entryKeys: ['3', '4'], winner: { name: 'HarbourFox' } });
  });

  it('folds a forfeit reported after the result into it', () => {
    const rows = group([
      { id: 4, type: 'game:over', actorId: '0', data: { winnerId: '0', reason: 'Disconnect Forfeit' } },
      { id: 'server-1', type: 'server:disconnectForfeit', actorId: 'system', data: { playerId: '1' } },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ isWin: true, loserId: '1', entryKeys: ['4', 'server-1'] });
  });

  it('finds the beat holding any of its events, for replay', () => {
    const rows = group([
      { id: 1, type: 'roll', actorId: '0', turn: 9, data: { dice: [4, 4] } },
      { id: 2, type: 'resource:gain', actorId: '1', turn: 9, data: { resources: { Ore: 1 } } },
    ]);
    expect(findGameLogGroupKey(rows, 2)).toBe('1');
    expect(findGameLogGroupKey(rows, 'missing')).toBeNull();
  });
});

it('groups a real engine setup into one beat per settlement with its road and starting cards', () => {
  const game = {
    ...createCatanGame({ includeDebugMoves: false, includeEffects: false }),
    seed: 'game-log-placement',
  };
  const reducer = CreateGameReducer({ game, isClient: false });
  let state = InitializeGame({ game, numPlayers: 2 });
  const move = (type, ...args) => {
    state = reducer(state, { type: 'MAKE_MOVE', payload: { type, args, playerID: state.ctx.currentPlayer } });
  };
  move('readyUp'); state = reducer(state, { type: 'MAKE_MOVE', payload: { type: 'readyUp', args: [], playerID: '1' } });
  for (let placement = 0; placement < 4; placement += 1) {
    move('placeSettlement', state.G.valids.nodes[0]);
    move('placeRoad', state.G.valids.edges[0]);
  }
  expect(state.ctx.phase).toBe('main');
  const result = groupGameLogRows(buildGameLogRows(state.G.gameLog, players, { tiles: state.G.tiles }))
    .filter((row) => row.isBeat);
  expect(result.map(types)).toEqual([
    ['build:settlement', 'build:road'],
    ['build:settlement', 'build:road'],
    ['build:settlement', 'resource:gain', 'build:road'],
    ['build:settlement', 'resource:gain', 'build:road'],
  ]);
  expect(result[0].lines[0].tokens.some((token) => token.kind === 'tileDestination')).toBe(true);
  expect(text(result[0].lines[1])).toBe('Placed a road');
  expect(result[0].lines[1].icon).toMatchObject({ kind: 'piece', piece: 'road', playerId: '0' });
});

it('keeps legacy turn headings and the winning turn stable as the replay cursor moves', () => {
  const entries = [
    { id: 1, type: 'build:road', actorId: '0', turn: 4, data: { initialPlacement: true } },
    { id: 2, type: 'phase:main', turn: 4 },
    { id: 3, type: 'roll', actorId: '1', turn: 5 },
    { id: 4, type: 'roll', actorId: '0', turn: 58 },
    { id: 5, type: 'build:city', actorId: '0', turn: 59 },
    { id: 6, type: 'game:over', actorId: '0', turn: 59, data: { winnerId: '0' } },
  ];
  const turnsAt = currentTurn => group(entries, { currentTurn }).filter(row => row.turnNumber != null)
    .map(row => row.turnNumber);
  expect(turnsAt(58)).toEqual([54, 55, 55]);
  expect(turnsAt(59)).toEqual(turnsAt(58));
});

it('labels a win in the opening main turn and retains the avatar for the result', () => {
  const result = group([
    { type: 'phase:main', turn: 4, phase: 'placement' },
    { type: 'dev:buy', turn: 5, phase: 'main', actorId: '0' },
    { type: 'game:over', turn: 5, phase: 'main', actorId: '0' },
  ]).at(-1);
  expect(result).toMatchObject({ turnNumber: 1, winner: { emoji: '🦊' } });
});

it('shares one seek control with consequences at the same target and keeps other targets distinct', () => {
  const rows = group([
    { id: 'roll', type: 'roll', actorId: '0', turn: 9 },
    { id: 'gain', type: 'resource:gain', actorId: '1', turn: 9, data: { resources: { Ore: 1 } } },
    { id: 'discard', type: 'discard', actorId: '1', turn: 9, data: { resources: { Brick: 1 } } },
    { id: 'build', type: 'build:city', actorId: '0', turn: 9 },
    { id: 'win', type: 'game:over', actorId: '0', turn: 9 },
  ]);
  const withTargets = buildGameLogSeekRows(rows, { roll: 2, gain: 2, discard: 3, build: 4, win: 4 });
  expect(withTargets.filter(row => row.isBeat).map(({ targets }) =>
    targets.map(({ lines }) => lines.map(line => line.key)))).toEqual([
    [['roll', 'gain'], ['discard']], [['build', 'win']],
  ]);
  expect(findGameLogGroupKey(withTargets, 'win')).toBe('build');
});

it('uses the board-facing road angles, with a horizontal fallback for unknown edges', () => {
  const tiles = [{ type: 'Land', tile: { id: 0, edges: {
    NORTHEAST: [10, 11], EAST: [11, 12], SOUTHEAST: [12, 13],
  } } }];
  const entries = ['10,11', '11,12', '12,13', '8,9'].map((edgeId, index) => ({
    id: index + 1, type: 'build:road', actorId: '0', data: { edgeId },
  }));
  const roads = group(entries, { tiles }).filter(row => row.isBeat).map(row => row.lines[0].icon);
  expect(roads.map(road => road.rotation)).toEqual([30, 90, 150, undefined]);
});

it('retains a native resignation row when the win has a distinct seek target', () => {
  const seekIndexByKey = { resigned: 11, won: 12 };
  const rows = buildGameLogSeekRows(group([
    { id: 'resigned', type: 'server:resign', actorId: 'system', data: { playerId: '1' } },
    { id: 'won', type: 'game:over', actorId: '0', data: { winnerId: '0', reason: 'Resignation' } },
  ], { seekIndexByKey }), seekIndexByKey);
  expect(rows.map(row => row.key)).toEqual(['resigned', 'won']);
  expect(findGameLogGroupKey(rows, 'resigned')).toBe('resigned');
  expect(findGameLogGroupKey(rows, 'won')).toBe('won');
});
