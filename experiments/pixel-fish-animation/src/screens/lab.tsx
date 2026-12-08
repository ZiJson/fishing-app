import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AsepritePlayer, type AsepritePlayerHandle } from '@/components/aseprite-player';
import { LabControls } from '@/components/lab-controls';
import { ModeTabs } from '@/components/mode-tabs';
import {
  actionTag,
  DEFAULT_RESOLUTION,
  DEFAULT_SAMPLE,
  DEFAULT_STANCE,
  getAtlas,
  getTagDef,
  samplesById,
  SHARED_NEUTRAL_LOCAL_FRAME,
  stanceTag,
} from '@/data/fish-sheet';
import type { LoopMode } from '@/types/aseprite';
import type {
  IdleVariantId,
  LabActionId,
  LabFacing,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  PoseTagId,
  SwimVariantId,
  TurnVariantId,
} from '@/types/entities';

export function LabScreen() {
  const playerRef = useRef<AsepritePlayerHandle>(null);

  const [sample, setSample] = useState<LabSampleId>(DEFAULT_SAMPLE);
  const [resolution, setResolution] = useState<LabResolutionId>(DEFAULT_RESOLUTION);
  const [stance, setStance] = useState<LabStanceId>(DEFAULT_STANCE);
  const [idleTag, setIdleTag] = useState<IdleVariantId>('idle1');
  const [swimTag, setSwimTag] = useState<SwimVariantId>('swim1');
  const [turnTag, setTurnTag] = useState<TurnVariantId>('turn1');
  const [pendingStance, setPendingStance] = useState<LabStanceId | null>(null);
  const [pendingAction, setPendingAction] = useState<LabActionId | null>(null);
  const [action, setAction] = useState<LabActionId | null>(null);
  const [facing, setFacing] = useState<LabFacing>('right');
  const [fps, setFps] = useState<number | null>(10);
  const [speed, setSpeed] = useState(1);
  const [loopMode, setLoopMode] = useState<LoopMode>('loop');
  const [scale, setScale] = useState(8);
  const [playing, setPlaying] = useState(true);
  const [localFrame, setLocalFrame] = useState(0);

  const activeTag: PoseTagId = useMemo(
    () => (action != null ? actionTag(action, turnTag) : stanceTag(stance, idleTag, swimTag)),
    [action, stance, idleTag, swimTag, turnTag]
  );
  const tagDef = getTagDef(activeTag);
  const effectiveLoop: LoopMode = action != null ? 'once' : loopMode;
  const atlas = getAtlas(sample, resolution);
  const sampleMeta = samplesById[sample];
  const actionLocked = action != null || pendingAction != null;
  const displayStance = pendingStance ?? stance;
  const awaitNeutral =
    action == null &&
    (pendingAction != null || (pendingStance != null && pendingStance !== stance));

  const finishAction = useCallback((finishedTag: string) => {
    const def = getTagDef(finishedTag as PoseTagId);
    if (def.flipFacingOnComplete) {
      setFacing((f) => (f === 'right' ? 'left' : 'right'));
    }
    setPendingStance((queued) => {
      if (queued != null) setStance(queued);
      return null;
    });
    setPendingAction(null);
    setAction(null);
    setPlaying(true);
  }, []);

  const onNeutral = useCallback(
    (_tag: string, _lf: number) => {
      if (pendingAction != null) {
        const next = pendingAction;
        setPendingAction(null);
        setAction(next);
        setPlaying(true);
        return;
      }
      if (pendingStance != null && pendingStance !== stance) {
        const next = pendingStance;
        setPendingStance(null);
        setStance(next);
        setPlaying(true);
      }
    },
    [pendingAction, pendingStance, stance]
  );

  const onStanceChange = useCallback(
    (id: LabStanceId) => {
      if (action != null || pendingAction != null) {
        setPendingStance(id);
        return;
      }
      if (id === stance) {
        setPendingStance(null);
        return;
      }
      setPendingStance(id);
      setPlaying(true);
    },
    [action, pendingAction, stance]
  );

  const onIdleTagChange = useCallback(
    (id: IdleVariantId) => {
      setIdleTag(id);
      if (stance !== 'idle' && action == null && pendingAction == null) {
        setPendingStance('idle');
      }
      setPlaying(true);
    },
    [stance, action, pendingAction]
  );

  const onSwimTagChange = useCallback(
    (id: SwimVariantId) => {
      setSwimTag(id);
      if (stance !== 'swim' && action == null && pendingAction == null) {
        setPendingStance('swim');
      }
      setPlaying(true);
    },
    [stance, action, pendingAction]
  );

  const onActionPress = useCallback(
    (id: LabActionId) => {
      if (action != null || pendingAction != null) return;
      setPendingAction(id);
      setPlaying(true);
    },
    [action, pendingAction]
  );

  const frameLabel = useMemo(() => {
    let mode: string;
    if (action != null) {
      mode = `action ${tagDef.name}${pendingStance ? ` · queued ${pendingStance}` : ''}`;
    } else if (pendingAction != null) {
      mode = `stance ${tagDef.name} · settle→${pendingAction}`;
    } else if (pendingStance != null && pendingStance !== stance) {
      mode = `stance ${tagDef.name} · settle→${pendingStance}`;
    } else {
      mode = `stance ${tagDef.name}`;
    }
    const fpsLabel = fps != null ? `${fps} fps` : 'json-duration';
    return `${sampleMeta.name} · ${atlas.frameWidth}×${atlas.frameHeight} · tag ${activeTag} · ${mode} · ${localFrame + 1}/${atlas.sheet.tags[activeTag] ? atlas.sheet.tags[activeTag].to - atlas.sheet.tags[activeTag].from + 1 : '?'} · face ${facing} · ${fpsLabel} · speed ${speed}× · ${effectiveLoop} · ${scale}×`;
  }, [
    action,
    pendingAction,
    pendingStance,
    stance,
    tagDef.name,
    sampleMeta.name,
    atlas,
    activeTag,
    localFrame,
    facing,
    fps,
    speed,
    effectiveLoop,
    scale,
  ]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <ModeTabs />
          <Text style={styles.brand}>Pixel Fish Lab</Text>
          <Text style={styles.sub}>
            Aseprite atlas · custom player · pose tags · neutral handoff
          </Text>
        </View>

        <View style={styles.stage}>
          <View style={styles.water}>
            <AsepritePlayer
              ref={playerRef}
              key={`${sample}-${resolution}`}
              source={atlas.source}
              sheet={atlas.sheet}
              tag={activeTag}
              playing={playing}
              loopMode={effectiveLoop}
              speed={speed}
              fpsOverride={fps}
              scale={scale}
              facing={facing}
              awaitNeutral={awaitNeutral}
              neutralLocalFrame={SHARED_NEUTRAL_LOCAL_FRAME}
              onNeutral={onNeutral}
              onComplete={finishAction}
              onFrame={(lf) => setLocalFrame(lf)}
            />
          </View>
          <Text style={styles.hint}>
            {sampleMeta.description} · fish.json tags · {activeTag} · canvas {atlas.frameWidth}×
            {atlas.frameHeight}
          </Text>
        </View>

        <View style={styles.controls}>
          <LabControls
            sample={sample}
            onSampleChange={(id) => {
              setSample(id);
              setPlaying(true);
            }}
            resolution={resolution}
            onResolutionChange={(id) => {
              setResolution(id);
              if (id === '96x48') setScale((s) => Math.min(s, 4));
              else if (id === '64x32') setScale((s) => Math.min(s, 6));
              setPlaying(true);
            }}
            stance={displayStance}
            onStanceChange={onStanceChange}
            idleTag={idleTag}
            onIdleTagChange={onIdleTagChange}
            swimTag={swimTag}
            onSwimTagChange={onSwimTagChange}
            turnTag={turnTag}
            onTurnTagChange={setTurnTag}
            action={action ?? pendingAction}
            onActionPress={onActionPress}
            actionLocked={actionLocked}
            facing={facing}
            onFacingChange={setFacing}
            fps={fps}
            onFpsChange={setFps}
            speed={speed}
            onSpeedChange={setSpeed}
            loopMode={loopMode}
            onLoopModeChange={setLoopMode}
            scale={scale}
            onScaleChange={setScale}
            playing={playing}
            onPlayPause={() => setPlaying((p) => !p)}
            onRestart={() => {
              playerRef.current?.seekFrame(0);
              setPlaying(true);
            }}
            onSeek={(lf) => playerRef.current?.seekFrame(lf)}
            frameLabel={frameLabel}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#e7f3f1',
  },
  scroll: {
    paddingBottom: 32,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 4,
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    color: '#143032',
    letterSpacing: -0.5,
  },
  sub: {
    fontSize: 14,
    color: '#4a6a6c',
  },
  stage: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 12,
  },
  water: {
    width: '100%',
    maxWidth: 720,
    minHeight: 280,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    backgroundColor: '#7eb8c4',
    borderBottomWidth: 3,
    borderBottomColor: '#5a9aaa',
  },
  hint: {
    fontSize: 12,
    color: '#5a787a',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  controls: {
    paddingHorizontal: 20,
    alignItems: 'center',
  },
});
