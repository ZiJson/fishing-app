import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getActionClip,
  getActionSheet,
  getStanceClip,
  pickRandomIdleVariant,
  pickRandomSwimVariant,
  pickRandomTurnVariant,
} from '@/data/fish-sheet';
import { useSpriteAnimation } from '@/hooks/use-sprite-animation';
import type {
  ActionSheet,
  AnimationClip,
  IdleVariantId,
  LabActionId,
  LabFacing,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  SwimVariantId,
  TurnVariantId,
} from '@/types/entities';

type Options = {
  sampleId: LabSampleId;
  resolutionId: LabResolutionId;
  /** Tank inner width/height in px (stage size). */
  tankW: number;
  tankH: number;
  /** Display scale for the fish sprite. */
  scale: number;
  enabled?: boolean;
};

type BrainPhase = 'cruise' | 'burst' | 'idle' | 'turning';

const CRUISE_SPEED = 38; // px/s
const BURST_SPEED = 95;
const IDLE_DRIFT = 6;
const MARGIN = 12;
const BOB_AMP = 5;
const BOB_HZ = 0.35;

/** Cruise swim FPS baseline; swim FPS scales with horizontal speed / CRUISE_SPEED. */
const CRUISE_FPS = 10;
const MIN_SWIM_FPS = 6;
const MAX_SWIM_FPS = 18;
const IDLE_FPS = 6;
const TURN_FPS = 9;

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

/** Swim FPS proportional to horizontal speed; idle/turn use fixed calm rates. */
function fpsForMotion(opts: {
  action: LabActionId | null;
  stance: LabStanceId;
  horizontalSpeed: number;
}): number {
  if (opts.action != null) return TURN_FPS;
  if (opts.stance === 'idle') return IDLE_FPS;
  const scaled = CRUISE_FPS * (opts.horizontalSpeed / CRUISE_SPEED);
  return Math.round(clamp(scaled, MIN_SWIM_FPS, MAX_SWIM_FPS));
}

/**
 * Fully autonomous aquarium fish: swim / idle / turn with neutral handoffs,
 * boundary + random turns, occasional speed bursts, gentle vertical bob.
 * Picks random pose variants for idle / swim / turn (not locked to variant 0).
 * Cruise prefers swim1; burst prefers swim2.
 */
export function useAquariumFish({
  sampleId,
  resolutionId,
  tankW,
  tankH,
  scale,
  enabled = true,
}: Options) {
  const [stance, setStance] = useState<LabStanceId>('swim');
  const [idleVariant, setIdleVariant] = useState<IdleVariantId>(() => pickRandomIdleVariant());
  const [swimVariant, setSwimVariant] = useState<SwimVariantId>('swim1');
  const [turnVariant, setTurnVariant] = useState<TurnVariantId>(() => pickRandomTurnVariant());
  const [pendingStance, setPendingStance] = useState<LabStanceId | null>(null);
  const [pendingAction, setPendingAction] = useState<LabActionId | null>(null);
  const [action, setAction] = useState<LabActionId | null>(null);
  const [facing, setFacing] = useState<LabFacing>('right');
  const [phase, setPhase] = useState<BrainPhase>('cruise');
  /** Target horizontal speed (px/s) — swim anim FPS scales with this. */
  const [horizontalSpeed, setHorizontalSpeed] = useState(CRUISE_SPEED);

  const activeClip = useMemo(
    () =>
      action != null
        ? getActionClip(action, turnVariant)
        : getStanceClip(stance, idleVariant, swimVariant),
    [action, stance, idleVariant, swimVariant, turnVariant]
  );
  const sprite: ActionSheet = getActionSheet(sampleId, resolutionId, activeClip.action);
  const fishW = sprite.frameWidth * scale;
  const fishH = sprite.frameHeight * scale;

  const [x, setX] = useState(() => Math.max(MARGIN, tankW / 2 - fishW / 2));
  const [y, setY] = useState(() => Math.max(MARGIN, tankH / 2 - fishH / 2));

  const xRef = useRef(x);
  const yRef = useRef(y);
  const facingRef = useRef(facing);
  const stanceRef = useRef(stance);
  const actionRef = useRef(action);
  const pendingActionRef = useRef(pendingAction);
  const phaseRef = useRef(phase);
  const speedRef = useRef(CRUISE_SPEED);

  const setSpeed = useCallback((pxPerSec: number) => {
    speedRef.current = pxPerSec;
    setHorizontalSpeed(pxPerSec);
  }, []);
  const bobTRef = useRef(0);
  const baseYRef = useRef(y);
  const nextDecideAtRef = useRef(0);
  const burstUntilRef = useRef(0);

  useEffect(() => {
    xRef.current = x;
    yRef.current = y;
    facingRef.current = facing;
    stanceRef.current = stance;
    actionRef.current = action;
    pendingActionRef.current = pendingAction;
    phaseRef.current = phase;
  }, [x, y, facing, stance, action, pendingAction, phase]);

  const awaitNeutral =
    action == null &&
    (pendingAction != null || (pendingStance != null && pendingStance !== stance));

  const requestTurn = useCallback(() => {
    if (actionRef.current != null || pendingActionRef.current != null) return;
    setTurnVariant(pickRandomTurnVariant());
    setPendingAction('turn');
    setPhase('turning');
  }, []);

  const requestStance = useCallback((id: LabStanceId) => {
    if (actionRef.current != null || pendingActionRef.current != null) {
      setPendingStance(id);
      return;
    }
    if (id === stanceRef.current) {
      setPendingStance(null);
      return;
    }
    setPendingStance(id);
  }, []);

  const finishAction = useCallback(
    (finished: AnimationClip) => {
      if (finished.flipFacingOnComplete) {
        setFacing((f) => {
          const next = f === 'right' ? 'left' : 'right';
          facingRef.current = next;
          return next;
        });
      }
      setPendingStance((queued) => {
        const next = queued ?? 'swim';
        if (next === 'idle') setIdleVariant(pickRandomIdleVariant());
        if (next === 'swim') setSwimVariant('swim1');
        setStance(next);
        stanceRef.current = next;
        return null;
      });
      setPendingAction(null);
      pendingActionRef.current = null;
      setAction(null);
      actionRef.current = null;
      setPhase('cruise');
      setSpeed(CRUISE_SPEED);
    },
    [setSpeed]
  );

  const onNeutral = useCallback(
    (_clip: AnimationClip) => {
      if (pendingAction != null) {
        const next = pendingAction;
        setPendingAction(null);
        pendingActionRef.current = null;
        setAction(next);
        actionRef.current = next;
        return;
      }
      if (pendingStance != null && pendingStance !== stance) {
        const next = pendingStance;
        setPendingStance(null);
        if (next === 'idle') setIdleVariant(pickRandomIdleVariant());
        if (next === 'swim' && phaseRef.current !== 'burst') {
          setSwimVariant(Math.random() < 0.35 ? pickRandomSwimVariant() : 'swim1');
        }
        setStance(next);
        stanceRef.current = next;
      }
    },
    [pendingAction, pendingStance, stance]
  );

  const animFps = fpsForMotion({ action, stance, horizontalSpeed });

  const { localFrame, sheetFrame } = useSpriteAnimation({
    clip: activeClip,
    fpsOverride: animFps,
    playing: enabled,
    onComplete: finishAction,
    awaitNeutral,
    onNeutral,
  });

  // Keep fish inside tank when stage/size changes.
  useEffect(() => {
    const maxX = Math.max(MARGIN, tankW - fishW - MARGIN);
    const maxY = Math.max(MARGIN, tankH - fishH - MARGIN);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tank resize clamp
    setX((v) => Math.min(Math.max(MARGIN, v), maxX));
    setY((v) => {
      const ny = Math.min(Math.max(MARGIN, v), maxY);
      baseYRef.current = ny;
      return ny;
    });
  }, [tankW, tankH, fishW, fishH]);

  // Autonomous brain + motion loop.
  useEffect(() => {
    if (!enabled || tankW < 40 || tankH < 40) return;

    let raf = 0;
    let last = performance.now();
    nextDecideAtRef.current = last + rand(1800, 3200);
    burstUntilRef.current = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const busy = actionRef.current != null || pendingActionRef.current != null;
      const maxX = Math.max(MARGIN, tankW - fishW - MARGIN);
      const maxY = Math.max(MARGIN, tankH - fishH - MARGIN);
      const leftEdge = xRef.current <= MARGIN + 2;
      const rightEdge = xRef.current >= maxX - 2;

      if (!busy) {
        if (
          (facingRef.current === 'right' && rightEdge) ||
          (facingRef.current === 'left' && leftEdge)
        ) {
          requestTurn();
        }
      }

      if (!busy && now >= nextDecideAtRef.current) {
        nextDecideAtRef.current = now + rand(2200, 5200);
        const roll = Math.random();
        if (roll < 0.18) {
          requestTurn();
        } else if (roll < 0.32) {
          setIdleVariant(pickRandomIdleVariant());
          requestStance('idle');
          setPhase('idle');
          setSpeed(IDLE_DRIFT);
          nextDecideAtRef.current = now + rand(1200, 2800);
        } else if (roll < 0.48) {
          setSwimVariant('swim2'); // burst uses deep-wag variant
          requestStance('swim');
          setPhase('burst');
          setSpeed(BURST_SPEED);
          burstUntilRef.current = now + rand(700, 1400);
        } else {
          setSwimVariant(Math.random() < 0.25 ? 'swim2' : 'swim1');
          requestStance('swim');
          setPhase('cruise');
          setSpeed(CRUISE_SPEED);
        }
      }

      if (phaseRef.current === 'burst' && now >= burstUntilRef.current && !busy) {
        setPhase('cruise');
        setSwimVariant('swim1');
        setSpeed(CRUISE_SPEED);
      }

      const moving =
        !busy &&
        actionRef.current == null &&
        stanceRef.current === 'swim' &&
        pendingActionRef.current == null;

      if (moving) {
        const dir = facingRef.current === 'right' ? 1 : -1;
        let nx = xRef.current + dir * speedRef.current * dt;
        nx = Math.min(Math.max(MARGIN, nx), maxX);
        xRef.current = nx;
        setX(nx);
      } else if (!busy && stanceRef.current === 'idle') {
        const target = tankH * 0.45;
        baseYRef.current += (target - baseYRef.current) * Math.min(1, dt * 0.4);
      }

      bobTRef.current += dt;
      if (stanceRef.current === 'swim' && !busy) {
        const bob = Math.sin(bobTRef.current * Math.PI * 2 * BOB_HZ) * BOB_AMP;
        const ny = Math.min(Math.max(MARGIN, baseYRef.current + bob), maxY);
        yRef.current = ny;
        setY(ny);
      } else {
        const ny = Math.min(Math.max(MARGIN, baseYRef.current), maxY);
        yRef.current = ny;
        setY(ny);
      }

      if (moving && Math.random() < dt * 0.35) {
        baseYRef.current = Math.min(
          Math.max(MARGIN + 8, baseYRef.current + rand(-18, 18)),
          maxY - 8
        );
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled, tankW, tankH, fishW, fishH, requestTurn, requestStance, setSpeed]);

  return {
    x,
    y,
    facing,
    stance,
    action,
    phase,
    horizontalSpeed,
    animFps,
    sheetFrame,
    localFrame,
    activeClip,
    sprite,
    fishW,
    fishH,
    idleVariant,
    swimVariant,
    turnVariant,
  };
}
