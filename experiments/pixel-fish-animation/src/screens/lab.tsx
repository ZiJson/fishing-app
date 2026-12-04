import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LabControls } from '@/components/lab-controls';
import { ModeTabs } from '@/components/mode-tabs';
import { SpritePlayer } from '@/components/sprite-player';
import {
  DEFAULT_RESOLUTION,
  DEFAULT_SAMPLE,
  DEFAULT_STANCE,
  getActionClip,
  getStanceClip,
  samplesById,
} from '@/data/fish-sheet';
import { useSpriteAnimation } from '@/hooks/use-sprite-animation';
import type {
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

export function LabScreen() {
  const [sample, setSample] = useState<LabSampleId>(DEFAULT_SAMPLE);
  const [resolution, setResolution] = useState<LabResolutionId>(DEFAULT_RESOLUTION);
  const [stance, setStance] = useState<LabStanceId>(DEFAULT_STANCE);
  const [idleVariant, setIdleVariant] = useState<IdleVariantId>('idle1');
  const [swimVariant, setSwimVariant] = useState<SwimVariantId>('swim1');
  const [turnVariant, setTurnVariant] = useState<TurnVariantId>('turn1');
  /**
   * Desired stance while waiting for neutral handoff, or queued during an action.
   * Applied when the current clip reaches its rest pose / action completes.
   */
  const [pendingStance, setPendingStance] = useState<LabStanceId | null>(null);
  /** Action waiting for current stance to reach neutral before starting. */
  const [pendingAction, setPendingAction] = useState<LabActionId | null>(null);
  const [action, setAction] = useState<LabActionId | null>(null);
  const [facing, setFacing] = useState<LabFacing>('right');
  const [fps, setFps] = useState(10);
  const [scale, setScale] = useState(8);
  const [playing, setPlaying] = useState(true);

  const activeClip = useMemo(
    () =>
      action != null
        ? getActionClip(action, turnVariant)
        : getStanceClip(stance, idleVariant, swimVariant),
    [action, stance, idleVariant, swimVariant, turnVariant]
  );
  const sheets = samplesById[sample].sheets[resolution];
  const sprite = sheets[activeClip.action];
  const sampleMeta = samplesById[sample];
  /** Lock further general actions while one is playing or settling into start. */
  const actionLocked = action != null || pendingAction != null;
  const displayStance = pendingStance ?? stance;
  /** Wait out to rest pose before stance↔stance or starting an action. */
  const awaitNeutral =
    action == null &&
    (pendingAction != null || (pendingStance != null && pendingStance !== stance));

  const finishAction = useCallback((finished: AnimationClip) => {
    if (finished.flipFacingOnComplete) {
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
    (_clip: AnimationClip, _localFrame: number) => {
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

  const { localFrame, sheetFrame, restart, isOnNeutral } = useSpriteAnimation({
    clip: activeClip,
    fpsOverride: fps,
    playing,
    onComplete: finishAction,
    awaitNeutral,
    onNeutral,
  });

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

  const onIdleVariantChange = useCallback(
    (id: IdleVariantId) => {
      setIdleVariant(id);
      if (stance !== 'idle' && action == null && pendingAction == null) {
        setPendingStance('idle');
      }
      setPlaying(true);
    },
    [stance, action, pendingAction]
  );

  const onSwimVariantChange = useCallback(
    (id: SwimVariantId) => {
      setSwimVariant(id);
      if (stance !== 'swim' && action == null && pendingAction == null) {
        setPendingStance('swim');
      }
      setPlaying(true);
    },
    [stance, action, pendingAction]
  );

  const onTurnVariantChange = useCallback((id: TurnVariantId) => {
    setTurnVariant(id);
  }, []);

  const onActionPress = useCallback(
    (id: LabActionId) => {
      if (action != null || pendingAction != null) return;
      setPendingAction(id);
      setPlaying(true);
    },
    [action, pendingAction]
  );

  const onSampleChange = useCallback((id: LabSampleId) => {
    setSample(id);
    setPlaying(true);
  }, []);

  const onResolutionChange = useCallback((id: LabResolutionId) => {
    setResolution(id);
    if (id === '96x48') setScale((s) => Math.min(s, 4));
    else if (id === '64x32') setScale((s) => Math.min(s, 6));
    setPlaying(true);
  }, []);

  const onFacingChange = useCallback((f: LabFacing) => {
    setFacing(f);
  }, []);

  const frameLabel = useMemo(() => {
    let mode: string;
    if (action != null) {
      mode = `action ${activeClip.name}${pendingStance ? ` · queued ${pendingStance}` : ''}`;
    } else if (pendingAction != null) {
      mode = `stance ${activeClip.name} · settle→${pendingAction}${isOnNeutral ? '' : '…'}`;
    } else if (pendingStance != null && pendingStance !== stance) {
      mode = `stance ${activeClip.name} · settle→${pendingStance}${isOnNeutral ? '' : '…'}`;
    } else {
      mode = `stance ${activeClip.name}`;
    }
    return `${sampleMeta.name} · ${sprite.frameWidth}×${sprite.frameHeight} · ${activeClip.action}-sheet · ${mode} · ${localFrame + 1}/${activeClip.frameCount} · sheet #${sheetFrame} · face ${facing} · ${fps} fps · ${scale}×`;
  }, [
    action,
    pendingAction,
    pendingStance,
    stance,
    isOnNeutral,
    sampleMeta.name,
    sprite.frameWidth,
    sprite.frameHeight,
    activeClip.name,
    activeClip.action,
    activeClip.frameCount,
    localFrame,
    sheetFrame,
    facing,
    fps,
    scale,
  ]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <ModeTabs />
          <Text style={styles.brand}>Pixel Fish Lab</Text>
          <Text style={styles.sub}>
            Playground · pose variants · stance / action · neutral handoff
          </Text>
        </View>

        <View style={styles.stage}>
          <View style={styles.water}>
            <SpritePlayer
              // Remount only when sample/resolution assets change — never on
              // stance/action, or the Image remount flashes mid-turn.
              key={`${sample}-${resolution}`}
              sheets={sheets}
              action={activeClip.action}
              sheetFrame={sheetFrame}
              scale={scale}
              facing={facing}
            />
          </View>
          <Text style={styles.hint}>
            {sampleMeta.description} · {activeClip.action}-sheet · variant {activeClip.id} · canvas{' '}
            {sprite.frameWidth}×{sprite.frameHeight}
          </Text>
        </View>

        <View style={styles.controls}>
          <LabControls
            sample={sample}
            onSampleChange={onSampleChange}
            resolution={resolution}
            onResolutionChange={onResolutionChange}
            stance={displayStance}
            onStanceChange={onStanceChange}
            idleVariant={idleVariant}
            onIdleVariantChange={onIdleVariantChange}
            swimVariant={swimVariant}
            onSwimVariantChange={onSwimVariantChange}
            turnVariant={turnVariant}
            onTurnVariantChange={onTurnVariantChange}
            action={action ?? pendingAction}
            onActionPress={onActionPress}
            actionLocked={actionLocked}
            facing={facing}
            onFacingChange={onFacingChange}
            fps={fps}
            onFpsChange={setFps}
            scale={scale}
            onScaleChange={setScale}
            playing={playing}
            onPlayPause={() => setPlaying((p) => !p)}
            onRestart={() => {
              restart();
              setPlaying(true);
            }}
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
