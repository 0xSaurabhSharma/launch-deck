import React from "react";
import { Composition } from "remotion";
import {
  DEFAULT_REEL_PROPS,
  PropertyReel,
} from "./compositions/PropertyReel";

export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
export const REEL_DURATION_FRAMES = 750; // 25 seconds @ 30fps

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="PropertyReel"
      component={PropertyReel as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={REEL_DURATION_FRAMES}
      fps={REEL_FPS}
      width={REEL_WIDTH}
      height={REEL_HEIGHT}
      defaultProps={DEFAULT_REEL_PROPS as unknown as Record<string, unknown>}
    />
  );
};
