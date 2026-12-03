import { Text, View, useColorScheme } from 'react-native';

import { colors } from '@/theme/colors';

type EmptyStateProps = {
  title: string;
  message: string;
};

export function EmptyState({ title, message }: EmptyStateProps) {
  useColorScheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 8,
      }}
    >
      <Text
        style={{
          fontSize: 20,
          fontWeight: '600',
          color: colors.label,
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontSize: 16,
          lineHeight: 22,
          color: colors.secondaryLabel,
          textAlign: 'center',
        }}
      >
        {message}
      </Text>
    </View>
  );
}
