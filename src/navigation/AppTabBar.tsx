import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { viewedMemberFromState, type NavStateLike } from '@/navigation/viewedMember';
import { colors, MIN_TAP } from '@/theme/tokens';

const TAB_ICONS: Record<string, { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = {
  Tree: { label: 'Tree', icon: 'family-tree' },
  Story: { label: 'Our Story', icon: 'book-open-page-variant' },
};

const BAR_HEIGHT = 60;
const PLUS_SIZE = 60;

/**
 * v2 bottom bar: Tree · centre ＋ · Our Story (approved mockups,
 * 2026-11-28). The ＋ is not a tab — it opens the Add Car screen on top
 * of whatever you are looking at, pre-filled with the member on screen
 * (if any). This replaces the old third "Add Car" tab.
 */
export default function AppTabBar({ state, navigation, descriptors }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const openAddCar = () => {
    const member = viewedMemberFromState(state as unknown as NavStateLike);
    navigation.navigate('AddCar', member ? { member } : undefined);
  };

  const renderTab = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    if (!route) return null;
    const meta = TAB_ICONS[route.name] ?? { label: route.name, icon: 'circle-outline' as const };
    const focused = state.index === routeIndex;
    const tint = focused ? colors.primary : colors.muted;
    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
    };
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={descriptors[route.key]?.options.tabBarAccessibilityLabel ?? meta.label}
        onPress={onPress}
        style={styles.tab}
      >
        <MaterialCommunityIcons name={meta.icon} size={26} color={tint} />
        <Text style={[styles.label, { color: tint }, focused && styles.labelFocused]} numberOfLines={1}>
          {meta.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom, height: BAR_HEIGHT + insets.bottom }]}>
      {renderTab(0)}
      <View style={styles.plusSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a car"
          onPress={openAddCar}
          style={({ pressed }) => [styles.plus, pressed && styles.plusPressed]}
        >
          <MaterialCommunityIcons name="plus" size={30} color={colors.white} />
        </Pressable>
      </View>
      {renderTab(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.paperDeep,
    paddingTop: 6,
    overflow: 'visible',
  },
  tab: { width: 88, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 11, fontWeight: '600' },
  labelFocused: { fontWeight: '700' },
  plusSlot: { width: PLUS_SIZE + 8, alignItems: 'center' },
  plus: {
    width: PLUS_SIZE,
    height: PLUS_SIZE,
    marginTop: -26,
    borderRadius: PLUS_SIZE / 2,
    borderWidth: 4,
    borderColor: colors.paper,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  plusPressed: { transform: [{ scale: 0.96 }] },
});
