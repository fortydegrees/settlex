"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon } from "@heroicons/react/20/solid";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { InlineNotice } from "../../ui/InlineNotice";
import { Input } from "../../ui/Input";
import { Select } from "../../ui/Select";
import { ToggleButton } from "../../ui/ToggleButton";
import { PlayerAvatarEmoji } from "./PlayerAvatarEmoji";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";
import { searchEmoji } from "./emojiSearch";

const quickPicks = EMOJI_OPTIONS.map((emoji) => [emoji, emoji]);
const pageSize = 24;

function EmojiGrid({ entries, value, onPick, compact = false }) {
  // One Tab stop, with arrows following the actual number of columns on screen.
  const [cursor, setCursor] = useState(() => Math.max(0, entries.findIndex(([emoji]) => emoji === value)));
  const move = (event, index) => {
    if (!event.key.startsWith("Arrow")) return;
    const grid = event.currentTarget.parentElement;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (!step) return;
    event.preventDefault();
    grid.children[index + step]?.focus();
  };
  return (
    <div className={compact
      ? "grid grid-cols-4 gap-ui-1 min-[480px]:grid-cols-8"
      : "grid grid-cols-5 gap-ui-1 min-[360px]:grid-cols-6 min-[480px]:grid-cols-8"}>
      {entries.map(([emoji, name], index) => (
        <ToggleButton key={emoji} pressed={value === emoji} onPressedChange={() => onPick(emoji)}
          tabIndex={index === cursor ? 0 : -1} onFocus={() => setCursor(index)} onKeyDown={(event) => move(event, index)}
          aria-label={`Emoji ${name}`} title={name} appearance="swatch"
          className="grid h-11 w-full min-w-0 place-items-center overflow-hidden rounded-small">
          <span className="settlehex-ui-emoji-option grid place-items-center" aria-hidden="true"><PlayerAvatarEmoji emoji={emoji} /></span>
        </ToggleButton>
      ))}
    </div>
  );
}

export function EmojiBrowser({ groups, value, onPick, onBack }) {
  const searchRef = useRef(null);
  useEffect(() => {
    // Touch users should be able to browse without the keyboard covering the grid.
    if (window.matchMedia("(pointer: fine)").matches) searchRef.current?.focus();
  }, []);
  const [category, setCategory] = useState(Object.keys(groups)[0]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const matches = searchEmoji(groups, category, query);
  const pages = Math.ceil(matches.length / pageSize);
  const entries = matches.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="grid min-w-0 gap-ui-3">
      <Input ref={searchRef} type="search" aria-label="Search emoji" placeholder="Search or paste an emoji"
        autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (matches.length === 1) onPick(matches[0][0]);
        }} />
      {query.trim() ? (
        <span role="status" className="flex min-h-[3rem] items-center type-label text-ink-secondary">
          {matches.length === 1 ? "1 result" : `${matches.length} results`}
        </span>
      ) : (
        <div className="relative min-w-0">
          <Select className="appearance-none !pr-ui-10" aria-label="Emoji category" value={category}
            onChange={(event) => { setCategory(event.target.value); setPage(0); }}>
            {Object.keys(groups).map((group) => (
              <option key={group} value={group}>{group === "Component" ? "Hair & skin tones" : group}</option>
            ))}
          </Select>
          <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute right-ui-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
        </div>
      )}
      <div className="min-h-[14.75rem] min-[360px]:min-h-[11.75rem] min-[480px]:min-h-[8.75rem]">
        {entries.length ? (
          <EmojiGrid key={JSON.stringify([category, query, page])} entries={entries} value={value} onPick={onPick} />
        ) : <p className="type-body-small text-ink-secondary">Try another name or paste a single emoji.</p>}
      </div>
      <div className="flex items-center gap-ui-1">
        <Button variant="ghost" size="sm" className="mr-auto !px-ui-2" onClick={onBack}>
          <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />Back
        </Button>
        {pages > 1 && (
          <>
            <IconButton aria-label="Previous emoji" disabled={page === 0} onClick={() => setPage(page - 1)}>
              <ChevronLeftIcon aria-hidden="true" />
            </IconButton>
            <span role="status" className="type-caption tabular-nums text-ink-secondary">{page + 1}/{pages}</span>
            <IconButton aria-label="Next emoji" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
              <ChevronRightIcon aria-hidden="true" />
            </IconButton>
          </>
        )}
      </div>
    </div>
  );
}

export function AvatarEmojiPicker({ value, onChange, onBrowse, browseRef }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const browse = async () => {
    setFailed(false);
    setPending(true);
    try {
      const data = await import("./emojiData.json");
      onBrowse(data.default);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <div role="group" aria-label="Emoji" className="grid min-w-0 gap-ui-2">
      <div className="flex items-center justify-between gap-ui-2">
        <span className="type-label text-ink-secondary">Emoji</span>
        <Button ref={browseRef} variant="subtle" size="sm" onClick={browse} pending={pending}
          pendingFocusable pendingLabel="Loading…">
          <MagnifyingGlassIcon className="h-4 w-4" aria-hidden="true" />All emoji
        </Button>
      </div>
      <div>
        <InlineNotice className="pb-ui-2 type-body-small text-ink-danger">
          {failed && "Couldn’t load emoji. Try again."}
        </InlineNotice>
        <EmojiGrid compact entries={quickPicks} value={value} onPick={onChange} />
      </div>
    </div>
  );
}
