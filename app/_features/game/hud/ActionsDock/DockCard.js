/* eslint-disable @next/next/no-img-element */
import * as React from "react";
import {
  animated,
  useReducedMotion,
  useSpringValue,
} from "@react-spring/web";

import "./dockStyles.css";
import "../../../theme/hudGlass.css";
import { handleThemeImageError } from "../../../theme/themes";
import { AnimatedCount } from "../../cards/AnimatedCount";

const INITIAL_WIDTH = 48;
const HOVER_LIFT_PX = -5;
const PRESS_LIFT_PX = -1;
const SELECTED_LIFT_PX = -2;
const RESTING_SCALE = 1;
const HOVER_SCALE = 1.1;
const SELECTED_SCALE = 1.03;
const PRESS_SCALE_MULTIPLIER = 0.96;
const CARD_MOTION_CONFIG = {
  mass: 0.9,
  tension: 320,
  friction: 18,
};
const ICON_PRELAUNCH_SQUASH_SCALE_X = 1.12;
const ICON_PRELAUNCH_SQUASH_SCALE_Y = 0.78;
const ICON_PRELAUNCH_SQUASH_Y_PX = 3;
const ICON_PRELAUNCH_REBOUND_SCALE_X = 1.03;
const ICON_PRELAUNCH_REBOUND_SCALE_Y = 0.94;
const ICON_PRELAUNCH_REBOUND_Y_PX = 1;
const PRELAUNCH_REBOUND_DELAY_MS = 108;
const ICON_PRELAUNCH_ANTICIPATION_CONFIG = {
  mass: 0.86,
  tension: 300,
  friction: 16,
  clamp: false
};
const ICON_PRELAUNCH_REBOUND_CONFIG = {
  mass: 0.92,
  tension: 230,
  friction: 15,
  clamp: false
};
const ICON_PRELAUNCH_SETTLE_CONFIG = {
  mass: 0.94,
  tension: 210,
  friction: 18,
  clamp: false
};

const getCardLift = ({ isHovered, isSelected }) => {
  if (isHovered) return HOVER_LIFT_PX;
  if (isSelected) return SELECTED_LIFT_PX;
  return 0;
};

const getCardScale = ({ isHovered, isSelected }) => {
  if (isHovered) return HOVER_SCALE;
  if (isSelected) return SELECTED_SCALE;
  return RESTING_SCALE;
};

const getPressedCardScale = ({ isHovered, isSelected }) =>
  getCardScale({ isHovered, isSelected }) * PRESS_SCALE_MULTIPLIER;

export const DockCard = ({ action }) => {
  const cardRef = React.useRef(null);
  const squashReboundTimeoutRef = React.useRef(null);
  const squashResetTimeoutRef = React.useRef(null);
  const [isHovered, setIsHovered] = React.useState(false);
  const [isPrelaunchVisible, setIsPrelaunchVisible] = React.useState(false);
  const y = useSpringValue(action.selected ? SELECTED_LIFT_PX : 0, {
    config: {
      friction: 24,
      tension: 300,
    },
  });
  const scale = useSpringValue(1, {
    config: CARD_MOTION_CONFIG,
  });
  const iconScaleX = useSpringValue(1, {
    config: {
      friction: 22,
      tension: 340,
    },
  });
  const iconScaleY = useSpringValue(1, {
    config: {
      friction: 22,
      tension: 340,
    },
  });
  const iconY = useSpringValue(0, {
    config: {
      friction: 24,
      tension: 320,
    },
  });

  // Reduced motion: the card still lifts and dips, but jumps there instead of
  // springing, and the icon skips its squash before launch.
  const reducedMotion = useReducedMotion() === true;
  const go = React.useCallback(
    (spring, value, options) => spring.start(value, reducedMotion ? { ...options, immediate: true } : options),
    [reducedMotion]
  );
  const goIcon = React.useCallback(
    (spring, value, options) => (reducedMotion ? undefined : spring.start(value, options)),
    [reducedMotion]
  );

  React.useEffect(() => {
    return () => {
      if (squashReboundTimeoutRef.current != null) {
        clearTimeout(squashReboundTimeoutRef.current);
      }
      if (squashResetTimeoutRef.current != null) {
        clearTimeout(squashResetTimeoutRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    const restingLift = getCardLift({
      isHovered: false,
      isSelected: action.selected,
    });
    if (!action.enabled) {
      go(y, restingLift);
      go(scale, RESTING_SCALE);
      goIcon(iconScaleX, 1);
      goIcon(iconScaleY, 1);
      goIcon(iconY, 0);
      setIsPrelaunchVisible(false);
      return;
    }

    go(y, isHovered ? HOVER_LIFT_PX : restingLift);
    go(scale, getCardScale({ isHovered, isSelected: action.selected }), {
      config: CARD_MOTION_CONFIG,
    });
  }, [action.enabled, action.selected, go, goIcon, iconScaleX, iconScaleY, iconY, isHovered, scale, y]);

  const handleClick = () => {
    if (!action.enabled) return;
    const triggerRect = cardRef.current?.getBoundingClientRect?.() ?? null;
    const preLaunchDelayMs = action.preLaunchDelayMs ?? 0;

    go(scale, getPressedCardScale({ isHovered, isSelected: action.selected }));
    go(y, PRESS_LIFT_PX);
    if (squashReboundTimeoutRef.current != null) {
      clearTimeout(squashReboundTimeoutRef.current);
      squashReboundTimeoutRef.current = null;
    }
    if (squashResetTimeoutRef.current != null) {
      clearTimeout(squashResetTimeoutRef.current);
      squashResetTimeoutRef.current = null;
    }
    if (preLaunchDelayMs > 0) {
      setIsPrelaunchVisible(Boolean(action.preLaunchImg));
      goIcon(iconScaleX, ICON_PRELAUNCH_SQUASH_SCALE_X, {
        config: ICON_PRELAUNCH_ANTICIPATION_CONFIG
      });
      goIcon(iconScaleY, ICON_PRELAUNCH_SQUASH_SCALE_Y, {
        config: ICON_PRELAUNCH_ANTICIPATION_CONFIG
      });
      goIcon(iconY, ICON_PRELAUNCH_SQUASH_Y_PX, {
        config: ICON_PRELAUNCH_ANTICIPATION_CONFIG
      });
      const reboundDelayMs = Math.min(
        PRELAUNCH_REBOUND_DELAY_MS,
        Math.max(48, preLaunchDelayMs - 96)
      );
      squashReboundTimeoutRef.current = window.setTimeout(() => {
        goIcon(iconScaleX, ICON_PRELAUNCH_REBOUND_SCALE_X, {
          config: ICON_PRELAUNCH_REBOUND_CONFIG
        });
        goIcon(iconScaleY, ICON_PRELAUNCH_REBOUND_SCALE_Y, {
          config: ICON_PRELAUNCH_REBOUND_CONFIG
        });
        goIcon(iconY, ICON_PRELAUNCH_REBOUND_Y_PX, {
          config: ICON_PRELAUNCH_REBOUND_CONFIG
        });
        squashReboundTimeoutRef.current = null;
      }, reboundDelayMs);
      squashResetTimeoutRef.current = window.setTimeout(() => {
        goIcon(iconScaleX, 1, {
          config: ICON_PRELAUNCH_SETTLE_CONFIG
        });
        goIcon(iconScaleY, 1, {
          config: ICON_PRELAUNCH_SETTLE_CONFIG
        });
        goIcon(iconY, 0, {
          config: ICON_PRELAUNCH_SETTLE_CONFIG
        });
        setIsPrelaunchVisible(false);
        squashResetTimeoutRef.current = null;
      }, preLaunchDelayMs);
    }
    action.action?.({ triggerRect, preLaunchDelayMs });

    requestAnimationFrame(() => {
      go(scale, getCardScale({ isHovered, isSelected: action.selected }), {
        config: CARD_MOTION_CONFIG,
      });
      go(y, getCardLift({ isHovered, isSelected: action.selected }), {
        config: CARD_MOTION_CONFIG,
      });
    });
  };

  const releasePress = () => {
    if (!action.enabled) return;
    go(scale, getCardScale({ isHovered, isSelected: action.selected }), {
      config: CARD_MOTION_CONFIG,
    });
    go(y, getCardLift({ isHovered, isSelected: action.selected }), {
      config: CARD_MOTION_CONFIG,
    });
  };

  const handleContextMenu = (event) => {
    event.preventDefault();
  };

  return (
    <div className="dock-card-container">
      <animated.button
        ref={cardRef}
        type="button"
        data-dock-action={action.name}
        aria-label={action.name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (first) => first.toUpperCase())}
        className={`settlehex-hud-dock-card dock-card settlehex-ui-focus ${
          action.enabled ? "enabled" : ""
        } ${action.selected ? "selected" : ""}`}
        disabled={!action.enabled}
        onMouseEnter={() => {
          if (!action.enabled) return;
          setIsHovered(true);
        }}
        onMouseLeave={() => {
          setIsHovered(false);
        }}
        // Press on pointer down, for touch as well as mouse.
        onPointerDown={(event) => {
          if (!action.enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
          go(scale,
            getPressedCardScale({ isHovered, isSelected: action.selected })
          );
          go(y, PRESS_LIFT_PX);
        }}
        onPointerUp={releasePress}
        onPointerCancel={releasePress}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        style={{
          width: INITIAL_WIDTH,
          height: INITIAL_WIDTH,
          y,
          scale,
        }}
      >
        <span className="card">
          {action.preLaunchImg ? (
            <>
              <img
                className={`card__img card__img-base ${
                  isPrelaunchVisible ? "card__img-hidden" : ""
                }`}
                style={action.style}
                src={action.img}
                alt=""
                draggable={false}
                onError={(event) =>
                  handleThemeImageError(event, action.fallbackImg)
                }
              />
              <animated.span
                className={`card__img-shell card__img-shell-prelaunch ${
                  isPrelaunchVisible ? "card__img-shell-prelaunch-visible" : ""
                }`}
                style={{
                  scaleX: iconScaleX,
                  scaleY: iconScaleY,
                  y: iconY,
                }}
              >
                <img
                  className="card__img card__img-prelaunch"
                  src={action.preLaunchImg}
                  alt=""
                  draggable={false}
                  onError={(event) =>
                    handleThemeImageError(
                      event,
                      action.preLaunchFallbackImg ?? action.fallbackImg
                    )
                  }
                />
              </animated.span>
            </>
          ) : (
            <animated.span
              className="card__img-shell"
              style={{
                scaleX: iconScaleX,
                scaleY: iconScaleY,
                y: iconY,
              }}
            >
              <img
                className="card__img"
                style={action.style}
                src={action.img}
                alt=""
                draggable={false}
                onError={(event) =>
                  handleThemeImageError(event, action.fallbackImg)
                }
              />
            </animated.span>
          )}

          {action.count > 0 && (
            <span
              className="settlehex-hud-piece-count-badge"
              data-enabled={action.enabled ? "true" : "false"}
            >
              <AnimatedCount value={action.count} className="settlehex-hud-piece-count-badge__value" />
            </span>
          )}
        </span>
      </animated.button>
    </div>
  );
};
