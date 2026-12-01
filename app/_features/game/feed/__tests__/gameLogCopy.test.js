import { describe, expect, it } from 'vitest';
import { getGameLogCopyTokens } from '../gameLogCopy';
import { formatLogEntry } from '../../../../../lib/shared/gameText';

describe('plain-text game log copying', () => {
  const players = { '0': { name: 'SharpRoadLK', emoji: '🥸' }, '1': { name: 'SettleGraph 009', emoji: '🤖' } };
  it('keeps roll totals and individual dice', () => {
    expect(getGameLogCopyTokens(formatLogEntry({ type: 'roll', actorId: '0', data: { dice: [1, 4] } }, players)).join('')).toBe('SharpRoadLK rolled 5 (1)(4)');
  });
  it('copies resource names instead of images', () => {
    expect(getGameLogCopyTokens(formatLogEntry({ type: 'resource:gain', actorId: '1', data: { resources: { Brick: 2, Ore: 1 } } }, players)).join('')).toBe('SettleGraph 009 received brick brick ore');
  });
  it('uses compact hex labels, including unnumbered desert', () => {
    expect(getGameLogCopyTokens([
      { kind: 'text', text: 'placed a settlement on ' },
      { kind: 'tileDestination', resource: 'Brick', number: 5 }, { kind: 'text', text: ' ' },
      { kind: 'tileDestination', resource: 'Wheat', number: 10 }, { kind: 'text', text: ' ' },
      { kind: 'tileDestination', resource: 'Ore', number: 8 }, { kind: 'text', text: ' ' },
      { kind: 'tileDestination', resource: 'Desert', number: null },
    ]).join('')).toBe('placed a settlement on 5brick 10wheat 8ore desert');
  });
});
