import Link from "next/link";
import { ArrowDownIcon, ArrowUpRightIcon } from "@heroicons/react/20/solid";
import { DUEL_RULESET } from "@settlehex/game-core";
import { getPageAccount } from "../../lib/server/accounts/getPageAccount";
import { SiteAccountControl } from "../_features/account/SiteAccountMenu";
import { HowToPlay } from "../_features/game/HowToPlay";
import { PageFrame, PageHeader, PageSection } from "../ui/PageFrame";

export const metadata = {
  title: "About",
  description: "How to play a SettleHex duel, why we use balanced boards and dice, and where to find the source code.",
  alternates: { canonical: "/about" },
};

const actionClass = "settlehex-ui-button settlehex-ui-button-secondary settlehex-ui-focus inline-flex min-h-[2.75rem] items-center justify-center gap-ui-2 px-ui-4 type-action-small";
const source = "https://github.com/fortydegrees/settlex";
const linkClass = "settlehex-ui-link settlehex-ui-focus rounded-small type-action-small text-ink-link";

export default async function AboutPage() {
  const account = await getPageAccount();
  return (
    <PageFrame currentPath="/about" width="narrow" account={<SiteAccountControl initialAccount={account} />}>
      <PageHeader
        title="About SettleHex"
        actions={<a href="#how-to-play" className={actionClass}>How to play <ArrowDownIcon className="h-4 w-4" aria-hidden="true" /></a>}
      />
      <PageSection>
        <div className="space-y-ui-5 type-body">
          <p>
            SettleHex is a free way to play Catan one-on-one. Challenge a friend with
            a private link, practise against a bot or sign in for a ranked duel.
          </p>
          <div>
            <h2 className="type-section">Why balanced boards?</h2>
            <p className="mt-ui-2">
              Imagine there’s only one good spot for wheat. Whoever picks first can
              take it, and in a duel you can’t trade with the other player to make
              up the difference. So we draw from a pool of boards selected to give
              both players a choice of strong openings.
            </p>
          </div>
          <div>
            <h2 className="type-section">What about the dice?</h2>
            <p className="mt-ui-2">
              Duels draw from a deck of all 36 possible dice combinations. Numbers
              that just came up are less likely to repeat, so long streaks are rarer.
              You can still roll three 8s in a row.
            </p>
          </div>
          <div>
            <h2 className="type-section">Inside SettleHex</h2>
            <p className="mt-ui-2">
              Our code is public. You can see how we{" "}
              <a className={linkClass} href={`${source}/blob/main/game-core/src/rules/balancedDice.ts`}>pick each roll</a>,
              check the <a className={linkClass} href={`${source}/blob/main/game-core/src/ruleset.ts`}>duel rules</a>{" "}
              or run the game on your own computer.
            </p>
            <a className={`${linkClass} mt-ui-3 inline-flex items-center gap-ui-1`} href={source}>
              View the source on GitHub <ArrowUpRightIcon className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </PageSection>
      <div id="how-to-play" className="scroll-mt-ui-4">
        <PageSection title="How to play" description="These are the default duel rules. In a game, open Game rules to see your match settings.">
          <HowToPlay ruleset={DUEL_RULESET} />
        </PageSection>
      </div>
      <Link className={`${actionClass} self-center`} href="/">Choose a game mode</Link>
    </PageFrame>
  );
}
