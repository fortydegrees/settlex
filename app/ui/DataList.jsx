import React from "react";
import Link from "next/link";
import { Presence } from "./Presence";
import { PresenceList } from "./PresenceList";
import { cn } from "./cn";
import { groupRows, resolveColumns, skeletonWidth } from "./pageKit";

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
      <Link href={href} onNavigate={onActivate ? (event) => {
        event.preventDefault();
        onActivate();
      } : undefined} aria-label={beside ? label : undefined} className="settlehex-ui-data-target">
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

function PrimaryLabel({ children, tag }) {
  if (!tag) return children;
  return (
    <span className="flex min-w-0 items-center gap-ui-2">
      <span className="min-w-0">{children}</span>
      <span className="settlehex-ui-data-current-tag shrink-0 rounded-pill px-ui-2 py-ui-0.5 type-caption">{tag}</span>
    </span>
  );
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
  rowCurrent,
  currentTag = null,
  live = false,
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

  const isEmpty = !loading && rows.length === 0;
  if (!live && isEmpty) return empty;
  const Rows = live ? PresenceList : React.Fragment;

  const header = (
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
  );
  const table = (
    <div
      role="table"
      aria-label={label}
      aria-hidden={isEmpty || undefined}
      aria-busy={loading || undefined}
      className={cn("settlehex-ui-data-list grid min-w-0", className)}
      style={gridStyle}
    >
      {live ? <Presence show={!isEmpty} appear={false} collapse>{header}</Presence> : header}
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
            <Rows>{group.rows.map((row) => {
              const key = rowKey(row);
              const href = rowHref?.(row) ?? null;
              const activate = onRowActivate ? () => onRowActivate(row) : null;
              const current = rowCurrent ? rowCurrent(row) : currentKey != null && key === currentKey;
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
                              <PrimaryLabel tag={current ? currentTag : null}>
                                {targetLabel !== undefined ? (
                                  cellValue(column, row)
                                ) : (
                                  <RowTarget href={href} onActivate={activate}>
                                    {cellValue(column, row)}
                                  </RowTarget>
                                )}
                              </PrimaryLabel>
                              {metaColumns.length > 0 ? <MetaLine columns={metaColumns} row={row} /> : null}
                            </span>
                          </span>
                        </>
                      ) : (
                        cellValue(column, row)
                      )}
                    </span>
                  ))}
                </div>
              );
            })}</Rows>
          </div>
        ))
      )}
      {loading ? <span className="sr-only">Loading…</span> : null}
    </div>
  );
  return live ? <>{table}<Presence collapse show={isEmpty} appear={false}>{empty}</Presence></> : table;
}

// LoadMore is a client component (it keeps keyboard focus as pages arrive);
// it is exported from here too so lists and their footer import together.
export { LoadMore } from "./LoadMore";
