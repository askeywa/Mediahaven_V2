import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { store, persistor } from './src/store/store';
import { NavigationContainer } from '@react-navigation/native';
import RootNavigator from './src/navigation/RootNavigator';
import SessionTimeout from './src/components/auth/SessionTimeout';
import { LikeProvider } from './src/contexts/LikeContext';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <LikeProvider>
            <NavigationContainer>
              <RootNavigator />
              <SessionTimeout />
              <StatusBar style="auto" />
            </NavigationContainer>
          </LikeProvider>
        </PersistGate>
      </Provider>
    </GestureHandlerRootView>
  );
}

