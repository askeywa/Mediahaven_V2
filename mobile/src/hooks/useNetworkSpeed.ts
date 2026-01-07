/**
 * Network Speed Detection Hook
 * Detects network type and returns speed category for image loading decisions
 */
import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';
import type { NetInfoState } from '@react-native-community/netinfo';

export type NetworkSpeed = 'wifi' | '4g' | '3g' | 'slow' | 'unknown';

export const useNetworkSpeed = (): NetworkSpeed => {
  const [networkSpeed, setNetworkSpeed] = useState<NetworkSpeed>('unknown');

  useEffect(() => {
    // Get initial network state
    NetInfo.fetch().then((state) => {
      setNetworkSpeed(getNetworkSpeed(state));
    });

    // Subscribe to network state changes
    const unsubscribe = NetInfo.addEventListener((state) => {
      setNetworkSpeed(getNetworkSpeed(state));
    });

    return () => {
      unsubscribe();
    };
  }, []);

  return networkSpeed;
};

/**
 * Convert NetInfo state to speed category
 */
function getNetworkSpeed(state: NetInfoState): NetworkSpeed {
  const { type, details } = state;

  if (type === 'wifi') {
    return 'wifi';
  }

  if (type === 'cellular') {
    const effectiveType = (details as any)?.cellularGeneration;
    
    if (effectiveType === '5g' || effectiveType === '4g') {
      return '4g';
    }
    
    if (effectiveType === '3g') {
      return '3g';
    }
    
    // Default cellular to 3g
    return '3g';
  }

  if (type === 'none' || type === 'unknown') {
    return 'slow';
  }

  return 'unknown';
}

