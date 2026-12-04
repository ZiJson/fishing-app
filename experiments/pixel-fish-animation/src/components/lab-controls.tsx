import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  fishSamples,
  LAB_FPS_OPTIONS,
  LAB_PLAYBACK,
  LAB_RESOLUTIONS,
  LAB_SCALE_OPTIONS,
} from "@/data/fish-sheet";
import type {
  LabFacing,
  LabPlaybackId,
  LabResolutionId,
  LabSampleId,
} from "@/types/entities";

type Props = {
  sample: LabSampleId;
  onSampleChange: (id: LabSampleId) => void;
  resolution: LabResolutionId;
  onResolutionChange: (id: LabResolutionId) => void;
  playback: LabPlaybackId;
  onPlaybackChange: (id: LabPlaybackId) => void;
  facing: LabFacing;
  onFacingChange: (facing: LabFacing) => void;
  fps: number;
  onFpsChange: (fps: number) => void;
  scale: number;
  onScaleChange: (scale: number) => void;
  playing: boolean;
  onPlayPause: () => void;
  onRestart: () => void;
  frameLabel: string;
};

const FACINGS: { id: LabFacing; label: string }[] = [
  { id: "left", label: "← Left" },
  { id: "right", label: "Right →" },
];

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function sampleChipLabel(id: LabSampleId): string {
  switch (id) {
    case "bass":
      return "Bass 大嘴黑鱸";
    case "bass-ai":
      return "Bass AI";
    case "trout-ai":
      return "Trout AI";
    default:
      return "Teal";
  }
}

export function LabControls({
  sample,
  onSampleChange,
  resolution,
  onResolutionChange,
  playback,
  onPlaybackChange,
  facing,
  onFacingChange,
  fps,
  onFpsChange,
  scale,
  onScaleChange,
  playing,
  onPlayPause,
  onRestart,
  frameLabel,
}: Props) {
  const singles = LAB_PLAYBACK.filter((p) => p.clipIds.length === 1);
  const combos = LAB_PLAYBACK.filter((p) => p.clipIds.length > 1);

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

      <Text style={styles.section}>Animation</Text>
      <View style={styles.row}>
        {singles.map((a) => (
          <Chip
            key={a.id}
            label={a.name}
            selected={playback === a.id}
            onPress={() => onPlaybackChange(a.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>Combo chain</Text>
      <View style={styles.row}>
        {combos.map((a) => (
          <Chip
            key={a.id}
            label={a.name}
            selected={playback === a.id}
            onPress={() => onPlaybackChange(a.id)}
          />
        ))}
      </View>

      <Text style={styles.section}>FPS</Text>
      <View style={styles.row}>
        {LAB_FPS_OPTIONS.map((v) => (
          <Chip key={v} label={`${v}`} selected={fps === v} onPress={() => onFpsChange(v)} />
        ))}
      </View>

      <Text style={styles.section}>Scale</Text>
      <View style={styles.row}>
        {LAB_SCALE_OPTIONS.map((v) => (
          <Chip
            key={v}
            label={`${v}×`}
            selected={scale === v}
            onPress={() => onScaleChange(v)}
          />
        ))}
      </View>

      <View style={[styles.row, styles.actions]}>
        <Pressable style={styles.actionBtn} onPress={onPlayPause}>
          <Text style={styles.actionText}>{playing ? "Pause" : "Play"}</Text>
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
    width: "100%",
    maxWidth: 420,
  },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3d5a5c",
    marginTop: 4,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#d9ebe8",
  },
  chipSelected: {
    backgroundColor: "#2e8b8c",
  },
  chipText: {
    fontSize: 15,
    color: "#1a3335",
    fontWeight: "500",
  },
  chipTextSelected: {
    color: "#f5fffe",
  },
  actions: {
    marginTop: 8,
  },
  actionBtn: {
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#1a3335",
  },
  actionText: {
    color: "#e8f6f4",
    fontSize: 16,
    fontWeight: "600",
  },
  meta: {
    marginTop: 4,
    fontSize: 13,
    color: "#5a787a",
    fontVariant: ["tabular-nums"],
  },
});
