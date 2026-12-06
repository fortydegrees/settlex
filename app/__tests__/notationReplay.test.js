import duel from '../_features/dev/fixtures/analysedBotDuel.json';
import { buildGameLogRows } from '../_features/game/feed/gameLogRows.js';
import { groupGameLogRows } from '../_features/game/feed/gameLogGroups.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLocalReplayFile } from '../_features/replay/localReplayFile.js';
import { buildReplayTimeline } from '../_features/replay/replayTimeline.js';
import { buildReplayGameScreenProps } from '../_features/replay/replayGameScreenProps.js';
import { buildNotationReplayFile } from '../../lib/replays/notationReplay.js';
import { formatLogEntryText } from '../../lib/shared/gameText.js';
const saved=JSON.parse(readFileSync('docs/notation/examples/settlehex-complete.han.json','utf8'));
const open = record => parseLocalReplayFile(JSON.stringify(record));
describe('direct saved-record post-game consumer',()=>{
  it('seeks to public speech at its completed action and preserves separate moves between actions',()=>{
    const prefix={...saved,coverage:'prefix',result:null,actions:saved.actions.slice(0,3),annotations:{ tableTalk:[
      { afterAction: 1, seat: '1', text: 'I like this corner.' },
      { afterAction: 1, seat: '2', text: 'I have a plan.', standalone: true },
      { afterAction: 3, seat: '2', text: 'My turn now.' },
    ] }};
    const payload=buildNotationReplayFile(prefix,{ playerIdBySeat: { '1':'0', '2':'1', '3':'2', '4':'3' } });
    const { events, logEventIndexByKey }=buildReplayTimeline({frames:payload.frames,participants:payload.replay.participants});
    const remarksAt=(index)=>events[index].visibleLogEntries.filter(row=>row.type==='table:talk');
    expect(remarksAt(0)).toEqual([]);
    expect(remarksAt(1)).toMatchObject([{actorId:'0',data:{text:'I like this corner.'}}]);
    expect(events[1].logEntry.type).toBe('build:settlement');
    expect(logEventIndexByKey[String(remarksAt(1)[0].id)]).toBe(1);
    expect(remarksAt(2)).toMatchObject([{actorId:'0'}, {actorId:'1',data:{text:'I have a plan.'}}]);
    expect(events[2].state.G.core.buildingsByNodeId).toEqual(events[1].state.G.core.buildingsByNodeId);
    expect(remarksAt(3)).toHaveLength(2);
    expect(remarksAt(4).at(-1)).toMatchObject({actorId:'1',data:{text:'My turn now.'}});
    expect(open(prefix).frames).toHaveLength(5);
  });
  it('replays a custom game to its own victory target and discard limit',()=>{
    const custom={...saved,version:2,overrides:{victory:12,discardAbove:9},coverage:'prefix',result:null,actions:saved.actions.slice(0,3)};
    const payload=buildNotationReplayFile(custom,{ playerIdBySeat: { '1':'0', '2':'1', '3':'2', '4':'3' } });
    expect(payload.frames.at(-1).state.G.core.ruleset).toMatchObject({victoryPointsToWin:12,discardLimit:9});
    const plain=buildNotationReplayFile({...custom,version:1,overrides:undefined},{ playerIdBySeat: { '1':'0', '2':'1', '3':'2', '4':'3' } });
    expect(plain.frames.at(-1).state.G.core.ruleset).toMatchObject({victoryPointsToWin:10,discardLimit:7});
  });
  it('rejects speech with an unknown seat or an out-of-range anchor',()=>{
    const prefix={...saved,coverage:'prefix',result:null,actions:saved.actions.slice(0,1)};
    for (const remark of [
      { afterAction: 1, seat: '99', text: 'Unlisted speaker' },
      { afterAction: 2, seat: '1', text: 'Beyond the recording' },
    ]) expect(()=>open({...prefix,annotations:{ tableTalk:[remark] }})).toThrow(/table talk/i);
  });
  it('shows a portable alias on the board, action label and public quote',()=>{
    const prefix={...saved,coverage:'prefix',result:null,actions:saved.actions.slice(0,1),annotations:{
      seatNames:{'1':'Luna','2':'Line\nBreak','3':'x'.repeat(41)},
      tableTalk:[{afterAction:1,seat:'1',text:'Good luck.'}],
    }};
    const payload=open(prefix);
    expect(payload.replay.participants.map(player=>player.usernameSnapshot)).toEqual(['Luna','Player 2','Player 3']);
    const timeline=buildReplayTimeline({frames:payload.frames,participants:payload.replay.participants});
    const action=timeline.events[1];
    expect(action.label).toContain('Luna');
    expect(formatLogEntryText(action.visibleLogEntries.at(-1),timeline.playerMap)).toContain('Luna “Good luck.”');

    const namedArchive=buildNotationReplayFile(prefix,{
      playerIdBySeat:{'1':'0','2':'1','3':'2'},playerMap:{'0':{name:'Archived name'}},
    });
    expect(namedArchive.replay.participants[0].usernameSnapshot).toBe('Archived name');
    expect(namedArchive.frames[1].annotation.label).toContain('Archived name');
  });
  it('reconstructs the board and cursor-limited log, with log clicks mapped to logical actions',()=>{
    const payload=open(saved);
    expect(payload.frames).toHaveLength(2542);
    expect(payload.frames[0].state.G.gameLog).toEqual([]);
    expect(payload.frames.at(-1).state.G.gameLog).toHaveLength(3785);
    expect(payload.frames.at(-1).state.G.core.gameOver.winnerId).toBe('1');
    expect(payload.frames.at(-1).state.G.core.devDeck.every(c=>c==='hidden')).toBe(true);
    const timeline=buildReplayTimeline({frames:payload.frames,participants:payload.replay.participants});
    const first=timeline.events[1];
    expect(first.visibleLogEntries).toHaveLength(1);
    expect(first.label).toContain('settlement');
    expect(timeline.events[0].state.ctx.gameover).toBeUndefined();
    expect(timeline.logEventIndexByKey[String(first.visibleLogEntries[0].id)]).toBe(1);
    const steal=timeline.events.find(e=>e.visibleLogEntries.at(-1)?.type==='robber:steal');
    expect(steal).toBeTruthy();
    const row=steal.visibleLogEntries.at(-1);
    const bystander=saved.players.find(p=>p!==row.actorId&&p!==row.data.victimId);
    const publicProps=buildReplayGameScreenProps({event:steal,perspectiveId:bystander,revealAllHands:false});
    expect(publicProps.replayLogEntries.at(-1).data.resource).toBeUndefined();
    const involved=buildReplayGameScreenProps({event:steal,perspectiveId:row.actorId});
    expect(involved.replayLogEntries.at(-1).data.resource).toBe(row.data.resource);
    expect(publicProps.credentials).toBeNull();
    expect(publicProps.moves.rollDice()).toBeUndefined();
    const purchase = timeline.events.find(e => e.logEntry?.type === 'dev:buy');
    const otherSeat = saved.players.find(p => p !== purchase.logEntry.actorId);
    const revealedPurchase = buildReplayGameScreenProps({event:purchase,perspectiveId:otherSeat});
    expect(revealedPurchase.replayLogEntries.find(row=>row.id===purchase.logEntry.id).data.cardType).toBe('victoryPoint');
    const hiddenPurchase = buildReplayGameScreenProps({event:purchase,perspectiveId:otherSeat,revealAllHands:false});
    expect(hiddenPurchase.replayLogEntries.find(row=>row.id===purchase.logEntry.id).data.cardType).toBeUndefined();
    expect(timeline.logEventIndexByKey[String(row.id)]).toBe(steal.eventIndex);
    const last=timeline.events.at(-1);
    expect(last.state.G.core.playerStateById['1'].victoryPoints).toBe(10);
    expect(first.visibleLogEntries.some(r=>r.type==='game:over')).toBe(false);
  });
  it('keeps the summary actor on the primary action while highlighting its last consequence',()=>{
    const payload=open(saved);
    const timeline=buildReplayTimeline({frames:payload.frames,participants:payload.replay.participants});
    const roll=timeline.events.find(e=>{
      const rows=e.visibleLogEntries.filter(r=>r.actionIndex===15);
      return rows[0]?.type==='roll' && rows.at(-1)?.actorId!==rows[0].actorId;
    });
    expect(roll).toBeTruthy();
    expect(roll.label).toBe('Player 2 rolled 5');
    expect(roll.logEntry.actorId).toBe('2');
    expect(roll.logEntry.type).toBe('roll');
    expect(roll.logEntryKey).toBe(String(roll.visibleLogEntries.at(-1).id));
  });
  it('rejects board connections which cannot be drawn as tile boundaries',()=>{
    const prefix=structuredClone({...saved,coverage:'prefix',result:null,actions:[]});
    const vertices=prefix.board.tiles[0].vertices;
    prefix.board.edges.zz99w=[vertices[0],vertices[3]];
    expect(()=>open(prefix)).toThrow(/drawable edge/);
  });
  it('keeps known prefixes incomplete and rejects unsupported records before mounting',()=>{
    const prefix={...saved,coverage:'prefix',result:null,actions:saved.actions.slice(0,12)};
    const payload=open(prefix);
    expect(payload.replay.isComplete).toBe(false);
    expect(payload.frames.at(-1).state.G.core.gameOver).toBeNull();
    expect(()=>open({...prefix,actions:['BR']})).toThrow();
    expect(()=>open({...prefix,rules:'unknown'})).toThrow();
  });
});

it('keeps the analysed duel transcript on the same turn as the replay through victory', () => {
  const { frames } = buildNotationReplayFile(duel.record);
  const timeline = buildReplayTimeline({ frames });
  const final = timeline.events.at(-1);
  const entries = final.visibleLogEntries;
  expect(entries.find(row => row.type === 'build:road').phase).toBe('placement');
  const lastPlacement = timeline.events.find(event => event.logEntry?.type === 'build:road' && event.turn === 1);
  expect(lastPlacement.logEntryKey).toBe(String(lastPlacement.logEntry.id));
  expect(timeline.logEventIndexByKey[lastPlacement.logEntryKey]).toBe(lastPlacement.eventIndex);
  expect(entries.find(row => row.type === 'roll')).toMatchObject({ phase: 'main', turn: 1 });
  expect(entries.find(row => row.type === 'turn:end' && row.phase === 'main').turn).toBe(1);
  expect(entries.at(-1)).toMatchObject({ type: 'game:over', phase: 'main', turn: final.displayTurn });
  const tail = groupGameLogRows(buildGameLogRows(entries), { entries, currentTurn: final.turn })
    .filter(row => row.turnNumber != null).map(row => row.turnNumber);
  expect(tail.slice(-7)).toEqual([54, 55, 56, 57, 58, 59, 59]);
  expect(timeline.logEventIndexByKey[entries.at(-1).id]).toBe(final.eventIndex);
});
