import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';

export default function EncyclopediaLayout() {
  return (
    <>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          ...Platform.select({
            ios: {
              headerTransparent: true,
              headerLargeTitleShadowVisible: false,
              headerLargeStyle: { backgroundColor: 'transparent' },
              headerBlurEffect: 'none',
            },
            default: {
              headerStyle: { backgroundColor: '#FFFFFF' },
            },
          }),
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: '圖鑑',
            ...(Platform.OS === 'ios' ? { headerLargeTitle: true } : {}),
          }}
        />
        <Stack.Screen
          name="[id]"
          options={{
            title: '漁獲詳情',
          }}
        />
      </Stack>
      <StatusBar style="dark" />
    </>
  );
}
