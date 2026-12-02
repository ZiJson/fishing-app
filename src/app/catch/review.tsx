import { PrimaryButton } from "@/components/primary-button";
import { persistCatchPhoto } from "@/data/catch-photos";
import { notifyCatchesChanged } from "@/data/catch-events";
import { insertCatch } from "@/data/catches";
import {
  clearPendingPhotoUri,
  getPendingPhotoUri,
} from "@/data/pending-photo";
import {
  identifySpeciesFromPhoto,
  speciesIdStatusMessage,
} from "@/services/speciesId";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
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
  const [identifying, setIdentifying] = useState(false);
  const [identifyHint, setIdentifyHint] = useState<string | null>(null);

  const userEditedSpeciesRef = useRef(false);
  const identifyAbortRef = useRef<AbortController | null>(null);
  const photoUriRef = useRef<string | null>(null);

  const runIdentify = useCallback(async (uri: string) => {
    identifyAbortRef.current?.abort();
    const controller = new AbortController();
    identifyAbortRef.current = controller;

    setIdentifying(true);
    setIdentifyHint(null);

    try {
      const suggestion = await identifySpeciesFromPhoto(uri, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        return;
      }
      if (!userEditedSpeciesRef.current) {
        setSpecies(suggestion.displayName);
      }
      setIdentifyHint(
        suggestion.confidenceNote
          ? `AI 建議：${suggestion.confidenceNote}`
          : "AI 已建議魚種，可直接修改。",
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      if (identifyAbortRef.current === controller) {
        setIdentifyHint(speciesIdStatusMessage(err));
      }
    } finally {
      if (identifyAbortRef.current === controller) {
        setIdentifying(false);
      }
    }
  }, []);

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

      const isNewPhoto = photoUriRef.current !== uri;
      photoUriRef.current = uri;
      setPhotoUri(uri);

      if (isNewPhoto) {
        userEditedSpeciesRef.current = false;
        setSpecies("");
        setIdentifyHint(null);
        void runIdentify(uri);
      }

      return () => {
        identifyAbortRef.current?.abort();
      };
    }, [runIdentify]),
  );

  const retryIdentify = () => {
    if (!photoUri || identifying) {
      return;
    }
    userEditedSpeciesRef.current = false;
    void runIdentify(photoUri);
  };

  const saveCatch = async () => {
    if (!photoUri) {
      return;
    }
    const trimmedSpecies = species.trim();
    if (!trimmedSpecies) {
      Alert.alert("請填魚種", "請確認或手動輸入魚種名稱後再儲存。");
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
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "600", color: colors.label }}>
            魚種
          </Text>
          {identifying ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <ActivityIndicator color={colors.brand} />
              <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>
                AI 辨識中…
              </Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={retryIdentify}
              hitSlop={8}
            >
              <Text
                style={{ fontSize: 13, color: colors.brand, fontWeight: "600" }}
              >
                重新辨識
              </Text>
            </Pressable>
          )}
        </View>
        <TextInput
          value={species}
          onChangeText={(text) => {
            userEditedSpeciesRef.current = true;
            setSpecies(text);
          }}
          placeholder="例如：黑鯛"
          placeholderTextColor={colors.tertiaryLabel}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving}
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
        {identifyHint ? (
          <Text
            style={{ fontSize: 13, lineHeight: 18, color: colors.secondaryLabel }}
          >
            {identifyHint}
          </Text>
        ) : null}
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
          editable={!saving}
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
        disabled={identifying}
        onPress={() => {
          void saveCatch();
        }}
      />
    </ScrollView>
  );
}
