import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useCurrentMember } from '@/navigation/CurrentMemberContext';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { initialsFor } from '@/utils/initials';
import { colors, font } from '@/theme/tokens';

const SIZE = 40;

/**
 * Your initials in a gold circle, top-right of every tab's header
 * (v2 design). Tapping it opens Settings. Replaces the gear icon that
 * used to exist on the Family Tree screen only.
 *
 * 40pt circle + 2pt hit slop on every side = 44pt tap target (Apple's
 * minimum).
 */
export default function HeaderAvatar() {
  const member = useCurrentMember();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      accessibilityHint="Opens settings for your account and family"
      hitSlop={2}
      onPress={() => navigation.navigate('Settings')}
      style={({ pressed }) => [styles.circle, pressed && styles.pressed]}
    >
      <Text style={styles.initials} numberOfLines={1} allowFontScaling={false}>
        {initialsFor(member?.display_name)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pressed: { opacity: 0.8 },
  initials: { fontFamily: font.brandHeavyFamily, fontSize: 14, color: colors.goldInk },
});
