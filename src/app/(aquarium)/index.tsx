import { AquariumTank, LAKE } from '@/components/aquarium/aquarium-tank';
import { EmptyState } from '@/components/empty-state';
import { useAquariumResidents } from '@/hooks/use-aquarium-residents';
import { colors } from '@/theme/colors';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, View, useColorScheme } from 'react-native';

export default function AquariumScreen() {
  useColorScheme();
  const { residents, loading, error } = useAquariumResidents();
  const immersive = !loading && !error && residents.length > 0;

  return (
    <>
      <Stack.Screen
        options={{
          title: '魚缸',
          headerTintColor: immersive ? '#ffffff' : colors.label,
          headerTitleStyle: {
            color: immersive ? '#ffffff' : colors.label,
          },
          ...(Platform.OS !== 'ios'
            ? {
                headerStyle: {
                  backgroundColor: immersive ? LAKE.waterDeep : colors.systemBackground,
                },
              }
            : null),
        }}
      />
      <StatusBar style={immersive ? 'light' : 'dark'} />
      <AquariumBody residents={residents} loading={loading} error={error} immersive={immersive} />
    </>
  );
}

function AquariumBody({
  residents,
  loading,
  error,
  immersive,
}: {
  residents: ReturnType<typeof useAquariumResidents>['residents'];
  loading: boolean;
  error: string | null;
  immersive: boolean;
}) {
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (error) {
    return <EmptyState title="魚缸載入失敗" message={error} />;
  }

  if (!immersive) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title="魚缸還是空的"
          message="到「圖鑑」打開一筆漁獲紀錄，按「加入魚缸」即時產生像素動畫。之後打開魚缸只載入本機已存的 fish.png / fish.json，不會重新產生。"
        />
      </View>
    );
  }

  return <AquariumTank residents={residents} />;
}

const styles = {
  centered: {
    flex: 1 as const,
    backgroundColor: colors.systemBackground,
    justifyContent: 'center' as const,
  },
};
