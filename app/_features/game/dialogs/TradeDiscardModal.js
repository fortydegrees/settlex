/* eslint-disable @next/next/no-img-element */
import React, { useState, useMemo } from "react";
import { Dialog } from "../../../ui/Dialog";
import { Button } from "../../../ui/Button";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources, reconcileResourceSelection } from "../hud/resourceActionSelection";
import {
  bestTradeRate,
  getMaritimeTradeReceiveCount,
  getYearOfPlentyResourceCount,
} from "@settlehex/game-core";
import {
  getClassicResourceIconPath,
  getResourceIconPath,
  handleThemeImageError,
} from "../../theme/themes";

const TradeDiscardForm = ({
  mode, // 'discard' | 'trade' | 'dev-yop' | 'dev-monopoly'
  player, // The current player object (with resources)
  onConfirm, 
  onCancel,
  requiredDiscardCount, // For discard mode: how many cards MUST be discarded
  discardDraft,
  G, // Need access to G and topology for trade rates
  tradePresetResource,
  themeId,
}) => {
  // State for tracking selected resources
  // Format: { [ResourceType]: number }
  const [formSelection, setSelected] = useState(() => {
    if (mode !== "trade" || !tradePresetResource || !G?.core || !G.coreTopology) return {};
    const rate = bestTradeRate(G.core, G.coreTopology, player.id, tradePresetResource);
    return rate > 0 ? { [tradePresetResource]: rate } : {};
  });
  const [selectedReceive, setSelectedReceive] = useState({});

  const isDiscard = mode === "discard";
  const isTrade = mode === "trade";
  const isDevYop = mode === "dev-yop";
  const isDevMonopoly = mode === "dev-monopoly";
  const isDevMode = isDevYop || isDevMonopoly;
  const devMaxSelections = isDevYop
    ? (G?.core ? getYearOfPlentyResourceCount(G.core) : 2)
    : isDevMonopoly ? 1 : 0;

  const playerResourceCounts = useMemo(() => countActionResources(player.resources), [player.resources]);
  const discardCards = discardDraft
    ? reconcileResourceSelection(discardDraft.cards, playerResourceCounts, requiredDiscardCount)
    : null;
  const selected = discardCards ? countActionResources(discardCards) : formSelection;
  const bankResourceCounts = useMemo(
    () => countActionResources(G?.core?.bank?.resources ?? []),
    [G?.core?.bank?.resources]
  );
  const bankFinite = !!G?.core?.ruleset?.bank?.finite;
  const showYearOfPlentyBankCounts =
    G?.gameSettings?.showYearOfPlentyBankCounts === true;

  // Derived totals
  const totalSelected = Object.values(selected).reduce((a, b) => a + b, 0);
  const totalSelectedReceive = Object.values(selectedReceive).reduce(
    (a, b) => a + b,
    0
  );

  const getTradeRate = (resource) => {
    if (!G || !G.core || !G.coreTopology) return 4;
    return bestTradeRate(G.core, G.coreTopology, player.id, resource);
  };

  const selectedGiveResources = Object.entries(selected).flatMap(([res, count]) =>
    Array.from({ length: count }, () => res)
  );

  const tradeReceiveCountResult = useMemo(() => {
    if (!isTrade || !G?.core || !G?.coreTopology) {
      return { ok: true, count: 0 };
    }

    return getMaritimeTradeReceiveCount(
      G.core,
      G.coreTopology,
      player.id,
      selectedGiveResources
    );
  }, [isTrade, G, player.id, selectedGiveResources]);

  const tradeReceiveCapacity = tradeReceiveCountResult.ok
    ? tradeReceiveCountResult.count
    : 0;

  // Determine current trade rate for selected giving resource
  const selectedGiveTypes = isTrade
    ? Object.keys(selected).filter((r) => selected[r] > 0)
    : [];
  const givingResource = selectedGiveTypes.length === 1 ? selectedGiveTypes[0] : null;
  
  const currentTradeRate =
    isTrade && givingResource ? getTradeRate(givingResource) : 0;

  // Handlers for +/- buttons
  const increment = (resource, maxAvailable, side = "give") => {
    if (isTrade && side === "receive") {
      const current = selectedReceive[resource] || 0;
      if (
        totalSelectedReceive >= tradeReceiveCapacity ||
        current >= maxAvailable
      ) {
        return;
      }
      setSelectedReceive({ ...selectedReceive, [resource]: current + 1 });
      return;
    }

    const current = selected[resource] || 0;

    if (isDevMonopoly) {
      setSelected((prev) => (prev[resource] ? {} : { [resource]: 1 }));
      return;
    }

    if (isDevYop && totalSelected >= devMaxSelections) return;

    if (isTrade) {
      const rate = getTradeRate(resource);
      if (current + rate <= maxAvailable) {
        setSelected({ ...selected, [resource]: current + rate });
      }
      return;
    }

    if (current < maxAvailable) {
      if (isDiscard && totalSelected >= requiredDiscardCount) return;
      if (discardCards) discardDraft.update([...discardCards, resource]);
      else setSelected({ ...selected, [resource]: current + 1 });
    }
  };

  const decrement = (resource, side = "give") => {
    if (isTrade && side === "receive") {
      const current = selectedReceive[resource] || 0;
      if (current > 0) {
        setSelectedReceive({ ...selectedReceive, [resource]: current - 1 });
      }
      return;
    }

    const current = selected[resource] || 0;
    if (current > 0) {
      if (isTrade) {
        const rate = getTradeRate(resource);
        setSelected({ ...selected, [resource]: Math.max(0, current - rate) });
        return;
      }
      if (discardCards) {
        const index = discardCards.lastIndexOf(resource);
        discardDraft.update(discardCards.filter((_, i) => i !== index));
      } else setSelected({ ...selected, [resource]: current - 1 });
    }
  };

  const canConfirm = useMemo(() => {
    if (isDiscard) {
      return totalSelected === requiredDiscardCount &&
        Object.entries(selected).every(([resource, n]) => n <= (playerResourceCounts[resource] ?? 0));
    }
    const bankSelection = isTrade ? selectedReceive : selected;
    const bankHasSelection = !bankFinite ||
      Object.entries(bankSelection).every(([resource, n]) => n <= (bankResourceCounts[resource] ?? 0));
    if (isTrade) {
      return (
        tradeReceiveCountResult.ok &&
        bankHasSelection &&
        tradeReceiveCapacity > 0 &&
        totalSelectedReceive === tradeReceiveCapacity
      );
    }
    if (isDevYop) {
      return bankHasSelection && totalSelected === devMaxSelections;
    }
    if (isDevMonopoly) {
      return totalSelected === devMaxSelections;
    }
    return false;
  }, [
    isDiscard,
    isTrade,
    isDevYop,
    isDevMonopoly,
    totalSelected,
    requiredDiscardCount,
    tradeReceiveCapacity,
    tradeReceiveCountResult,
    totalSelectedReceive,
    devMaxSelections,
    selected,
    selectedReceive,
    playerResourceCounts,
    bankFinite,
    bankResourceCounts,
  ]);

  const handleConfirm = () => {
    if (isDiscard) {
      onConfirm(discardCards ?? selectedGiveResources);
    } else if (isTrade) {
      const selectedReceiveResources = [];
      Object.entries(selectedReceive).forEach(([res, count]) => {
        for (let i = 0; i < count; i++) selectedReceiveResources.push(res);
      });
      onConfirm({ give: selectedGiveResources, receive: selectedReceiveResources });
    } else if (isDevYop) {
      onConfirm(selectedGiveResources);
    } else if (isDevMonopoly) {
      onConfirm(selectedGiveResources[0]);
    }
  };

  return (
    <div className="flex flex-col gap-ui-4">
        {/* Content */}
        <div className="flex flex-col gap-ui-4">
          
          {/* GIVE SECTION */}
          {(isDiscard || isTrade) && (
            <div
              className={`settlehex-ui-inset p-ui-4 ${
                isTrade ? "order-2" : ""
              }`}
            >
              <h3 className="type-section mb-ui-2 text-ink-primary">
                {isDiscard
                  ? "Select Cards to Discard"
                  : `Give ${
                      givingResource && currentTradeRate
                        ? `(${currentTradeRate}:1)`
                        : ""
                    }`}
              </h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-ui-2">
                {STANDARD_RESOURCES.map((res) => {
                  const count = playerResourceCounts[res] || 0;
                  const selectedCount = selected[res] || 0;
                  const available = count; // Start with total owned

                  // Gray out logic for Trade
                  let isDisabled = false;
                  if (isTrade) {
                    let rate = getTradeRate(res);
                    if (available < rate) isDisabled = true;
                  }

                  return (
                    <div
                      key={res}
                      className={`flex flex-col items-center ${
                        isDisabled ? "opacity-40 grayscale" : ""
                      }`}
                    >
                      <div className="relative mb-ui-1">
                        <img
                          src={getResourceIconPath(themeId, res)}
                          alt={res}
                          className="h-10 w-10 drop-shadow-md"
                          draggable={false}
                          onError={(event) =>
                            handleThemeImageError(
                              event,
                              getClassicResourceIconPath(res)
                            )
                          }
                        />
                        <span className="absolute -top-ui-2 -right-ui-2 bg-surface-selected text-ink-primary type-caption rounded-pill h-5 min-w-5 px-ui-0.5 flex items-center justify-center">
                          {available}
                        </span>
                      </div>

                      <div className="settlehex-ui-inset flex items-center gap-ui-1 rounded-pill px-ui-1">
                        <button
                          onClick={() => decrement(res)}
                          aria-label={`Decrease give ${res}`}
                          className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-danger disabled:opacity-30"
                          disabled={selectedCount === 0}
                        >
                          -
                        </button>
                        <span className="w-4 text-center type-label text-ink-primary">
                          {selectedCount}
                        </span>
                        <button
                          onClick={() => increment(res, available)}
                          aria-label={`Increase give ${res}`}
                          className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-primary disabled:opacity-30"
                          disabled={
                            (isTrade
                              ? selectedCount + getTradeRate(res) > available
                              : selectedCount >= available) ||
                            (isDiscard &&
                              totalSelected >= requiredDiscardCount) ||
                            isDisabled
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* RECEIVE SECTION (Trade Only) */}
          {isTrade && (
            <div className="settlehex-ui-inset p-ui-4 order-1">
              <h3 className="type-section mb-ui-2 text-ink-primary">Receive</h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-ui-2">
                {STANDARD_RESOURCES.map((res) => {
                    const available = bankFinite
                      ? bankResourceCounts[res] || 0
                      : tradeReceiveCapacity;
                    const selectedCount = selectedReceive[res] || 0;
                    const isDisabled =
                      available === 0 || !tradeReceiveCountResult.ok;

                    return (
                      <div
                        key={res}
                        className={`flex flex-col items-center ${
                          isDisabled ? "opacity-40 grayscale" : ""
                        }`}
                      >
                        <div className="relative mb-ui-1">
                          <img
                            src={getResourceIconPath(themeId, res)}
                            alt={res}
                            className="h-10 w-10 drop-shadow-md"
                            draggable={false}
                            onError={(event) =>
                              handleThemeImageError(
                                event,
                                getClassicResourceIconPath(res)
                              )
                            }
                          />
                          {bankFinite && (
                            <span className="absolute -top-ui-2 -right-ui-2 bg-surface-selected text-ink-primary type-caption rounded-pill h-5 min-w-5 px-ui-0.5 flex items-center justify-center">
                              {available}
                            </span>
                          )}
                        </div>

                        <div className="settlehex-ui-inset flex items-center gap-ui-1 rounded-pill px-ui-1">
                          <button
                            onClick={() => decrement(res, "receive")}
                            aria-label={`Decrease receive ${res}`}
                            className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-danger disabled:opacity-30"
                            disabled={selectedCount === 0}
                          >
                            -
                          </button>
                          <span className="w-4 text-center type-label text-ink-primary">
                            {selectedCount}
                          </span>
                          <button
                            onClick={() => increment(res, available, "receive")}
                            aria-label={`Increase receive ${res}`}
                            className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-primary disabled:opacity-30"
                            disabled={
                              totalSelectedReceive >= tradeReceiveCapacity ||
                              selectedCount >= available ||
                              isDisabled
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                })}
              </div>
            </div>
          )}

          {/* DEV CARD SELECT SECTION */}
          {isDevYop && (
            <div className="settlehex-ui-inset p-ui-4">
              <h3 className="type-section mb-ui-2 text-ink-primary">
                {devMaxSelections === 0 ? "The bank is empty" :
                  devMaxSelections === 1 ? "Select one resource" : "Select two resources"}
              </h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-ui-2">
                {STANDARD_RESOURCES.map((res) => {
                  const selectedCount = selected[res] || 0;
                  const available = isDevYop
                    ? bankFinite
                      ? bankResourceCounts[res] || 0
                      : devMaxSelections
                    : devMaxSelections;
                  const isDisabled = isDevYop && bankFinite && available === 0;
                  const disableIncrement = isDevYop
                    ? totalSelected >= devMaxSelections ||
                      selectedCount >= available
                    : selectedCount >= devMaxSelections;

                  return (
                    <div
                      key={res}
                      className={`flex flex-col items-center ${
                        isDisabled ? "opacity-40 grayscale" : ""
                      }`}
                    >
                      <div className="relative mb-ui-1">
                        <img
                          src={getResourceIconPath(themeId, res)}
                          alt={res}
                          className="h-10 w-10 drop-shadow-md"
                          draggable={false}
                          onError={(event) =>
                            handleThemeImageError(
                              event,
                              getClassicResourceIconPath(res)
                            )
                          }
                        />
                        {isDevYop && bankFinite && showYearOfPlentyBankCounts && (
                          <span className="absolute -top-ui-2 -right-ui-2 bg-surface-selected text-ink-primary type-caption rounded-pill h-5 min-w-5 px-ui-0.5 flex items-center justify-center">
                            {available}
                          </span>
                        )}
                      </div>

                      <div className="settlehex-ui-inset flex items-center gap-ui-1 rounded-pill px-ui-1">
                        <button
                          onClick={() => decrement(res)}
                          aria-label={`Decrease selection ${res}`}
                          className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-danger disabled:opacity-30"
                          disabled={selectedCount === 0}
                        >
                          -
                        </button>
                        <span className="w-4 text-center type-label text-ink-primary">
                          {selectedCount}
                        </span>
                        <button
                          onClick={() => increment(res, available)}
                          aria-label={`Increase selection ${res}`}
                          className="settlehex-ui-focus w-6 h-6 flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-primary disabled:opacity-30"
                          disabled={disableIncrement || isDisabled}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {isDevMonopoly && (
            <div className="settlehex-ui-inset p-ui-4">
              <h3 className="type-section mb-ui-2 text-ink-primary">
                Select a Resource
              </h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-ui-2">
                {STANDARD_RESOURCES.map((res) => {
                  const isSelected = (selected[res] || 0) > 0;

                  return (
                    <button
                      key={res}
                      onClick={() => increment(res, 1)}
                      aria-label={`Claim ${res}`}
                      className={`settlehex-ui-focus flex flex-col items-center p-ui-2 rounded-small transition-all ${
                        isSelected
                          ? "bg-surface-positive ring-2 ring-ink-positive shadow-sm scale-105"
                          : "hover:bg-surface-hover"
                      }`}
                    >
                      <img
                        src={getResourceIconPath(themeId, res)}
                        alt={res}
                        className="h-8 w-8 drop-shadow-md"
                        draggable={false}
                        onError={(event) =>
                          handleThemeImageError(
                            event,
                            getClassicResourceIconPath(res)
                          )
                        }
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUMMARY / STATUS */}
          {isDiscard && (
            <div className="text-center type-body-small text-ink-secondary">
              Selected: <span className={totalSelected === requiredDiscardCount ? "text-ink-positive type-action-small" : "text-ink-danger type-action-small"}>{totalSelected}</span> / {requiredDiscardCount}
            </div>
          )}
          {isDevMode && (
            <div className="text-center type-body-small text-ink-secondary">
              Selected:{" "}
              <span
                className={
                  totalSelected === devMaxSelections
                    ? "text-ink-positive type-action-small"
                    : "text-ink-danger type-action-small"
                }
              >
                {totalSelected}
              </span>{" "}
              / {devMaxSelections}
            </div>
          )}
          {isTrade && (
            <div className="text-center type-body-small text-ink-secondary">
              {tradeReceiveCountResult.ok ? (
                <>
                  Receive:{" "}
                  <span
                    className={
                      totalSelectedReceive === tradeReceiveCapacity &&
                      tradeReceiveCapacity > 0
                        ? "text-ink-positive type-action-small"
                        : "text-ink-danger type-action-small"
                    }
                  >
                    {totalSelectedReceive}
                  </span>{" "}
                  / {tradeReceiveCapacity}
                </>
              ) : (
                <span className="text-ink-danger">
                  Offer must fill complete trade chunks.
                </span>
              )}
            </div>
          )}

        </div>

        {/* Footer Buttons */}
        <div className="flex justify-end gap-ui-3 mt-ui-2">
          {onCancel && (
            <Button variant="secondary" size="sm"
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          
          <Button variant="primary" size="sm"
            onClick={handleConfirm}
            disabled={!canConfirm}
          >
            {isDiscard
              ? "Discard"
              : isTrade
                ? "Trade"
                : isDevMonopoly
                  ? "Claim"
                  : "Confirm"}
          </Button>
        </div>
    </div>
  );
};

export function TradeDiscardModal({ open = true, mode, ...props }) {
  const title = mode === "discard" ? `Discard ${props.requiredDiscardCount} Cards`
    : mode === "trade" ? "Maritime Trade"
    : mode === "dev-yop" ? "Year of Plenty" : "Select a Resource to Claim";
  return <Dialog open={open} title={title} titleClassName="type-title text-center text-ink-primary"
    dismissible={false} maxWidthClassName="max-w-[520px]">
    <TradeDiscardForm key={`${mode}:${props.player.id}:${props.tradePresetResource ?? ""}:${props.requiredDiscardCount ?? ""}`}
      {...props} mode={mode} />
  </Dialog>;
}
