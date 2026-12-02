import {
  type FishMotionProfile,
  profileForCatch,
} from "@/components/aquarium/fish-motion";
import type { CatchRecord } from "@/data/types";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type SwimmingFishProps = {
  catchRecord: CatchRecord;
  tankWidth: number;
  tankHeight: number;
  index: number;
  /** When false, fish still swim but do not open encyclopedia. */
  opensEncyclopedia?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SwimmingFish({
  catchRecord,
  tankWidth,
  tankHeight,
  index,
  opensEncyclopedia = true,
}: SwimmingFishProps) {
  const reducedMotion = useReducedMotion();
  const profile = profileForCatch(catchRecord.id, index);
  const size = profile.size;

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const baseY = useSharedValue(0);
  const vx = useSharedValue(profile.speed);
  const facing = useSharedValue(1);
  const bobPhase = useSharedValue(profile.phase);
  const speed = useSharedValue(profile.speed);
  const driftAmplitude = useSharedValue(profile.driftAmplitude);
  const driftSpeed = useSharedValue(profile.driftSpeed);
  const fishSize = useSharedValue(size);
  const widthSv = useSharedValue(tankWidth);
  const heightSv = useSharedValue(tankHeight);
  const motionEnabled = useSharedValue(reducedMotion ? 0 : 1);
  const idleOpacity = useSharedValue(1);

  useEffect(() => {
    applyProfile({
      profile,
      tankWidth,
      tankHeight,
      size,
      x,
      y,
      baseY,
      vx,
      facing,
      bobPhase,
      speed,
      driftAmplitude,
      driftSpeed,
      fishSize,
      widthSv,
      heightSv,
    });
    // Personality is keyed by catch id + index; tank size updates reposition only.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared values are stable refs
  }, [catchRecord.id, index, size, tankHeight, tankWidth]);

  useEffect(() => {
    motionEnabled.set(reducedMotion ? 0 : 1);
    if (!reducedMotion) {
      idleOpacity.set(1);
      return;
    }
    idleOpacity.set(
      withRepeat(
        withTiming(0.82, {
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.Never,
        }),
        -1,
        true,
      ),
    );
  }, [idleOpacity, motionEnabled, reducedMotion]);

  useFrameCallback((frame) => {
    "worklet";
    if (motionEnabled.get() === 0) {
      return;
    }

    const tankW = widthSv.get();
    const tankH = heightSv.get();
    const sizePx = fishSize.get();
    if (tankW <= 0 || tankH <= 0) {
      return;
    }

    const dtMs = frame.timeSincePreviousFrame ?? 16;
    const dt = Math.min(dtMs, 34) / 1000;
    const boundX = Math.max(0, tankW - sizePx);
    const boundY = Math.max(0, tankH - sizePx);
    const swimSpeed = speed.get();

    let nextX = x.get() + vx.get() * dt;
    let nextFacing = facing.get();
    let nextVx = vx.get();

    if (nextX <= 0) {
      nextX = 0;
      nextVx = Math.abs(swimSpeed);
      nextFacing = 1;
    } else if (nextX >= boundX) {
      nextX = boundX;
      nextVx = -Math.abs(swimSpeed);
      nextFacing = -1;
    }

    bobPhase.set(bobPhase.get() + driftSpeed.get() * dt);
    const drift = Math.sin(bobPhase.get()) * driftAmplitude.get();
    const nextY = clamp(baseY.get() + drift, 0, boundY);

    x.set(nextX);
    y.set(nextY);
    vx.set(nextVx);
    facing.set(nextFacing);
  });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { scaleX: facing.get() },
    ],
    opacity: idleOpacity.get(),
  }));

  const fish = (
    <AnimatedPressable
      accessibilityRole={opensEncyclopedia ? "button" : "image"}
      accessibilityLabel={
        opensEncyclopedia
          ? `${catchRecord.species}，打開圖鑑`
          : catchRecord.species
      }
      disabled={!opensEncyclopedia}
      style={[
        styles.fish,
        { width: size, height: size, borderRadius: size / 2 },
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.clip,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      >
        <Image
          source={{ uri: catchRecord.photoUri }}
          style={styles.photo}
          contentFit="cover"
          transition={120}
        />
      </View>
    </AnimatedPressable>
  );

  if (!opensEncyclopedia) {
    return fish;
  }

  return (
    <Link href={`/encyclopedia/${catchRecord.id}`} asChild>
      {fish}
    </Link>
  );
}

function applyProfile({
  profile,
  tankWidth,
  tankHeight,
  size,
  x,
  y,
  baseY,
  vx,
  facing,
  bobPhase,
  speed,
  driftAmplitude,
  driftSpeed,
  fishSize,
  widthSv,
  heightSv,
}: {
  profile: FishMotionProfile;
  tankWidth: number;
  tankHeight: number;
  size: number;
  x: { set: (v: number) => void };
  y: { set: (v: number) => void };
  baseY: { set: (v: number) => void };
  vx: { set: (v: number) => void };
  facing: { set: (v: number) => void };
  bobPhase: { set: (v: number) => void };
  speed: { set: (v: number) => void };
  driftAmplitude: { set: (v: number) => void };
  driftSpeed: { set: (v: number) => void };
  fishSize: { set: (v: number) => void };
  widthSv: { set: (v: number) => void };
  heightSv: { set: (v: number) => void };
}) {
  const maxX = Math.max(0, tankWidth - size);
  const maxY = Math.max(0, tankHeight - size);
  const startX = clampJs(profile.startXRatio * maxX, 0, maxX);
  const startY = clampJs(profile.startYRatio * maxY, 0, maxY);

  widthSv.set(tankWidth);
  heightSv.set(tankHeight);
  fishSize.set(size);
  speed.set(profile.speed);
  driftAmplitude.set(profile.driftAmplitude);
  driftSpeed.set(profile.driftSpeed);
  bobPhase.set(profile.phase);
  x.set(startX);
  y.set(startY);
  baseY.set(startY);
  facing.set(profile.facingRight ? 1 : -1);
  vx.set(profile.facingRight ? profile.speed : -profile.speed);
}

function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

function clampJs(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const styles = StyleSheet.create({
  fish: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.55)",
    backgroundColor: "rgba(255,255,255,0.18)",
    shadowColor: "#043f3d",
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  clip: {
    overflow: "hidden",
  },
  photo: {
    width: "100%",
    height: "100%",
  },
});
