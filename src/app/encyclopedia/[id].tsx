import { EmptyState } from '@/components/empty-state';
import { PrimaryButton } from '@/components/primary-button';
import { getAquariumResidentByCatchId, insertAquariumResident } from '@/data/aquarium';
import { persistGeneratedAtlas } from '@/data/aquarium-atlases';
import { notifyAquariumChanged } from '@/data/aquarium-events';
import { getCatchById } from '@/data/catches';
import type { AquariumResident, CatchRecord } from '@/data/types';
import {
  fishAnimationStatusMessage,
  generateFishAnimationForCatch,
} from '@/services/fishAnimation';
import { colors } from '@/theme/colors';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View, useColorScheme } from 'react-native';

function formatCatchDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('zh-TW', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function newResidentId(): string {
  return `aq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function EncyclopediaDetailScreen() {
  useColorScheme();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [record, setRecord] = useState<CatchRecord | null>(null);
  const [resident, setResident] = useState<AquariumResident | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setError('找不到這筆漁獲');
      setLoading(false);
      return;
    }
    try {
      const row = await getCatchById(db, id);
      setRecord(row);
      if (!row) {
        setError('這筆紀錄不存在或已被刪除');
        setResident(null);
        return;
      }
      const existing = await getAquariumResidentByCatchId(db, id);
      setResident(existing);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法載入詳情');
    } finally {
      setLoading(false);
    }
  }, [db, id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await load();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const addToAquarium = async () => {
    if (!record || adding) return;
    setAdding(true);
    try {
      const existing = await getAquariumResidentByCatchId(db, record.id);
      if (existing) {
        setResident(existing);
        Alert.alert('已在魚缸裡', '這筆紀錄已經加入過魚缸了。', [
          { text: '查看魚缸', onPress: () => router.push('/') },
          { text: '好', style: 'cancel' },
        ]);
        return;
      }

      const generated = await generateFishAnimationForCatch({
        catchId: record.id,
        species: record.species,
      });

      const files = await persistGeneratedAtlas(generated.catchId, {
        pngBase64: generated.pngBase64,
        sheetJson: generated.sheetJson,
      });

      const created = await insertAquariumResident(db, {
        id: newResidentId(),
        catchId: generated.catchId,
        species: generated.species,
        sampleId: generated.sampleId,
        resolution: generated.resolution,
        atlasPngUri: files.atlasPngUri,
        atlasJsonUri: files.atlasJsonUri,
        createdAt: new Date().toISOString(),
      });
      setResident(created);
      notifyAquariumChanged();

      Alert.alert(
        '已加入魚缸',
        `已即時產生 ${generated.resolution} 動畫（${generated.generator} / ${generated.sampleId}）並存到本機。`,
        [
          { text: '查看魚缸', onPress: () => router.push('/') },
          { text: '繼續看紀錄', style: 'cancel' },
        ]
      );
    } catch (err) {
      Alert.alert('無法加入魚缸', fishAnimationStatusMessage(err));
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.systemBackground,
        }}
      >
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (error || !record) {
    return <EmptyState title="找不到紀錄" message={error ?? '請返回圖鑑重試'} />;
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
          style={{ width: '100%', aspectRatio: 1, backgroundColor: colors.brandMuted }}
          contentFit="cover"
          transition={200}
        />
        <View style={{ padding: 20, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>魚種</Text>
            <Text selectable style={{ fontSize: 28, fontWeight: '700', color: colors.label }}>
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
              <Text selectable style={{ fontSize: 17, lineHeight: 24, color: colors.label }}>
                {record.notes}
              </Text>
            </View>
          ) : null}

          {/* Record actions — currently only 「加入魚缸」; more buttons can hook here later. */}
          <View style={{ gap: 10, marginTop: 8 }}>
            <PrimaryButton
              label={resident ? '已在魚缸' : '加入魚缸'}
              loading={adding}
              disabled={Boolean(resident)}
              onPress={() => {
                void addToAquarium();
              }}
            />
            {resident ? (
              <PrimaryButton
                label="查看魚缸"
                variant="secondary"
                onPress={() => router.push('/')}
              />
            ) : (
              <Text style={{ fontSize: 13, color: colors.secondaryLabel, lineHeight: 18 }}>
                按下後會向後端即時產生 Aseprite 動畫（FISH_ATLAS_RESOLUTION，預設
                96×48），存到本機後再放進魚缸；打開魚缸只載入已產生的檔案。
              </Text>
            )}
          </View>
        </View>
      </ScrollView>
    </>
  );
}
