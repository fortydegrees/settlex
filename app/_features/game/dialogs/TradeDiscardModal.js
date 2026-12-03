/* eslint-disable @next/next/no-img-element */
import React, { useState, useMemo } from "react";
import { Dialog } from "../../../ui/Dialog";
import { Button } from "../../../ui/Button";
import { ToggleButton } from "../../../ui/ToggleButton";
import { AnimatedCount } from "../cards/AnimatedCount";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "../hud/resourceActionSelection";
import { getYearOfPlentyResourceCount } from "@settlehex/game-core";
import {
  getClassicResourceIconPath,
  getResourceIconPath,
  handleThemeImageError,
} from "../../theme/themes";

const TradeDiscardForm = ({
  mode, // 'discard' | 'dev-yop' | 'dev-monopoly'
  player, // The current player object (with resources)
  onConfirm, 
  onCancel,
  requiredDiscardCount, // For discard mode: how many cards MUST be discarded
  G, // Bank stock and rules for Year of Plenty
  themeId,
}) => {
  // State for tracking selected resources
  // Format: { [ResourceType]: number }
  const [selected, setSelected] = useState({});

  const isDiscard = mode === "discard";
  const isDevYop = mode === "dev-yop";
  const isDevMonopoly = mode === "dev-monopoly";
  const isDevMode = isDevYop || isDevMonopoly;
  const devMaxSelections = isDevYop
    ? (G?.core ? getYearOfPlentyResourceCount(G.core) : 2)
    : isDevMonopoly ? 1 : 0;

  const playerResourceCounts = useMemo(() => countActionResources(player.resources), [player.resources]);
  const bankResourceCounts = useMemo(
    () => countActionResources(G?.core?.bank?.resources ?? []),
    [G?.core?.bank?.resources]
  );
  const bankFinite = !!G?.core?.ruleset?.bank?.finite;
  const showYearOfPlentyBankCounts =
    G?.gameSettings?.showYearOfPlentyBankCounts === true;

  // Derived totals
  const totalSelected = Object.values(selected).reduce((a, b) => a + b, 0);
  const selectedGiveResources = Object.entries(selected).flatMap(([res, count]) =>
    Array.from({ length: count }, () => res)
  );

  // Handlers for +/- buttons
  const increment = (resource, maxAvailable) => {
    const current = selected[resource] || 0;

    if (isDevMonopoly) {
      setSelected((prev) => (prev[resource] ? {} : { [resource]: 1 }));
      return;
    }

    if (isDevYop && totalSelected >= devMaxSelections) return;

    if (current < maxAvailable) {
      if (isDiscard && totalSelected >= requiredDiscardCount) return;
      setSelected({ ...selected, [resource]: current + 1 });
    }
  };

  const decrement = (resource) => {
    const current = selected[resource] || 0;
    if (current > 0) {
      setSelected({ ...selected, [resource]: current - 1 });
    }
  };

  const canConfirm = useMemo(() => {
    if (isDiscard) {
      return totalSelected === requiredDiscardCount &&
        Object.entries(selected).every(([resource, n]) => n <= (playerResourceCounts[resource] ?? 0));
    }
    const bankHasSelection = !bankFinite ||
      Object.entries(selected).every(([resource, n]) => n <= (bankResourceCounts[resource] ?? 0));
    if (isDevYop) {
      return bankHasSelection && totalSelected === devMaxSelections;
    }
    if (isDevMonopoly) {
      return totalSelected === devMaxSelections;
    }
    return false;
  }, [
    isDiscard,
    isDevYop,
    isDevMonopoly,
    totalSelected,
    requiredDiscardCount,
    devMaxSelections,
    selected,
    playerResourceCounts,
    bankFinite,
    bankResourceCounts,
  ]);

  const handleConfirm = () => {
    if (isDiscard) {
      onConfirm(selectedGiveResources);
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
          {isDiscard && (
            <div className="settlehex-ui-inset p-ui-4">
              <h3 className="type-section mb-ui-2 text-ink-primary">
                Select Cards to Discard
              </h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-ui-2">
                {STANDARD_RESOURCES.map((res) => {
                  const count = playerResourceCounts[res] || 0;
                  const selectedCount = selected[res] || 0;
                  const available = count; // Start with total owned


                  return (
                    <div
                      key={res}
                      className="flex flex-col items-center"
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
                          className="settlehex-ui-choice settlehex-ui-focus !min-h-0 !min-w-0 h-8 w-8 rounded-pill flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-danger disabled:opacity-30"
                          disabled={selectedCount === 0}
                        >
                          -
                        </button>
                        <span className="w-4 text-center type-label text-ink-primary">
                          <AnimatedCount value={selectedCount} />
                        </span>
                        <button
                          onClick={() => increment(res, available)}
                          aria-label={`Increase give ${res}`}
                          className="settlehex-ui-choice settlehex-ui-focus !min-h-0 !min-w-0 h-8 w-8 rounded-pill flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-primary disabled:opacity-30"
                          disabled={
                            selectedCount >= available ||
                            totalSelected >= requiredDiscardCount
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
                          className="settlehex-ui-choice settlehex-ui-focus !min-h-0 !min-w-0 h-8 w-8 rounded-pill flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-danger disabled:opacity-30"
                          disabled={selectedCount === 0}
                        >
                          -
                        </button>
                        <span className="w-4 text-center type-label text-ink-primary">
                          <AnimatedCount value={selectedCount} />
                        </span>
                        <button
                          onClick={() => increment(res, available)}
                          aria-label={`Increase selection ${res}`}
                          className="settlehex-ui-choice settlehex-ui-focus !min-h-0 !min-w-0 h-8 w-8 rounded-pill flex items-center justify-center type-action-small text-ink-secondary hover:text-ink-primary disabled:opacity-30"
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
                    // Select: the shared toggle, so the choice reads like every other picker.
                    <ToggleButton
                      key={res}
                      pressed={isSelected}
                      onPressedChange={() => increment(res, 1)}
                      aria-label={`Claim ${res}`}
                      className="flex flex-col items-center p-ui-2 rounded-small"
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
                    </ToggleButton>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUMMARY / STATUS */}
          {isDiscard && (
            <div className="text-center type-body-small text-ink-secondary">
              Selected: <span className={totalSelected === requiredDiscardCount ? "text-ink-positive type-action-small" : "text-ink-danger type-action-small"}><AnimatedCount value={totalSelected} /></span> / {requiredDiscardCount}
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
                <AnimatedCount value={totalSelected} />
              </span>{" "}
              / {devMaxSelections}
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
            {isDiscard ? "Discard" : isDevMonopoly ? "Claim" : "Confirm"}
          </Button>
        </div>
    </div>
  );
};

export function TradeDiscardModal({ open = true, mode, ...props }) {
  const title = mode === "discard" ? `Discard ${props.requiredDiscardCount} Cards`
    : mode === "dev-yop" ? "Year of Plenty" : "Select a Resource to Claim";
  return <Dialog open={open} title={title} titleClassName="type-title text-center text-ink-primary"
    dismissible={false} maxWidthClassName="max-w-[520px]">
    <TradeDiscardForm key={`${mode}:${props.player.id}:${props.requiredDiscardCount ?? ""}`}
      {...props} mode={mode} />
  </Dialog>;
}
