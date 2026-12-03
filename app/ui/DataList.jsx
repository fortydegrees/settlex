import React from "react";
import Link from "next/link";
import { cn } from "./cn";
import { Button } from "./Button";
import { AutoLoadTrigger } from "./AutoLoadTrigger";
import { describeListProgress, groupRows, resolveColumns, skeletonWidth } from "./pageKit";

const cellValue = (column, row) => (column.render ? column.render(row) : row[column.key]);

function MetaLine({ columns, row }) {
  const values = columns
    .map((column) => ({ key: column.key, value: column.metaRender ? column.metaRender(row) : cellValue(column, row) }))
    .filter(({ value }) => value !== null && value !== undefined && value !== "");
  if (values.length === 0) return null;
  // Separators are drawn by CSS before every item and clipped at the start of
  // each line, so a caption that wraps never begins a line with "·".
  return (
    <span className="settlehex-ui-data-meta mt-ui-0.5 block sm:hidden min-w-0 type-caption text-ink-secondary">
      <span className="settlehex-ui-data-meta-items">
        {values.map(({ key, value }) => (
          <span key={key} className="settlehex-ui-data-meta-item">
            {value}
          </span>
        ))}
      </span>
    </span>
  );
}

// The row's link or action, stretched over the whole row. It wraps the
// primary cell's content by default (its name comes from that content). With
// a `label` it is an empty target beside the content instead, so the primary
// cell can hold links of its own (an opponent's profile, say).
function RowTarget({ href, onActivate, label, children }) {
  const beside = label !== undefined;
  const content = beside ? null : children;
  if (href) {
    return (
      <Link href={href} aria-label={beside ? label : undefined} className="settlehex-ui-data-target">
        {content}
      </Link>
    );
  }
  if (onActivate) {
    return (
      <button type="button" aria-label={beside ? label : undefined} className="settlehex-ui-data-target" onClick={onActivate}>
        {content}
      </button>
    );
  }
  return content;
}

// Rows of records for history, lobby lists and leaderboards. ARIA table
// semantics on a CSS grid, so whole rows can be real links (open in a new tab,
// keyboard focus) while columns stay aligned. Rows share the transcript-row
// family: white wash on hover, quiet `current` wash for "you"/"this one".
// `rowLabel` names the row link and moves it beside the primary content, so
// that content may contain its own links. A primary column's `lead(row)`
// (an avatar) sits before its content, so the phone caption line starts
// under the name rather than under the avatar. `currentTag` ("You") is a
// solid tag beside the current row's primary content, on top of its wash. `groupBy` (rows already sorted)
// adds a heading row per run of rows, labelled by `groupLabel(key, rows)`.
export function DataList({
  label,
  columns,
  rows = [],
  rowKey = (row) => row.id,
  rowHref,
  rowLabel,
  onRowActivate,
  groupBy,
  groupLabel = (key) => key,
  currentKey,
  currentTag = null,
  loading = false,
  skeletonRows = 5,
  empty = null,
  className = "",
}) {
  const layout = resolveColumns(columns);
  const metaColumns = layout.columns.filter((column) => column.phone === "meta");
  const gridStyle = {
    "--data-list-columns": layout.template,
    "--data-list-columns-phone": layout.phoneTemplate,
  };

  if (!loading && rows.length === 0) return empty;

  return (
    <div
      role="table"
      aria-label={label}
      aria-busy={loading || undefined}
      className={cn("settlehex-ui-data-list grid min-w-0", className)}
      style={gridStyle}
    >
      <div role="rowgroup">
        <div role="row" className="settlehex-ui-data-head">
          {layout.columns.map((column) => (
            <span
              key={column.key}
              role="columnheader"
              data-phone={column.phone}
              data-align={column.align}
              className="settlehex-ui-data-cell type-caption text-ink-secondary"
            >
              {column.header}
            </span>
          ))}
        </div>
      </div>
      {loading ? (
        <div aria-hidden="true">
          {Array.from({ length: skeletonRows }, (_, rowIndex) => (
            <div key={rowIndex} className="settlehex-ui-data-row" data-skeleton="true">
              {layout.columns.map((column, columnIndex) => (
                <span key={column.key} data-phone={column.phone} data-align={column.align} className="settlehex-ui-data-cell">
                  <span
                    className="settlehex-ui-skeleton block h-ui-3 rounded-pill"
                    style={{ width: skeletonWidth(rowIndex, columnIndex, column) }}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : (
        groupRows(rows, groupBy).map((group, groupIndex) => (
          <div key={group.key ?? groupIndex} role="rowgroup">
            {group.key !== null ? (
              <div role="row" className="settlehex-ui-data-group">
                <span role="cell" aria-colspan={layout.columns.length} className="type-label text-ink-secondary">
                  {groupLabel(group.key, group.rows)}
                </span>
              </div>
            ) : null}
            {group.rows.map((row) => {
              const key = rowKey(row);
              const href = rowHref?.(row) ?? null;
              const activate = !href && onRowActivate ? () => onRowActivate(row) : null;
              const current = currentKey !== undefined && currentKey !== null && key === currentKey;
              const targetLabel = rowLabel && (href || activate) ? rowLabel(row) : undefined;
              return (
                <div
                  key={key}
                  role="row"
                  aria-current={current || undefined}
                  data-current={current ? "true" : undefined}
                  data-interactive={href || activate ? "true" : undefined}
                  className="settlehex-ui-data-row"
                >
                  {layout.columns.map((column) => (
                    <span
                      key={column.key}
                      role="cell"
                      data-phone={column.phone}
                      data-align={column.align}
                      data-numeric={column.numeric || undefined}
                      className={cn(
                        "settlehex-ui-data-cell type-body-small",
                        column.isPrimary ? "text-ink-primary" : "text-ink-secondary"
                      )}
                    >
                      {column.isPrimary ? (
                        <>
                          {targetLabel !== undefined ? (
                            <RowTarget href={href} onActivate={activate} label={targetLabel} />
                          ) : null}
                          <span className="flex min-w-0 items-center gap-ui-3">
                            {column.lead ? column.lead(row) : null}
                            <span className="flex min-w-0 flex-col">
                              {targetLabel !== undefined ? (
                                cellValue(column, row)
                              ) : (
                                <RowTarget href={href} onActivate={activate}>
                                  {cellValue(column, row)}
                                </RowTarget>
                              )}
                              {metaColumns.length > 0 ? <MetaLine columns={metaColumns} row={row} /> : null}
                            </span>
                            {current && currentTag ? (
                              <span className="settlehex-ui-data-current-tag shrink-0 rounded-pill px-ui-2 py-ui-0.5 type-caption">
                                {currentTag}
                              </span>
                            ) : null}
                          </span>
                        </>
                      ) : (
                        cellValue(column, row)
                      )}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        ))
      )}
      {loading ? <span className="sr-only">Loading…</span> : null}
    </div>
  );
}

// Footer for a paged list: progress copy plus a solid "Load more" that waits
// in place. Appended rows stay still (bulk loads do not Arrive). With `error`
// the button retries and the message sits beside it. `autoLoad` also loads
// the next page as the footer scrolls near; it pauses on error until Try again.
export function LoadMore({ shown, total, hasMore, pending = false, error = "", onLoadMore, autoLoad = false }) {
  const { text, canLoadMore } = describeListProgress({ shown, total, hasMore });
  if (!text && !canLoadMore) return null;
  return (
    <>
      {autoLoad && canLoadMore ? (
        <AutoLoadTrigger armed={!pending && !error} shown={shown} onLoadMore={onLoadMore} />
      ) : null}
      <div className="flex flex-col items-center gap-ui-2 px-ui-2 pb-ui-2 pt-ui-3 sm:flex-row sm:justify-between sm:px-ui-3">
        <p className="type-caption text-ink-secondary" aria-live="polite">
          {text}
        </p>
        {canLoadMore ? (
          <div className="flex w-full flex-col items-center gap-ui-2 sm:w-auto sm:flex-row">
            {error ? (
              <p role="alert" className="type-caption text-ink-danger">
                {error}
              </p>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              pending={pending}
              pendingLabel="Loading…"
              onClick={onLoadMore}
            >
              {error ? "Try again" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
