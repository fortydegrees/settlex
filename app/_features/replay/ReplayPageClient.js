"use client";

import { createElement as h, useMemo } from "react";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import { PostgameGameBoard } from "./PostgameGameBoard";
import { hydrateArchivedReplayPayload } from "../../../lib/replays/archivedReplayPayload.js";

export const createReplayPageClient = ({
  PostgameGameBoard: PostgameGameBoardImpl = PostgameGameBoard,
} = {}) =>
  function ReplayPageClient({
    replay,
    frames = null,
    record = null,
    analysis = null,
    initialFrameIndex = 0,
    initialPerspectivePlayerID = null,
    returnMatchID = null,
    showReplayAnalysis = false,
  }) {
    const initialReplayPayload = useMemo(
      () => hydrateArchivedReplayPayload({
        replay,
        ...(record ? { record } : { frames: frames ?? [] }),
        ...(analysis ? { analysis } : {}),
      }),
      [replay, frames, record, analysis]
    );

    return h(
      "div",
      {
        className: "min-h-screen",
        style: { background: SETTLEHEX_TABLE_BACKGROUND },
      },
      h(PostgameGameBoardImpl, {
        initialReplayPayload,
        returnMatchID,
        initialPerspectivePlayerID,
        initialFrameIndex,
        showReplayAnalysis,
      })
    );
  };

export const ReplayPageClient = createReplayPageClient();
