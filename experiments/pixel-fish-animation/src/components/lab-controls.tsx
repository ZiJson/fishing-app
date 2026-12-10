import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  fishSamples,
  IDLE_TAGS,
  LAB_ACTIONS,
  LAB_FPS_OPTIONS,
  LAB_LOOP_MODES,
  LAB_RESOLUTIONS,
  LAB_SCALE_OPTIONS,
  LAB_SPEED_OPTIONS,
  LAB_STANCES,
  SWIM_TAGS,
  TURN_TAGS,
} from '@/data/fish-sheet';
import type { LoopMode } from '@/types/aseprite';
import type {
  IdleVariantId,
  LabActionId,
  LabFacing,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  SwimVariantId,
  TurnVariantId,
} from '@/types/entities';

type Props = {
  sample: LabSampleId;
  onSampleChange: (id: LabSampleId) => void;
  resolution: LabResolutionId;
  onResolutionChange: (id: LabResolutionId) => void;
  stance: LabStanceId;
  onStanceChange: (id: LabStanceId) => void;
  idleTag: IdleVariantId;
  onIdleTagChange: (id: IdleVariantId) => void;
  swimTag: SwimVariantId;
  onSwimTagChange: (id: SwimVariantId) => void;
  turnTag: TurnVariantId;
  onTurnTagChange: (id: TurnVariantId) => void;
  action: LabActionId | null;
  onActionPress: (id: LabActionId) => void;
  actionLocked: boolean;
  facing: LabFacing;
  onFacingChange: (facing: LabFacing) => void;
  fps: number | null;
  onFpsChange: (fps: number | null) => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  loopMode: LoopMode;
  onLoopModeChange: (mode: LoopMode) => void;
  scale: number;
  onScaleChange: (scale: number) => void;
  playing: boolean;
  onPlayPause: () => void;
  onRestart: () => void;
  onSeek: (localFrame: number) => void;
  frameLabel: string;
};

const FACINGS: { id: LabFacing; label: string }[] = [
  { id: 'left', label: '← Left' },
  { id: 'right', label: 'Right →' },
];

function Chip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
    >
      <Text
        style={[
          styles.chipText,
          selected && styles.chipTextSelected,
          disabled && styles.chipTextDisabled,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function sampleChipLabel(id: LabSampleId): string {
  switch (id) {
    case 'bass-ai':
      return 'Bass AI';
    case 'trout-ai':
      return 'Trout AI';
    case 'snakehead-ai':
      return 'Snakehead AI';
    default:
      return id;
  }
}

export function LabControls({
  sample,
  onSampleChange,
  resolution,
  onResolutionChange,
  stance,
  onStanceChange,
  idleTag,
  onIdleTagChange,
  swimTag,
  onSwimTagChange,
  turnTag,
  onTurnTagChange,
  action,
  onActionPress,
  actionLocked,
  facing,
  onFacingChange,
  fps,
  onFpsChange,
  speed,
  onSpeedChange,
  loopMode,
  onLoopModeChange,
  scale,
  onScaleChange,
  playing,
  onPlayPause,
  onRestart,
  onSeek,
  frameLabel,
}: Props) {
  return (
    <View style={styles.root}>
      <Text style={styles.section}>Fish sample</Text>
      <View style={styles.row}>
        {fishSamples.map((s) => (
          <Chip
            key={s.id}
            label={sampleChipLabel(s.id)}
            selected={sample === s.id}
            onPress={() => onSampleChange(s.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>Resolution</Text>
      <View style={styles.row}>
        {LAB_RESOLUTIONS.map((r) => (
          <Chip
            key={r.id}
            label={r.label}
            selected={resolution === r.id}
            onPress={() => onResolutionChange(r.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>Facing</Text>
      <View style={styles.row}>
        {FACINGS.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            selected={facing === f.id}
            onPress={() => onFacingChange(f.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>Stance 常駐</Text>
      <View style={styles.row}>
        {LAB_STANCES.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            selected={stance === s.id}
            onPress={() => onStanceChange(s.id)}
          />
        ))}
      </View>

      {stance === 'idle' ? (
        <>
          <Text style={styles.section}>Idle tag</Text>
          <View style={styles.row}>
            {IDLE_TAGS.map((v) => (
              <Chip
                key={v.id}
                label={`${v.name} · ${v.label}`}
                selected={idleTag === v.id}
                onPress={() => onIdleTagChange(v.id as IdleVariantId)}
              />
            ))}
          </View>
        </>
      ) : (
        <>
          <Text style={styles.section}>Swim tag</Text>
          <View style={styles.row}>
            {SWIM_TAGS.map((v) => (
              <Chip
                key={v.id}
                label={`${v.name} · ${v.label}`}
                selected={swimTag === v.id}
                onPress={() => onSwimTagChange(v.id as SwimVariantId)}
              />
            ))}
          </View>
        </>
      )}

      <Text style={styles.section}>Action 一般</Text>
      <View style={styles.row}>
        {LAB_ACTIONS.map((a) => (
          <Chip
            key={a.id}
            label={action === a.id ? `${a.label}…` : a.label}
            selected={action === a.id}
            disabled={actionLocked}
            onPress={() => onActionPress(a.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>Turn tag</Text>
      <View style={styles.row}>
        {TURN_TAGS.map((v) => (
          <Chip
            key={v.id}
            label={`${v.name} · ${v.label}`}
            selected={turnTag === v.id}
            disabled={actionLocked}
            onPress={() => onTurnTagChange(v.id as TurnVariantId)}
          />
        ))}
      </View>

      <Text style={styles.section}>FPS (override JSON duration)</Text>
      <View style={styles.row}>
        <Chip label="JSON" selected={fps == null} onPress={() => onFpsChange(null)} />
        {LAB_FPS_OPTIONS.map((v) => (
          <Chip key={v} label={`${v}`} selected={fps === v} onPress={() => onFpsChange(v)} />
        ))}
      </View>

      <Text style={styles.section}>Speed</Text>
      <View style={styles.row}>
        {LAB_SPEED_OPTIONS.map((v) => (
          <Chip key={v} label={`${v}×`} selected={speed === v} onPress={() => onSpeedChange(v)} />
        ))}
      </View>

      <Text style={styles.section}>Loop (stance)</Text>
      <View style={styles.row}>
        {LAB_LOOP_MODES.map((m) => (
          <Chip key={m} label={m} selected={loopMode === m} onPress={() => onLoopModeChange(m)} />
        ))}
      </View>

      <Text style={styles.section}>Scale</Text>
      <View style={styles.row}>
        {LAB_SCALE_OPTIONS.map((v) => (
          <Chip key={v} label={`${v}×`} selected={scale === v} onPress={() => onScaleChange(v)} />
        ))}
      </View>

      <Text style={styles.section}>Seek</Text>
      <View style={styles.row}>
        {[0, 1, 2, 3].map((lf) => (
          <Chip key={lf} label={`f${lf}`} selected={false} onPress={() => onSeek(lf)} />
        ))}
      </View>

      <View style={[styles.row, styles.transport]}>
        <Pressable style={styles.actionBtn} onPress={onPlayPause}>
          <Text style={styles.actionText}>{playing ? 'Pause' : 'Play'}</Text>
        </Pressable>
        <Pressable style={styles.actionBtn} onPress={onRestart}>
          <Text style={styles.actionText}>Restart</Text>
        </Pressable>
      </View>

      <Text style={styles.meta}>{frameLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 10,
    width: '100%',
    maxWidth: 420,
  },
  section: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3d5a5c',
    marginTop: 4,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#d9ebe8',
  },
  chipSelected: {
    backgroundColor: '#2e8b8c',
  },
  chipDisabled: {
    opacity: 0.45,
  },
  chipText: {
    fontSize: 15,
    color: '#1a3335',
    fontWeight: '500',
  },
  chipTextSelected: {
    color: '#f5fffe',
  },
  chipTextDisabled: {
    color: '#5a787a',
  },
  transport: {
    marginTop: 8,
  },
  actionBtn: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#1a3335',
  },
  actionText: {
    color: '#e8f6f4',
    fontSize: 16,
    fontWeight: '600',
  },
  meta: {
    marginTop: 4,
    fontSize: 13,
    color: '#5a787a',
    fontVariant: ['tabular-nums'],
  },
});
