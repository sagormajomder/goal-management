import React from 'react';
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const tabBarBottomPadding = insets.bottom > 0 ? insets.bottom + 4 : 10;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.colors.primaryGlow,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarShowLabel: true,
        headerShown: true,
        headerStyle: {
          backgroundColor: theme.colors.background,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          shadowColor: 'transparent', // Remove border shadow on iOS
          elevation: 0, // Remove border shadow on Android
        },
        headerTitleStyle: {
          color: theme.colors.text,
          fontSize: theme.fonts.size.xl,
          fontWeight: theme.fonts.weight.bold,
        },
        headerTitleAlign: 'left',
        tabBarStyle: {
          backgroundColor: theme.colors.card,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          height: 54 + tabBarBottomPadding,
          paddingBottom: tabBarBottomPadding,
          paddingTop: 8,
          position: 'relative',
        },
        tabBarLabelStyle: {
          fontSize: theme.fonts.size.xs,
          fontWeight: theme.fonts.weight.medium,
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
