import { PrimaryButton } from "@/components/primary-button";
import { persistCatchPhoto } from "@/data/catch-photos";
import { notifyCatchesChanged } from "@/data/catch-events";
import { insertCatch } from "@/data/catches";
import {
  clearPendingPhotoUri,
  getPendingPhotoUri,
} from "@/data/pending-photo";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import {
  Alert,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";

function createCatchId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `catch_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function CatchReviewScreen() {
  useColorScheme();
  const db = useSQLiteContext();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [species, setSpecies] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const uri = getPendingPhotoUri();
      if (!uri) {
        Alert.alert("沒有照片", "請先拍照或從相簿選取。", [
          {
            text: "返回",
            onPress: () => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/catch");
              }
            },
          },
        ]);
        return;
      }
      setPhotoUri(uri);
    }, []),
  );

  const saveCatch = async () => {
    if (!photoUri) {
      return;
    }
    const trimmedSpecies = species.trim();
    if (!trimmedSpecies) {
      Alert.alert("請填魚種", "目前先手動輸入魚種名稱。");
      return;
    }

    setSaving(true);
    try {
      const id = createCatchId();
      const durableUri = await persistCatchPhoto(photoUri, id);
      await insertCatch(db, {
        id,
        photoUri: durableUri,
        species: trimmedSpecies,
        notes: notes.trim() || null,
        createdAt: new Date().toISOString(),
      });
      clearPendingPhotoUri();
      notifyCatchesChanged();
      router.replace(`/encyclopedia/${id}`);
    } catch (err) {
      Alert.alert(
        "儲存失敗",
        err instanceof Error ? err.message : "無法寫入本機資料，請再試一次。",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!photoUri) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.systemBackground,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: colors.secondaryLabel }}>載入照片中…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 40 }}
      style={{ flex: 1, backgroundColor: colors.systemBackground }}
    >
      <Image
        source={{ uri: photoUri }}
        style={{
          width: "100%",
          aspectRatio: 1,
          borderRadius: 16,
          backgroundColor: colors.brandMuted,
        }}
        contentFit="cover"
      />

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: colors.label }}>
          魚種
        </Text>
        <TextInput
          value={species}
          onChangeText={setSpecies}
          placeholder="例如：黑鯛"
          placeholderTextColor={colors.tertiaryLabel}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            borderWidth: 1,
            borderColor: colors.separator,
            backgroundColor: colors.secondarySystemBackground,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            fontSize: 17,
            color: colors.label,
          }}
        />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: colors.label }}>
          備註（選填）
        </Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="釣點、餌、天氣…"
          placeholderTextColor={colors.tertiaryLabel}
          multiline
          textAlignVertical="top"
          style={{
            borderWidth: 1,
            borderColor: colors.separator,
            backgroundColor: colors.secondarySystemBackground,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            minHeight: 100,
            fontSize: 17,
            color: colors.label,
          }}
        />
      </View>

      <PrimaryButton
        label="儲存到圖鑑"
        loading={saving}
        onPress={() => {
          void saveCatch();
        }}
      />
    </ScrollView>
  );
}
