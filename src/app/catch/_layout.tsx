import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';

export default function CatchLayout() {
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
            title: '紀錄',
            ...(Platform.OS === 'ios' ? { headerLargeTitle: true } : {}),
          }}
        />
        <Stack.Screen
          name="review"
          options={{
            title: '確認漁獲',
            presentation: 'modal',
          }}
        />
      </Stack>
      <StatusBar style="dark" />
    </>
  );
}
