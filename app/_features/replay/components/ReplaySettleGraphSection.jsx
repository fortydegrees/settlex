"use client";

import React from "react";
import { getPlayerNameHex } from "../../theme/playerColors";
import { SelectableRow } from "../../../ui/SelectableRow";
import { Switch } from "../../../ui/Switch";

// The replay panel's SettleGraph section: a switch for the board overlay, the
// bot's read of the shown position, its top choices (choosing one picks it out
// on the board) and where the move actually played ranked. The view comes from
// settleGraphAnalysisView.js; without stored analysis the panel never shows it.

const FALLBACK_COLORS = ["#f59e0b", "#3b82f6"];
const percent = (p) => (p >= 0.995 ? "99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

function ReadBar({ read, players }) {
  return (
    <div className="mt-ui-2">
      <div className="flex items-baseline justify-between gap-ui-2">
        <span className="type-caption text-ink-secondary">Bot’s read</span>
        <span className="type-action-small text-ink-primary">{read.text}</span>
      </div>
      <div className="mt-ui-1 flex h-2 overflow-hidden rounded-pill bg-surface-hover" aria-hidden="true">
        {players.map((player, index) => (
          <span key={player.id} className="h-full"
            style={{
              width: `${(read.shares[player.id] ?? 0) * 100}%`,
              "--settlehex-analysis-seat": getPlayerNameHex(player.color) ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length],
              backgroundColor: "var(--settlehex-analysis-seat)",
            }} />
        ))}
      </div>
    </div>
  );
}

export function ReplaySettleGraphSection({ players, view, enabled, onEnabledChange, selectedRank, onSelectRank }) {
  return (
    <section aria-label="SettleGraph analysis" className="mt-ui-3 border-t border-edge-subtle pt-ui-2">
      <Switch checked={enabled} onCheckedChange={onEnabledChange}>SettleGraph analysis</Switch>
      {enabled ? (
        view ? (
          <div data-settlegraph-analysis="true">
            <ReadBar read={view.read} players={players} />
            {view.choices.length ? (
              <>
                <p className="mt-ui-3 type-caption text-ink-secondary">
                  Top choices for {view.seatName ?? "the player to move"}
                </p>
                <div className="mt-ui-1 space-y-ui-0.5">
                  {view.choices.map((choice) => (
                    <SelectableRow key={choice.rank} density="compact"
                      current={selectedRank === choice.rank}
                      onActivate={() => onSelectRank(selectedRank === choice.rank ? null : choice.rank)}
                      className="flex w-full items-center gap-ui-2">
                      <span className="w-4 shrink-0 type-action-small tabular-nums text-ink-muted">{choice.rank}</span>
                      <span className="min-w-0 flex-1 [text-wrap:pretty]">{choice.label}</span>
                      <span className="shrink-0 type-action-small tabular-nums text-ink-primary">{percent(choice.p)}</span>
                    </SelectableRow>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-ui-3 type-caption text-ink-secondary">
                SettleGraph ranks discards a card at a time, so it suggests no whole move here.
              </p>
            )}
            {view.played ? (
              <div className="mt-ui-3 rounded-small bg-surface-inset px-ui-3 py-ui-2" data-analysis-played-summary="true">
                <div className="flex items-baseline justify-between gap-ui-2">
                  <span className="type-caption text-ink-secondary">Played next</span>
                  <span className="type-caption tabular-nums text-ink-secondary">
                    #{view.played.rank} of {view.legal ?? "?"} · {percent(view.played.p)}
                  </span>
                </div>
                <p className="mt-ui-0.5 type-action-small text-ink-primary">
                  {view.played.label ?? "A move outside its top choices"}
                </p>
                <p className="type-caption text-ink-secondary">{view.played.verdict.label}</p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-ui-2 type-caption text-ink-secondary">No player decision at this point.</p>
        )
      ) : null}
    </section>
  );
}
