import React, { useState } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { useFamily } from '@/hooks/useFamily';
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
import { CurrentMemberContext } from '@/navigation/CurrentMemberContext';
import { colors, font } from '@/theme/tokens';
import type { Car, Member } from '@/types/database';

export type TreeStackParamList = {
  TreeHome: undefined;
  MemberCarousel: { member: Member };
  // Reached via the "+" (add) or edit link (edit) on a member's carousel.
  // When `car` is present, AddCarScreen renders in edit mode for that
  // existing car instead of creating a new one.
  AddCarForMember: { member: Member; car?: Car };
};

export type StoryStackParamList = {
  Storybook: undefined;
  PrintPreview: undefined;
  MemberCarousel: { member: Member };
  AddCarForMember: { member: Member; car?: Car };
};

// Screens reachable from EVERY tab live once at the ROOT level instead of
// being copied into each tab's stack. React Navigation's navigate()
// bubbles an unresolved route name up to parent navigators, so a plain
// navigation.navigate('Settings') from deep inside any tab finds it here.
//   ReorderCars — from Family Tree and a member's carousel
//   Settings    — from the avatar in every header (v2)
//   AddCar      — from the centre ＋ in the tab bar (v2). `member`
//                 pre-fills whose car it is; absent → yourself.
export type RootStackParamList = {
  MainTabs: undefined;
  ReorderCars: { member: Member };
  Settings: undefined;
  AddCar: { member?: Member; car?: Car } | undefined;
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

function addCarTitle(params: { member?: Member; car?: Car } | undefined): string {
  if (params?.car) return `Edit ${params.car.year} ${params.car.make} ${params.car.model}`;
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
      <TreeStack.Screen
        name="AddCarForMember"
        component={AddCarScreen}
        // AddCarScreen draws its own header bar (Close / title / Save).
        // `title` is still set because screen readers and the web tab
        // title use it.
        options={({ route }) => ({ headerShown: false, title: addCarTitle(route.params) })}
      />
    </TreeStack.Navigator>
  );
}

function StoryStackNavigator() {
  return (
    <StoryStack.Navigator screenOptions={stackHeader}>
      <StoryStack.Screen name="Storybook" component={StorybookScreen} options={{ title: 'Our Story' }} />
      <StoryStack.Screen name="PrintPreview" component={PrintPreviewScreen} options={{ title: 'Create a keepsake' }} />
      <StoryStack.Screen
        name="MemberCarousel"
        component={MemberEditScreen}
        options={({ route }) => ({ title: route.params.member.display_name })}
      />
      <StoryStack.Screen
        name="AddCarForMember"
        component={AddCarScreen}
        options={({ route }) => ({ headerShown: false, title: addCarTitle(route.params) })}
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
  const { loading, family, currentMember, refresh } = useFamily();
  // Set the moment onboarding completes: the app then opens Add Car on
  // top of the tree for a first-time member instead of landing on a
  // tree that (for a brand-new family) has no cars in it yet.
  const [justOnboarded, setJustOnboarded] = useState(false);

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
        onComplete={() => {
          setJustOnboarded(true);
          refresh();
        }}
      />
    );
  }

  return (
    <CurrentMemberContext.Provider value={currentMember}>
      <NavigationContainer
        ref={navigationRef}
        onReady={() => {
          if (justOnboarded && navigationRef.isReady()) {
            setJustOnboarded(false);
            navigationRef.navigate('AddCar');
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
            // No avatar on Settings itself — it would open the screen
            // you are already on.
            options={{ ...stackHeader, headerShown: true, title: 'Settings', headerRight: undefined }}
          />
          <RootStack.Screen
            name="AddCar"
            component={AddCarScreen}
            options={({ route }) => ({ presentation: 'modal', headerShown: false, title: addCarTitle(route.params) })}
          />
        </RootStack.Navigator>
      </NavigationContainer>
    </CurrentMemberContext.Provider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
});
