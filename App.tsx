import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';

import RootNavigator from '@/navigation/RootNavigator';
import { FamilyProvider } from '@/state/FamilyProvider';
import { supabaseConfigError } from '@/lib/supabase';
import { appFonts } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export default function App() {
  // Load the v2 display font before the first screen draws, so titles do
  // not flash in the system font and then jump. If loading fails (e.g.
  // no network on a web visit), carry on: every style falls back to the
  // system font, which is ugly-but-usable rather than a blank screen.
  const [fontsLoaded, fontError] = useFonts(appFonts);
  if (fontError) console.warn('Display font failed to load; using system font.', fontError);
  if (!fontsLoaded && !fontError) {
    return <View style={styles.fontLoading} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        {supabaseConfigError ? (
          <View style={styles.errorScreen}>
            <Text style={styles.errorTitle}>Configuration error</Text>
            <Text style={styles.errorMessage}>{supabaseConfigError}</Text>
          </View>
        ) : (
          // One shared family for the whole app (v2 slice 7). Above
          // RootNavigator so onboarding is inside it too.
          <FamilyProvider>
            <RootNavigator />
          </FamilyProvider>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fontLoading: { flex: 1, backgroundColor: colors.paper },
  errorScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#FEF2F2',
  },
  errorTitle: { fontSize: 20, fontWeight: '800', color: '#B91C1C', marginBottom: 12 },
  errorMessage: { fontSize: 14, color: '#7F1D1D', lineHeight: 21, textAlign: 'center', maxWidth: 480 },
});
