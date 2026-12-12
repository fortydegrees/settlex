import { Button } from "../../../ui/Button";
import { PageFrame, PageSection } from "../../../ui/PageFrame";
import { PageState } from "../../../ui/PageState";

// If there is no usable room, keep recovery together in the first viewport.
export function LobbyMessage({
  accountControl, title, body, onBack, backLabel = "Back to lobbies",
  onRetry, retrying = false, actionLabel = "Try again", pendingLabel = "Retrying…",
  variant = "error", error,
}) {
  return (
    <PageFrame currentPath="/lobbies" width="narrow" account={accountControl}>
      <PageSection>
        <PageState variant={variant} headingLevel={1} title={title} body={
          error ? <span role="alert" className="text-ink-danger">{error}</span> : body
        } actions={
          <>
            <Button variant="secondary" size="sm" disabled={retrying} onClick={onBack}>{backLabel}</Button>
            {onRetry && (
              <Button size="sm" pending={retrying} pendingLabel={pendingLabel} onClick={onRetry}>
                {actionLabel}
              </Button>
            )}
          </>
        } />
      </PageSection>
    </PageFrame>
  );
}
