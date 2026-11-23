import { EmptyState } from "@/components/empty-state";
import { useCatches } from "@/hooks/use-catches";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { Link } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
  useColorScheme,
} from "react-native";

function formatCatchDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function EncyclopediaScreen() {
  useColorScheme();
  const { catches, loading, error } = useCatches();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.systemBackground,
        }}
      >
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (error) {
    return (
      <EmptyState title="載入失敗" message={error} />
    );
  }

  if (catches.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
        <EmptyState
          title="圖鑑還是空的"
          message="到「紀錄」拍照或從相簿選一張，手動填魚種後就會出現在這裡。"
        />
      </View>
    );
  }

  return (
    <FlatList
      data={catches}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
      style={{ flex: 1, backgroundColor: colors.systemBackground }}
      renderItem={({ item }) => (
        <Link href={`/encyclopedia/${item.id}`} asChild>
          <Pressable
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: 14,
              padding: 12,
              borderRadius: 14,
              backgroundColor: colors.secondarySystemBackground,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Image
              source={{ uri: item.photoUri }}
              style={{ width: 72, height: 72, borderRadius: 10 }}
              contentFit="cover"
              transition={150}
            />
            <View style={{ flex: 1, justifyContent: "center", gap: 4 }}>
              <Text
                style={{
                  fontSize: 17,
                  fontWeight: "600",
                  color: colors.label,
                }}
                numberOfLines={1}
              >
                {item.species}
              </Text>
              <Text
                style={{ fontSize: 14, color: colors.secondaryLabel }}
                numberOfLines={1}
              >
                {formatCatchDate(item.createdAt)}
              </Text>
              {item.notes ? (
                <Text
                  style={{ fontSize: 14, color: colors.tertiaryLabel }}
                  numberOfLines={1}
                >
                  {item.notes}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </Link>
      )}
    />
  );
}
