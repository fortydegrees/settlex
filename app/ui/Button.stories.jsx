import { useState } from "react";
import { BellAlertIcon, PlusIcon, Cog6ToothIcon } from "@heroicons/react/24/outline";
import { expect, fn, userEvent, within } from "@storybook/test";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { Tooltip, TooltipProvider } from "./Tooltip";
import { HomeGameModeDock } from "../_features/home/HomeTitleChrome";
import { SystemAccountMenu } from "../_features/home/SystemAccountMenu";
import { AccountEntryModal } from "../_features/account/AccountEntryModal";

const meta = {
  title: "Components/Actions/Button",
  component: Button,
  args: { children: "Find a table", onClick: fn() },
  argTypes: {
    variant: {
      control: "select",
      options: ["primary", "secondary", "accent", "utility", "ghost", "subtle", "danger"],
    },
    size: { control: "select", options: ["sm", "md", "lg", "xl"] },
  },
};

export default meta;

export const Playground = { args: { variant: "primary", size: "md" } };

function ButtonFamilyPreview() {
  const [accountOpen, setAccountOpen] = useState(false);
  return (
    <main className="mx-auto max-w-5xl space-y-ui-6 p-ui-5 text-ink-primary sm:p-ui-8">
      <header>
        <p className="settlehex-ui-label">SettleHex · Clarity</p>
        <h1 className="mt-ui-2 type-page">One family, distinct roles</h1>
        <p className="mt-ui-2 type-body-small text-ink-secondary">Production controls, shared material. Shape follows role—not size.</p>
      </header>
      <section className="space-y-ui-4">
        <h2 className="settlehex-ui-heading">Floating utilities · pill / circle</h2>
        <div className="flex items-center gap-ui-4">
          <SystemAccountMenu identity={{}} accountStatus="guest" hasIdentity={false} onOpenSignIn={() => setAccountOpen(true)} />
          <IconButton variant="utility" aria-label="Settings example"><Cog6ToothIcon /></IconButton>
          <Button variant="utility" size="sm" disabled>Unavailable</Button>
        </div>
        <p className="settlehex-ui-label">Open Sign in to inspect the real account-entry modal.</p>
      </section>
      <section className="settlehex-ui-pane space-y-ui-4 p-ui-5">
        <h2 className="settlehex-ui-heading">Form and product actions · 14px</h2>
        <div className="flex flex-wrap gap-ui-3">
          <Button size="lg">Sign in</Button>
          <Button variant="accent" size="lg">Play vs Bot</Button>
          <Button variant="secondary" size="lg">Copy invite</Button>
        </div>
        <div className="flex flex-wrap gap-ui-3">
          <Button variant="ghost">Cancel</Button>
          <Button variant="subtle">More options</Button>
          <Button variant="danger">Leave table</Button>
          <Button pending pendingLabel="Working…">Save</Button>
        </div>
      </section>
      <section className="space-y-ui-4">
        <h2 className="settlehex-ui-heading">Play dock · 14px, with 8px icon tiles</h2>
        <p className="settlehex-ui-label">The approved layout and stronger depth, using the same shared material palette.</p>
        <div className="relative h-64 md:h-24">
          <HomeGameModeDock isBusy={false} activeActionId={null} onSelectMode={fn()} />
        </div>
      </section>
      <AccountEntryModal open={accountOpen} mode="auth-first" onClose={() => setAccountOpen(false)} onContinueAsGuest={() => setAccountOpen(false)} onEmailSignIn={fn()} onEmailSignUp={fn()} />
    </main>
  );
}

export const ButtonFamily = {
  parameters: { layout: "fullscreen" },
  render: () => <ButtonFamilyPreview />,
  play: async ({ canvasElement }) => {
    const dock = within(canvasElement).getByRole("region", { name: "Choose a game mode" });
    for (const button of within(dock).getAllByRole("button")) {
      button.scrollIntoView({ block: "center" });
      const { left, top, bottom, width } = button.getBoundingClientRect();
      const x = left + width / 2;
      // The visible face and bevel travel just beyond the resting rectangle.
      for (const y of [top - 1, bottom + 1]) {
        const target = button.ownerDocument.elementFromPoint(x, y);
        expect(target?.closest("button")).toBe(button);
        expect(getComputedStyle(target).cursor).toBe("pointer");
      }
    }
  },
};

export const ContentAlignment = {
  render: () => (
    <div className="grid w-72 gap-ui-3">
      <Button><PlusIcon className="h-5 w-5" /><span>Default centered</span></Button>
      <Button variant="secondary" className="justify-start"><PlusIcon className="h-5 w-5" /><span>Start aligned</span></Button>
      <Button variant="secondary" className="justify-end"><PlusIcon className="h-5 w-5" /><span>End aligned</span></Button>
      <Button variant="secondary" className="justify-between"><PlusIcon className="h-5 w-5" /><span>Space between</span></Button>
    </div>
  ),
};

export const ProductionVariants = {
  render: () => (
    <div className="flex flex-wrap gap-ui-3">
      {["primary", "secondary", "accent", "utility", "ghost", "subtle", "danger"].map((variant) => (
        <Button key={variant} variant={variant}>{variant}</Button>
      ))}
    </div>
  ),
};

export const DisabledAndSheen = {
  render: () => (
    <div className="flex flex-wrap gap-ui-3">
      <Button disabled>Pending</Button>
      <Button variant="accent" sheen>Play online</Button>
    </div>
  ),
};

// Wait (interaction grammar): spinner in place, width locked. Toggle the
// buttons in a row: their neighbours must not move.
function PendingPreview() {
  const [pending, setPending] = useState(false);
  return (
    <div className="space-y-ui-4">
      <Button variant="ghost" size="sm" onClick={() => setPending((value) => !value)}>
        {pending ? "Stop waiting" : "Start waiting"}
      </Button>
      <div className="flex flex-wrap items-center gap-ui-3">
        <Button pending={pending} pendingLabel="Joining…">Join &amp; Play</Button>
        <Button variant="secondary" pending={pending} pendingLabel="Refreshing…">Refresh</Button>
        <Button variant="danger" pending={pending} pendingLabel="Cancelling…">Cancel challenge</Button>
        <Button variant="secondary" size="sm" pending={pending}>Enable</Button>
        <span className="type-caption text-ink-secondary">← this text must not move</span>
      </div>
    </div>
  );
}

export const PendingKeepsWidth = {
  render: () => <PendingPreview />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Measure after the web font settles, or the swap itself changes widths.
    await canvasElement.ownerDocument.fonts.ready;
    const join = canvas.getByRole("button", { name: "Join & Play" });
    const before = join.offsetWidth;
    await userEvent.click(canvas.getByRole("button", { name: "Start waiting" }));
    const busy = canvas.getByRole("button", { name: "Joining…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.offsetWidth).toBe(before);
    await userEvent.click(canvas.getByRole("button", { name: "Stop waiting" }));
  },
};

export const IconButtons = {
  render: () => (
    <TooltipProvider>
      <div className="flex gap-ui-3">
        <Tooltip label="Enable match alerts">
          <IconButton aria-label="Enable match alerts"><BellAlertIcon /></IconButton>
        </Tooltip>
        <IconButton aria-label="Add player" variant="secondary"><PlusIcon /></IconButton>
      </div>
    </TooltipProvider>
  ),
};
