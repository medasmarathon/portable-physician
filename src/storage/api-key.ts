import * as SecureStore from 'expo-secure-store';

const NAME = 'claude-api-key';

/** Kept in the device keychain / keystore and only ever sent to the Claude API. */
export const loadApiKey = async () => (await SecureStore.getItemAsync(NAME)) ?? '';
export const saveApiKey = (key: string) =>
  key
    ? SecureStore.setItemAsync(NAME, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY })
    : SecureStore.deleteItemAsync(NAME);
