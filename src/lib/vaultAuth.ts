import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { hashPin, isValidPinFormat, verifyPinRecord } from './vaultCore';

export { hashPin, isValidPinFormat, verifyPinRecord };

const PIN_KEY = 'klenzer_vault_pin_v1';
const BIO_KEY = 'klenzer_vault_bio_v1';

function makeSalt(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {}
  }
  return AsyncStorage.getItem(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch {}
  }
  await AsyncStorage.setItem(key, value);
}

export async function hasVaultPin(): Promise<boolean> {
  const v = await secureGet(PIN_KEY);
  return !!v;
}

export async function saveVaultPin(pin: string): Promise<void> {
  if (!isValidPinFormat(pin)) throw new Error('PIN must be 4 digits');
  const record = hashPin(pin, makeSalt());
  await secureSet(PIN_KEY, record);
}

export async function verifyVaultPin(pin: string): Promise<boolean> {
  const record = await secureGet(PIN_KEY);
  return verifyPinRecord(pin, record);
}

export async function isBiometricsAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const hasHw = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHw && enrolled;
  } catch {
    return false;
  }
}

export async function getBiometricsEnabled(): Promise<boolean> {
  const v = await secureGet(BIO_KEY);
  return v !== '0';
}

export async function setBiometricsEnabled(enabled: boolean): Promise<void> {
  await secureSet(BIO_KEY, enabled ? '1' : '0');
}

export async function authenticateWithBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const available = await isBiometricsAvailable();
    if (!available) return false;
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Secret Vault',
      cancelLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return res.success;
  } catch {
    return false;
  }
}
