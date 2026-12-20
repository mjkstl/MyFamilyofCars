import React, { useState } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer, createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { useFamilyStore } from '@/state/FamilyProvider';
import OnboardingScreen from '@/screens/OnboardingScreen';
import MyTreeScreen from '@/screens/MyTreeScreen';
import MemberEditScreen from '@/screens/MemberEditScreen';
import AddCarScreen from '@/screens/AddCarScreen';
import CarReorderScreen from '@/screens/CarReorderScreen';
import StorybookScreen from '@/screens/StorybookScreen';
import PrintPreviewScreen from '@/screens/PrintPreviewScreen';
import SettingsScreen from '@/screens/SettingsScreen';
import HeaderAvatar from '@/components/HeaderAvatar';
import AppTabBar from '@/navigation/AppTabBar';
import { colors, font } from '@/theme/tokens';
import type { Car, Member } from '@/types/database';
import type { OnboardingKind } from '@/utils/onboarding';

export type TreeStackParamList = {
  TreeHome: undefined;
  // carId (optional): open on that car instead of the first (Our Story).
  MemberCarousel: { member: Member; carId?: string };
};

export type StoryStackParamList = {
  Storybook: undefined;
  PrintPreview: undefined;
  // carId (optional): open on that car instead of the first (Our Story).
  MemberCarousel: { member: Member; carId?: string };
};

// Screens reachable from EVERY tab live once at the ROOT level instead of
// being copied into each tab's stack. React Navigation's navigate()
// bubbles an unresolved route name up to parent navigators, so a plain
// navigation.navigate('Settings') from deep inside any tab finds it here.
//   ReorderCars — from Family Tree and a member's carousel
//   Settings    — from the avatar in every header (v2)
//   AddCar      — v2 slice 2: the ONLY add/edit car route.
//                 ＋ in the tab bar → { member? } (absent → yourself),
//                 a car's Edit link → { member, car } (edit mode).
//                 Adding slides up as a sheet; editing pushes a page.
// Tab routes. Typed so Settings (a root screen) can open a member's cars
// inside the Tree tab: navigate('MainTabs', { screen: 'Tree', params:
// { screen: 'MemberCarousel', params: { member } } }).
export type MainTabParamList = {
  Tree: NavigatorScreenParams<TreeStackParamList> | undefined;
  Story: NavigatorScreenParams<StoryStackParamList> | undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  ReorderCars: { member: Member };
  Settings: undefined;
  // onboarding (v2 slice 6): the guided first car — "Skip" instead of
  // "Cancel", and the celebration card instead of the "car saved" screen.
  AddCar: { member?: Member; car?: Car; onboarding?: OnboardingKind } | undefined;
};

const Tab = createBottomTabNavigator();
const TreeStack = createNativeStackNavigator<TreeStackParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();
const StoryStack = createNativeStackNavigator<StoryStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** One header look for every stack: warm paper, navy Nunito title, no
 * hairline, and the avatar (→ Settings) on the right. */
const stackHeader: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.paper },
  headerShadowVisible: false,
  headerTintColor: colors.primaryDark,
  headerTitleStyle: { fontFamily: font.brandFamily, fontSize: font.title, color: colors.primaryDark },
  headerBackTitleVisible: false,
  headerRight: () => <HeaderAvatar />,
};

function addCarTitle(params: RootStackParamList['AddCar']): string {
  if (params?.car) return `Edit ${params.car.year} ${params.car.make} ${params.car.model}`;
  if (params?.onboarding) return 'Add your first car';
  return params?.member ? `Add a car for ${params.member.display_name}` : 'Add a car';
}

function TreeStackNavigator() {
  return (
    <TreeStack.Navigator screenOptions={stackHeader}>
      {/* Family Tree draws its own header (family name + avatar), so the
          stack header is hidden — showing both stacked two title bars. */}
      <TreeStack.Screen name="TreeHome" component={MyTreeScreen} options={{ title: 'Family Tree', headerShown: false }} />
      <TreeStack.Screen
        name="MemberCarousel"
        component={MemberEditScreen}
        options={({ route }) => ({ title: route.params.member.display_name })}
      />
    </TreeStack.Navigator>
  );
}

function StoryStackNavigator() {
  return (
    <StoryStack.Navigator screenOptions={stackHeader}>
      {/* v2 slice 4: the timeline draws its own title + avatar (mockup
          `hf-story`), like the Tree tab, so no native header here. */}
      <StoryStack.Screen name="Storybook" component={StorybookScreen} options={{ title: 'Our Story', headerShown: false }} />
      <StoryStack.Screen name="PrintPreview" component={PrintPreviewScreen} options={{ title: 'Create a keepsake' }} />
      <StoryStack.Screen
        name="MemberCarousel"
        component={MemberEditScreen}
        options={({ route }) => ({ title: route.params.member.display_name })}
      />
    </StoryStack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Tree"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <AppTabBar {...props} />}
    >
      <Tab.Screen name="Tree" component={TreeStackNavigator} options={{ title: 'Family Tree' }} />
      <Tab.Screen name="Story" component={StoryStackNavigator} options={{ title: 'Our Story' }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  // v2 slice 7: the ONE shared family store (FamilyProvider in App.tsx).
  // Screens read the same state through useCurrentFamily() /
  // useCurrentMember(), so a rename or new invite link shows everywhere.
  const { loading, family, currentMember, adopt } = useFamilyStore();
  // Set the moment onboarding completes: the app then opens the guided
  // first-car sheet (the real Add Car route, `onboarding` set) on top of
  // the tree, which ends on the celebration card (v2 slice 6).
  const [justOnboarded, setJustOnboarded] = useState<OnboardingKind | null>(null);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!family || !currentMember) {
    return (
      <OnboardingScreen
        onComplete={(kind, session) => {
          // Both updates land in one render: the tree mounts with the new
          // family and onReady opens the guided first car. No re-download
          // and no spinner flash (before slice 7 this re-read the family).
          setJustOnboarded(kind);
          adopt(session);
        }}
      />
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        if (justOnboarded && navigationRef.isReady()) {
          const kind = justOnboarded;
          setJustOnboarded(null);
          navigationRef.navigate('AddCar', { onboarding: kind });
        }
      }}
    >
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        <RootStack.Screen name="MainTabs" component={MainTabs} options={{ title: 'My Family of Cars' }} />
        <RootStack.Screen
          name="ReorderCars"
          component={CarReorderScreen}
          options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'Reorder cars', headerRight: undefined }}
        />
        <RootStack.Screen
          name="Settings"
          component={SettingsScreen}
          // v2 slice 5 (mockup hf-settings): slides up as a sheet and
          // draws its own "Settings" title + Done pill, like Add Car.
          // No avatar on Settings itself — it would open the screen
          // you are already on.
          options={{ presentation: 'modal', headerShown: false, title: 'Settings' }}
        />
        <RootStack.Screen
          name="AddCar"
          component={AddCarScreen}
          // AddCarScreen draws its own header. Adding = a sheet that
          // slides up (mockup hf-add-car); editing = a normal page with
          // "‹ Back" (mockup hf-edit-car). `title` is still set for
          // screen readers and the web tab title.
          // Onboarding's first car = full screen (mockup hf-first-car is a
          // whole screen, and a swipe-down would skip it by accident).
          options={({ route }) => ({
            presentation: route.params?.car ? 'card' : route.params?.onboarding ? 'fullScreenModal' : 'modal',
            headerShown: false,
            title: addCarTitle(route.params),
          })}
        />
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
});
