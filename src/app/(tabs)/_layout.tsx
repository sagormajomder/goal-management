import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../components/Theme';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const tabBarBottomPadding = insets.bottom > 0 ? insets.bottom + 4 : 10;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.colors.secondaryGlow,
        tabBarInactiveTintColor: Theme.colors.textMuted,
        tabBarShowLabel: true,
        headerShown: true,
        headerStyle: {
          backgroundColor: Theme.colors.background,
          borderBottomWidth: 1,
          borderBottomColor: Theme.colors.border,
          shadowColor: 'transparent', // Remove border shadow on iOS
          elevation: 0, // Remove border shadow on Android
        },
        headerTitleStyle: {
          color: Theme.colors.text,
          fontSize: Theme.fonts.size.xl,
          fontWeight: Theme.fonts.weight.bold,
        },
        headerTitleAlign: 'left',
        tabBarStyle: {
          backgroundColor: Theme.colors.card,
          borderTopWidth: 1,
          borderTopColor: Theme.colors.border,
          height: 54 + tabBarBottomPadding,
          paddingBottom: tabBarBottomPadding,
          paddingTop: 8,
          position: 'relative',
        },
        tabBarLabelStyle: {
          fontSize: Theme.fonts.size.xs,
          fontWeight: Theme.fonts.weight.medium,
        }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarLabel: 'Home',
          headerTitle: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'grid' : 'grid-outline'}
              size={22}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Create Goal',
          tabBarLabel: 'Add Goal',
          headerTitle: 'New Goal',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'add-circle' : 'add-circle-outline'}
              size={24}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="all"
        options={{
          title: 'My Goals',
          tabBarLabel: 'All Goals',
          headerTitle: 'All Goals',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'clipboard' : 'clipboard-outline'}
              size={22}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarLabel: 'Settings',
          headerTitle: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={22}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
    </Tabs>
  );
}
