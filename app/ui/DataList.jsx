import React from "react";
import Link from "next/link";
import { cn } from "./cn";
import { Button } from "./Button";
import { describeListProgress, resolveColumns, skeletonWidth } from "./pageKit";

const cellValue = (column, row) => (column.render ? column.render(row) : row[column.key]);

function MetaLine({ columns, row }) {
  const values = columns
    .map((column) => ({ key: column.key, value: column.metaRender ? column.metaRender(row) : cellValue(column, row) }))
    .filter(({ value }) => value !== null && value !== undefined && value !== "");
  if (values.length === 0) return null;
  return (
    <span className="settlehex-ui-data-meta mt-ui-0.5 flex sm:hidden min-w-0 flex-wrap gap-x-ui-1.5 type-caption text-ink-secondary">
      {values.map(({ key, value }, index) => (
        <span key={key} className="min-w-0">
          {index > 0 ? <span aria-hidden="true" className="mr-ui-1.5">·</span> : null}
          {value}
        </span>
      ))}
    </span>
  );
}

function RowTarget({ href, onActivate, children }) {
  if (href) {
    return (
      <Link href={href} className="settlehex-ui-data-target">
        {children}
      </Link>
    );
  }
  if (onActivate) {
    return (
      <button type="button" className="settlehex-ui-data-target" onClick={onActivate}>
        {children}
      </button>
    );
  }
  return children;
}

// Rows of records for history, lobby lists and leaderboards. ARIA table
// semantics on a CSS grid, so whole rows can be real links (open in a new tab,
// keyboard focus) while columns stay aligned. Rows share the transcript-row
// family: white wash on hover, quiet `current` wash for "you"/"this one".
export function DataList({
  label,
  columns,
  rows = [],
  rowKey = (row) => row.id,
  rowHref,
  onRowActivate,
  currentKey,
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
        <div role="rowgroup">
          {rows.map((row) => {
            const key = rowKey(row);
            const href = rowHref?.(row) ?? null;
            const activate = !href && onRowActivate ? () => onRowActivate(row) : null;
            const current = currentKey !== undefined && currentKey !== null && key === currentKey;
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
                      <span className="flex min-w-0 flex-col">
                        <RowTarget href={href} onActivate={activate}>
                          {cellValue(column, row)}
                        </RowTarget>
                        {metaColumns.length > 0 ? <MetaLine columns={metaColumns} row={row} /> : null}
                      </span>
                    ) : (
                      cellValue(column, row)
                    )}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {loading ? <span className="sr-only">Loading…</span> : null}
    </div>
  );
}

// Footer for a paged list: progress copy plus a solid "Load more" that waits
// in place. Appended rows stay still (bulk loads do not Arrive). With `error`
// the button retries and the message sits beside it.
export function LoadMore({ shown, total, hasMore, pending = false, error = "", onLoadMore }) {
  const { text, canLoadMore } = describeListProgress({ shown, total, hasMore });
  if (!text && !canLoadMore) return null;
  return (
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
  );
}
