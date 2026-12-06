import { SampleAccount } from "../dev/page-kit/PageKitSamples.jsx";
import { fn } from "@storybook/test";
import { SiteErrorActions, SiteStatusLinks, SiteStatusPage } from "./SiteStatusPage";

// The site's 404 and page-error screens (app/not-found.jsx, app/error.jsx).

const meta = {
  title: "Composed Surfaces/Site Pages/Status Pages",
  component: SiteStatusPage,
  parameters: { layout: "fullscreen" },
  args: { account: <SampleAccount signedIn={false} /> },
  argTypes: { account: { control: false }, actions: { control: false } },
};

export default meta;

export const NotFound = {
  args: {
    variant: "notFound",
    body: "The link may be old, or the game or lobby it pointed to has ended.",
    actions: <SiteStatusLinks />,
  },
};

export const PageError = {
  args: {
    variant: "error",
    title: "Something went wrong",
    body: "This page hit a problem on our side. Try again, or head back to the table.",
    actions: <SiteErrorActions onRetry={fn()} />,
  },
};

export const NotFoundPhone = {
  args: NotFound.args,
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};
