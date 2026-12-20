import NetInfo from '@react-native-community/netinfo';

/**
 * Reports whether the device is online, now and on every change.
 * While the system does not know yet (isConnected is null) nothing is reported.
 */
export function subscribeToConnectivity(onChange: (isOnline: boolean) => void): () => void {
  return NetInfo.addEventListener((state) => {
    if (state.isConnected === null) return;
    onChange(state.isConnected && state.isInternetReachable !== false);
  });
}
