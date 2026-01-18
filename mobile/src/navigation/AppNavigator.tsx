import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import HomeScreen from '../screens/app/HomeScreen';
import ProfileScreen from '../screens/app/ProfileScreen';
import MediaDetailScreen from '../screens/app/MediaDetailScreen';
import MediaSwiperScreen from '../screens/app/MediaSwiperScreen';
import FavoritesScreen from '../screens/app/FavoritesScreen';
import CollectionsScreen from '../screens/app/CollectionsScreen';
import LikedScreen from '../screens/app/LikedScreen';
import SearchScreen from '../screens/app/SearchScreen';
import FoldersScreen from '../screens/app/FoldersScreen';
import FolderContentScreen from '../screens/app/FolderContentScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

/**
 * Home Stack - Includes Home screen and Media Detail screen
 */
const HomeStack: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="HomeMain" component={HomeScreen} />
      <Stack.Screen 
        name="MediaDetail" 
        component={MediaDetailScreen}
        options={{
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="MediaSwiper"
        component={MediaSwiperScreen}
        options={{
          headerShown: false,
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

/**
 * Search Stack - Includes Search screen and Media Detail screen
 */
const SearchStack: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="SearchMain" component={SearchScreen} />
      <Stack.Screen 
        name="MediaDetail" 
        component={MediaDetailScreen}
        options={{
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="MediaSwiper"
        component={MediaSwiperScreen}
        options={{
          headerShown: false,
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

/**
 * Profile Stack - Includes Profile, Favorites, Collections, and Media Detail screens
 */
const ProfileStack: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="ProfileMain" component={ProfileScreen} />
      <Stack.Screen name="Favorites" component={FavoritesScreen} />
      <Stack.Screen name="Liked" component={LikedScreen} />
      <Stack.Screen name="Collections" component={CollectionsScreen} />
      <Stack.Screen 
        name="MediaDetail" 
        component={MediaDetailScreen}
        options={{
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="MediaSwiper"
        component={MediaSwiperScreen}
        options={{
          headerShown: false,
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

/**
 * Folders Stack - Includes Folders screen, Folder Content, and Media Detail screens
 */
const FoldersStack: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="FoldersMain" component={FoldersScreen} />
      <Stack.Screen 
        name="FolderContent" 
        component={FolderContentScreen}
        options={{
          presentation: 'card',
        }}
      />
      <Stack.Screen 
        name="MediaDetail" 
        component={MediaDetailScreen}
        options={{
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="MediaSwiper"
        component={MediaSwiperScreen}
        options={{
          headerShown: false,
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

/**
 * App Navigator - Main navigation for authenticated users
 */
const AppNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#6366f1',
        tabBarInactiveTintColor: '#9ca3af',
        tabBarStyle: {
          paddingBottom: 5,
          paddingTop: 5,
          height: 60,
        },
        headerShown: false,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeStack}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <TabIcon name="🏠" color={color} />,
        }}
      />
      <Tab.Screen
        name="Folders"
        component={FoldersStack}
        options={{
          tabBarLabel: 'Folders',
          tabBarIcon: ({ color }) => <TabIcon name="📁" color={color} />,
        }}
      />
      <Tab.Screen
        name="Search"
        component={SearchStack}
        options={{
          tabBarLabel: 'Search',
          tabBarIcon: ({ color }) => <TabIcon name="🔍" color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStack}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <TabIcon name="👤" color={color} />,
        }}
      />
    </Tab.Navigator>
  );
};

// Simple emoji tab icon component
const TabIcon: React.FC<{ name: string; color: string }> = ({ name }) => {
  return <Text style={{ fontSize: 24 }}>{name}</Text>;
};

export default AppNavigator;

