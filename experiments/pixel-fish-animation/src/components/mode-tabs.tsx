import { Link, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const MODES = [
  { href: '/', label: 'Playground', match: (p: string) => p === '/' || p === '' },
  { href: '/aquarium', label: 'Aquarium', match: (p: string) => p.startsWith('/aquarium') },
] as const;

/**
 * Top-level lab mode switch: stance/action playground vs free aquarium.
 */
export function ModeTabs() {
  const pathname = usePathname();

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {MODES.map((m) => {
        const selected = m.match(pathname);
        return (
          <Link key={m.href} href={m.href} asChild>
            <Pressable
              style={StyleSheet.flatten([styles.tab, selected && styles.tabSelected])}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text
                style={StyleSheet.flatten([styles.tabText, selected && styles.tabTextSelected])}
              >
                {m.label}
              </Text>
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#d9ebe8',
  },
  tabSelected: {
    backgroundColor: '#1a3335',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a3335',
  },
  tabTextSelected: {
    color: '#e8f6f4',
  },
});
