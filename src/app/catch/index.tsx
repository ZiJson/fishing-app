import { PrimaryButton } from "@/components/primary-button";
import { setPendingPhotoUri } from "@/data/pending-photo";
import { colors } from "@/theme/colors";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from "react-native";

async function ensureCameraPermission(): Promise<boolean> {
  const current = await ImagePicker.getCameraPermissionsAsync();
  if (current.granted) {
    return true;
  }
  const requested = await ImagePicker.requestCameraPermissionsAsync();
  return requested.granted;
}

async function ensureLibraryPermission(): Promise<boolean> {
  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (current.granted) {
    return true;
  }
  const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return requested.granted;
}

export default function CatchCaptureScreen() {
  useColorScheme();
  const [busy, setBusy] = useState(false);

  const openReview = (uri: string) => {
    setPendingPhotoUri(uri);
    router.push("/catch/review");
  };

  const takePhoto = async () => {
    setBusy(true);
    try {
      const granted = await ensureCameraPermission();
      if (!granted) {
        Alert.alert(
          "需要相機權限",
          "請在系統設定開啟相機權限，或改用相簿選取照片。",
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: false,
        exif: false,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        openReview(result.assets[0].uri);
      }
    } catch (err) {
      Alert.alert(
        "無法開啟相機",
        err instanceof Error
          ? `${err.message}\n\n模擬器若無相機，請改用「從相簿選擇」。`
          : "模擬器若無相機，請改用「從相簿選擇」。",
      );
    } finally {
      setBusy(false);
    }
  };

  const pickFromLibrary = async () => {
    setBusy(true);
    try {
      const granted = await ensureLibraryPermission();
      if (!granted) {
        Alert.alert(
          "需要相簿權限",
          "請在系統設定允許存取照片，才能從相簿加入漁獲。",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: false,
        exif: false,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        openReview(result.assets[0].uri);
      }
    } catch (err) {
      Alert.alert(
        "無法開啟相簿",
        err instanceof Error ? err.message : "請稍後再試",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        flexGrow: 1,
        padding: 20,
        gap: 24,
        justifyContent: "center",
      }}
      style={{ flex: 1, backgroundColor: colors.systemBackground }}
    >
      <View style={{ gap: 8 }}>
        <Text
          style={{
            fontSize: 28,
            fontWeight: "700",
            color: colors.label,
          }}
        >
          拍下這條魚
        </Text>
        <Text
          style={{
            fontSize: 16,
            lineHeight: 22,
            color: colors.secondaryLabel,
          }}
        >
          先拍照或從相簿選圖，接著填魚種與備註，就會存進本機圖鑑。目前不需 AI。
        </Text>
      </View>

      <View style={{ gap: 12 }}>
        <PrimaryButton
          label="開啟相機"
          loading={busy}
          onPress={() => {
            void takePhoto();
          }}
        />
        <PrimaryButton
          label="從相簿選擇"
          variant="secondary"
          disabled={busy}
          onPress={() => {
            void pickFromLibrary();
          }}
        />
      </View>
    </ScrollView>
  );
}
