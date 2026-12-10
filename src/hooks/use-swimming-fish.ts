import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  actionTag,
  getTagDef,
  loadResidentAtlas,
  pickRandomIdleTag,
  pickRandomSwimTag,
  pickRandomTurnTag,
  SHARED_NEUTRAL_LOCAL_FRAME,
  stanceTag,
  type IdleVariantId,
  type LabActionId,
  type LabStanceId,
  type PoseTagId,
  type SwimVariantId,
  type TurnVariantId,
} from '@/data/fish-atlas-catalog';
import type { FishAtlasResolutionId, FishAtlasSampleId } from '@/config/fish-atlas';
import type { FishFacing } from '@/types/aseprite';

type Options = {
  sampleId: FishAtlasSampleId;
  resolutionId: FishAtlasResolutionId;
  tankW: number;
  tankH: number;
  scale: number;
  /** Spread fish across the tank when multiple residents. */
  index?: number;
  enabled?: boolean;
};

type BrainPhase = 'cruise' | 'burst' | 'idle' | 'turning';

const CRUISE_SPEED = 38;
const BURST_SPEED = 95;
const IDLE_DRIFT = 6;
const MARGIN = 12;
const BOB_AMP = 5;
const BOB_HZ = 0.35;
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
 * Autonomous aquarium brain using Aseprite tags (ported from pixel-fish lab).
 */
export function useSwimmingFish({
  sampleId,
  resolutionId,
  tankW,
  tankH,
  scale,
  index = 0,
  enabled = true,
}: Options) {
  // Load cached atlas only — never POST /api/generate-fish-animation here.
  const { atlas } = loadResidentAtlas({ sampleId, resolution: resolutionId });
  const fishW = atlas.frameWidth * scale;
  const fishH = atlas.frameHeight * scale;

  const [stance, setStance] = useState<LabStanceId>('swim');
  const [idleTag, setIdleTag] = useState<IdleVariantId>(() => pickRandomIdleTag());
  const [swimTag, setSwimTag] = useState<SwimVariantId>('swim1');
  const [turnTag, setTurnTag] = useState<TurnVariantId>(() => pickRandomTurnTag());
  const [pendingStance, setPendingStance] = useState<LabStanceId | null>(null);
  const [pendingAction, setPendingAction] = useState<LabActionId | null>(null);
  const [action, setAction] = useState<LabActionId | null>(null);
  const [facing, setFacing] = useState<FishFacing>(index % 2 === 0 ? 'right' : 'left');
  const [phase, setPhase] = useState<BrainPhase>('cruise');
  const [horizontalSpeed, setHorizontalSpeed] = useState(CRUISE_SPEED);

  const activeTag: PoseTagId = useMemo(
    () => (action != null ? actionTag(action, turnTag) : stanceTag(stance, idleTag, swimTag)),
    [action, stance, idleTag, swimTag, turnTag]
  );
  const tagDef = getTagDef(activeTag);

  const startX = Math.max(
    MARGIN,
    Math.min(tankW - fishW - MARGIN, (tankW * (0.2 + (index % 5) * 0.15)) | 0)
  );
  const startY = Math.max(
    MARGIN,
    Math.min(tankH - fishH - MARGIN, (tankH * (0.25 + (index % 4) * 0.15)) | 0)
  );

  const [x, setX] = useState(startX);
  const [y, setY] = useState(startY);

  const xRef = useRef(x);
  const yRef = useRef(y);
  const facingRef = useRef(facing);
  const stanceRef = useRef(stance);
  const actionRef = useRef(action);
  const pendingActionRef = useRef(pendingAction);
  const phaseRef = useRef(phase);
  const speedRef = useRef(CRUISE_SPEED);
  const bobTRef = useRef(index * 0.7);
  const baseYRef = useRef(y);
  const nextDecideAtRef = useRef(0);
  const burstUntilRef = useRef(0);

  const setSpeed = useCallback((pxPerSec: number) => {
    speedRef.current = pxPerSec;
    setHorizontalSpeed(pxPerSec);
  }, []);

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
    setTurnTag(pickRandomTurnTag());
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

  const onComplete = useCallback(
    (_finishedTag: string) => {
      const def = getTagDef(_finishedTag as PoseTagId);
      if (def.flipFacingOnComplete) {
        setFacing((f) => {
          const next = f === 'right' ? 'left' : 'right';
          facingRef.current = next;
          return next;
        });
      }
      setPendingStance((queued) => {
        const next = queued ?? 'swim';
        if (next === 'idle') setIdleTag(pickRandomIdleTag());
        if (next === 'swim') setSwimTag('swim1');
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
    (_tag: string) => {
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
        if (next === 'idle') setIdleTag(pickRandomIdleTag());
        if (next === 'swim' && phaseRef.current !== 'burst') {
          setSwimTag(Math.random() < 0.35 ? pickRandomSwimTag() : 'swim1');
        }
        setStance(next);
        stanceRef.current = next;
      }
    },
    [pendingAction, pendingStance, stance]
  );

  const animFps = fpsForMotion({ action, stance, horizontalSpeed });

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

  useEffect(() => {
    if (!enabled || tankW < 40 || tankH < 40) return;

    let raf = 0;
    let last = performance.now();
    nextDecideAtRef.current = last + rand(1200, 2800) + index * 400;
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
          setIdleTag(pickRandomIdleTag());
          requestStance('idle');
          setPhase('idle');
          setSpeed(IDLE_DRIFT);
          nextDecideAtRef.current = now + rand(1200, 2800);
        } else if (roll < 0.48) {
          setSwimTag('swim2');
          requestStance('swim');
          setPhase('burst');
          setSpeed(BURST_SPEED);
          burstUntilRef.current = now + rand(700, 1400);
        } else {
          setSwimTag(Math.random() < 0.25 ? 'swim2' : 'swim1');
          requestStance('swim');
          setPhase('cruise');
          setSpeed(CRUISE_SPEED);
        }
      }

      if (phaseRef.current === 'burst' && now >= burstUntilRef.current && !busy) {
        setPhase('cruise');
        setSwimTag('swim1');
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
        const target = tankH * (0.35 + (index % 3) * 0.1);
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
  }, [enabled, tankW, tankH, fishW, fishH, index, requestTurn, requestStance, setSpeed]);

  return {
    x,
    y,
    facing,
    action,
    phase,
    animFps,
    activeTag,
    tagDef,
    atlas,
    fishW,
    fishH,
    awaitNeutral,
    neutralLocalFrame: SHARED_NEUTRAL_LOCAL_FRAME,
    onComplete,
    onNeutral,
  };
}
