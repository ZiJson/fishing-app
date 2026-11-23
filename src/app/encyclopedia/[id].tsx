import { EmptyState } from "@/components/empty-state";
import { getCatchById } from "@/data/catches";
import type { CatchRecord } from "@/data/types";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from "react-native";

function formatCatchDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function EncyclopediaDetailScreen() {
  useColorScheme();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [record, setRecord] = useState<CatchRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!id) {
        setError("找不到這筆漁獲");
        setLoading(false);
        return;
      }
      try {
        const row = await getCatchById(db, id);
        if (!cancelled) {
          setRecord(row);
          if (!row) {
            setError("這筆紀錄不存在或已被刪除");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "無法載入詳情");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [db, id]);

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

  if (error || !record) {
    return <EmptyState title="找不到紀錄" message={error ?? "請返回圖鑑重試"} />;
  }

  return (
    <>
      <Stack.Screen options={{ title: record.species }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 40 }}
        style={{ flex: 1, backgroundColor: colors.systemBackground }}
      >
        <Image
          source={{ uri: record.photoUri }}
          style={{ width: "100%", aspectRatio: 1, backgroundColor: colors.brandMuted }}
          contentFit="cover"
          transition={200}
        />
        <View style={{ padding: 20, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>魚種</Text>
            <Text
              selectable
              style={{ fontSize: 28, fontWeight: "700", color: colors.label }}
            >
              {record.species}
            </Text>
          </View>

          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>時間</Text>
            <Text selectable style={{ fontSize: 17, color: colors.label }}>
              {formatCatchDate(record.createdAt)}
            </Text>
          </View>

          {record.notes ? (
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>備註</Text>
              <Text
                selectable
                style={{ fontSize: 17, lineHeight: 24, color: colors.label }}
              >
                {record.notes}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}
