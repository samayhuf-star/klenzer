import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Modal,
  Platform,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { PressableScale } from '../components/PressableScale';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { formatBytes } from '../lib/format';
import {
  deleteVaultItem,
  exportVaultItemToLibrary,
  importToVault,
  listVaultItems,
  removeOriginalsFromLibrary,
  VaultItem,
  vaultTotalBytes,
} from '../lib/vault';
import {
  authenticateWithBiometrics,
  getBiometricsEnabled,
  hasVaultPin,
  isBiometricsAvailable,
  saveVaultPin,
  setBiometricsEnabled,
  verifyVaultPin,
} from '../lib/vaultAuth';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useTheme } from '../theme';

type AuthStage = 'loading' | 'setup' | 'confirm' | 'locked' | 'unlocked';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

export default function Vault() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();

  const [stage, setStage] = useState<AuthStage>('loading');
  const [pinEntry, setPinEntry] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(true);

  const [items, setItems] = useState<VaultItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<VaultItem | null>(null);
  const bioAttemptedRef = useRef(false);

  const loadItems = useCallback(async () => {
    const list = await listVaultItems();
    setItems(list);
  }, []);

  const tryBiometricUnlock = useCallback(async () => {
    const ok = await authenticateWithBiometrics();
    if (ok) {
      setPinError('');
      setPinEntry('');
      setStage('unlocked');
      void loadItems();
    }
  }, [loadItems]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [hasPin, bioAvail, bioPref] = await Promise.all([
        hasVaultPin(),
        isBiometricsAvailable(),
        getBiometricsEnabled(),
      ]);
      if (!active) return;
      setBioAvailable(bioAvail);
      setBioEnabled(bioPref);
      if (!hasPin) {
        setStage('setup');
      } else {
        setStage('locked');
        if (bioAvail && bioPref && !bioAttemptedRef.current) {
          bioAttemptedRef.current = true;
          void tryBiometricUnlock();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [tryBiometricUnlock]);

  // Auto-lock vault when app goes to background or inactive.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && stage === 'unlocked') {
        setSelected(null);
        setPinEntry('');
        setStage('locked');
      }
    });
    return () => sub.remove();
  }, [stage]);

  const handleDigit = async (digit: string) => {
    if (pinEntry.length >= 4) return;
    setPinError('');
    const next = pinEntry + digit;
    setPinEntry(next);
    if (next.length < 4) return;

    if (stage === 'setup') {
      setFirstPin(next);
      setPinEntry('');
      setStage('confirm');
      return;
    }

    if (stage === 'confirm') {
      if (next !== firstPin) {
        setPinError('PINs did not match. Try again.');
        setPinEntry('');
        setFirstPin('');
        setStage('setup');
        return;
      }
      await saveVaultPin(next);
      await setBiometricsEnabled(bioEnabled);
      setPinEntry('');
      setFirstPin('');
      setStage('unlocked');
      void loadItems();
      return;
    }

    if (stage === 'locked') {
      const valid = await verifyVaultPin(next);
      if (valid) {
        setPinEntry('');
        setPinError('');
        setStage('unlocked');
        void loadItems();
      } else {
        setPinError('Incorrect PIN. Try again.');
        setPinEntry('');
      }
    }
  };

  const handleImport = async () => {
    if (busy) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Photo access needed', 'Allow photo library access to import items into your Secret Vault.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 1,
      });
      if (res.canceled || !res.assets?.length) return;
      setBusy(true);
      const added = await importToVault(res.assets);
      await loadItems();
      setBusy(false);

      const removableIds = added.map((a) => a.originalAssetId).filter((id): id is string => !!id);
      if (added.length > 0 && removableIds.length > 0) {
        Alert.alert(
          `Added ${added.length} ${added.length === 1 ? 'item' : 'items'} to Vault`,
          'Your files are now copied into private on-device storage. Would you like to remove the originals from your Camera Roll?',
          [
            { text: 'Keep Originals', style: 'cancel' },
            {
              text: 'Remove from Photos',
              style: 'destructive',
              onPress: () => {
                void removeOriginalsFromLibrary(removableIds);
              },
            },
          ],
        );
      } else if (added.length > 0) {
        Alert.alert('Hidden in Vault', `${added.length} ${added.length === 1 ? 'item' : 'items'} saved securely on this device.`);
      }
    } catch {
      setBusy(false);
      Alert.alert('Import failed', 'Could not copy the selected media into the vault.');
    }
  };

  const handleExport = (item: VaultItem) => {
    Alert.alert(
      'Unhide to Camera Roll?',
      'This saves a copy back to your Photos library.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Export & Keep in Vault',
          onPress: async () => {
            try {
              await exportVaultItemToLibrary(item);
              Alert.alert('Exported', 'Saved back to your Photos library.');
            } catch {
              Alert.alert('Export failed', 'Could not save to your Photos library.');
            }
          },
        },
        {
          text: 'Export & Remove from Vault',
          style: 'destructive',
          onPress: async () => {
            try {
              await exportVaultItemToLibrary(item);
              const next = await deleteVaultItem(item.id);
              setItems(next);
              setSelected(null);
              Alert.alert('Unhidden', 'Saved back to Photos and removed from Secret Vault.');
            } catch {
              Alert.alert('Export failed', 'Could not save to your Photos library.');
            }
          },
        },
      ],
    );
  };

  const handleDelete = (item: VaultItem) => {
    Alert.alert(
      'Delete permanently?',
      'This permanently removes the file from your Secret Vault on this device. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const next = await deleteVaultItem(item.id);
            setItems(next);
            setSelected(null);
          },
        },
      ],
    );
  };

  const toggleBio = async (val: boolean) => {
    setBioEnabled(val);
    await setBiometricsEnabled(val);
  };

  const lockNow = () => {
    setSelected(null);
    setPinEntry('');
    setPinError('');
    setStage('locked');
  };

  const cols = 3;
  const gap = 4;
  const tileSize = Math.floor((width - 32 - gap * (cols - 1)) / cols);
  const totalBytes = vaultTotalBytes(items);

  return (
    <Screen>
      <ScreenHeader
        title="Secret Vault"
        right={
          stage === 'unlocked' ? (
            <PressableScale
              onPress={lockNow}
              accessibilityLabel="Lock Vault"
              style={[styles.headerBtn, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
              <Ionicons name="lock-closed" size={18} color={colors.text} />
            </PressableScale>
          ) : undefined
        }
      />

      {stage === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      )}

      {(stage === 'setup' || stage === 'confirm' || stage === 'locked') && (
        <View style={[styles.authWrap, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.authHeader}>
            <View style={[styles.lockBadge, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name={stage === 'locked' ? 'lock-closed' : 'shield-checkmark'} size={30} color={colors.accent} />
            </View>
            <Text accessibilityRole="header" style={[styles.authTitle, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
              {stage === 'setup' ? 'Create Vault PIN' : stage === 'confirm' ? 'Confirm Your PIN' : 'Unlock Secret Vault'}
            </Text>
            <Text style={[styles.authSub, { color: colors.text2 }]}>
              {stage === 'setup'
                ? 'Choose a 4-digit PIN to protect private photos and videos on this device.'
                : stage === 'confirm'
                  ? 'Re-enter your 4-digit PIN to finish setup.'
                  : 'Enter your 4-digit PIN or use biometrics to open your private vault.'}
            </Text>

            <View style={styles.dots} accessible accessibilityLabel={`${pinEntry.length} of 4 digits entered`}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    {
                      borderColor: pinError ? colors.danger : colors.accent,
                      backgroundColor: i < pinEntry.length ? colors.accent : 'transparent',
                    },
                  ]}
                />
              ))}
            </View>

            {pinError ? <Text style={[styles.errText, { color: colors.danger }]}>{pinError}</Text> : <View style={{ height: 18 }} />}
          </View>

          {stage === 'setup' && bioAvailable && (
            <Card style={styles.bioToggle}>
              <Ionicons name="finger-print-outline" size={20} color={colors.accent} />
              <Text style={[styles.bioLabel, { color: colors.text }]}>
                {Platform.OS === 'ios' ? 'Unlock with Face ID / Touch ID' : 'Unlock with Biometrics'}
              </Text>
              <Switch value={bioEnabled} onValueChange={toggleBio} trackColor={{ true: colors.accent, false: colors.track }} />
            </Card>
          )}

          <View style={styles.keypad}>
            {KEYPAD.map((k) => {
              if (k === 'bio') {
                const showBio = stage === 'locked' && bioAvailable && bioEnabled;
                return (
                  <PressableScale
                    key={k}
                    disabled={!showBio}
                    onPress={() => void tryBiometricUnlock()}
                    accessibilityLabel="Unlock with biometrics"
                    style={[styles.key, { opacity: showBio ? 1 : 0 }]}>
                    <Ionicons name="finger-print" size={26} color={colors.accent} />
                  </PressableScale>
                );
              }
              if (k === 'del') {
                return (
                  <PressableScale
                    key={k}
                    onPress={() => setPinEntry((p) => p.slice(0, -1))}
                    accessibilityLabel="Delete digit"
                    style={styles.key}>
                    <Ionicons name="backspace-outline" size={24} color={colors.text} />
                  </PressableScale>
                );
              }
              return (
                <PressableScale
                  key={k}
                  onPress={() => void handleDigit(k)}
                  accessibilityLabel={k}
                  style={[styles.key, { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1 }]}>
                  <Text style={[styles.keyText, { color: colors.text }]}>{k}</Text>
                </PressableScale>
              );
            })}
          </View>
        </View>
      )}

      {stage === 'unlocked' && (
        <View style={{ flex: 1 }}>
          <View style={styles.topBar}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.vaultStat, { color: colors.text }]}>
                {items.length} {items.length === 1 ? 'private item' : 'private items'}
              </Text>
              <Text style={[styles.vaultSub, { color: colors.text2 }]}>
                {totalBytes > 0 ? `${formatBytes(totalBytes)} stored privately on this device` : 'Stored only in private app storage'}
              </Text>
            </View>
            <Button
              label={busy ? 'Hiding…' : 'Hide Media'}
              onPress={() => void handleImport()}
              disabled={busy}
            />
          </View>

          {items.length === 0 ? (
            <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + 40 }]}>
              <Card raised style={styles.emptyCard}>
                <View style={[styles.lockBadge, { backgroundColor: colors.successSoft }]}>
                  <Ionicons name="images-outline" size={30} color={colors.success} />
                </View>
                <Text style={[styles.authTitle, { color: colors.text }]}>Your Secret Vault is empty</Text>
                <Text style={[styles.authSub, { color: colors.text2 }]}>
                  Hide personal photos and videos behind your PIN and biometrics. Everything stays encrypted in private on-device storage — nothing is ever uploaded.
                </Text>
                <Button label="Import Photos or Videos" onPress={() => void handleImport()} disabled={busy} />
              </Card>
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => item.id}
              numColumns={cols}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 28, gap }}
              columnWrapperStyle={{ gap }}
              renderItem={({ item }) => (
                <PressableScale
                  onPress={() => setSelected(item)}
                  accessibilityLabel={`Open ${item.mediaType} ${item.filename}`}
                  style={[styles.tile, { width: tileSize, height: tileSize, backgroundColor: colors.card }]}>
                  <Image source={{ uri: item.vaultUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  {item.mediaType === 'video' && (
                    <View style={styles.videoBadge}>
                      <Ionicons name="videocam" size={13} color="#FFF" />
                      {item.duration ? (
                        <Text style={styles.videoBadgeText}>{Math.round(item.duration / 1000)}s</Text>
                      ) : null}
                    </View>
                  )}
                </PressableScale>
              )}
            />
          )}
        </View>
      )}

      <Modal visible={!!selected} animationType="fade" transparent onRequestClose={() => setSelected(null)}>
        <View style={[styles.modalBg, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
          <View style={styles.modalHeader}>
            <PressableScale onPress={() => setSelected(null)} accessibilityLabel="Close preview" style={styles.modalBtn}>
              <Ionicons name="close" size={24} color="#FFF" />
            </PressableScale>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.modalTitle} numberOfLines={1}>{selected?.filename}</Text>
              {selected ? <Text style={styles.modalSub}>{formatBytes(selected.size)}</Text> : null}
            </View>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.modalPreview}>
            {selected && (
              <Image source={{ uri: selected.vaultUri }} style={styles.modalImage} contentFit="contain" />
            )}
          </View>

          {selected && (
            <View style={styles.modalActions}>
              <PressableScale onPress={() => handleExport(selected)} style={[styles.modalActionBtn, { backgroundColor: colors.accent }]}>
                <Ionicons name="share-outline" size={20} color="#FFF" />
                <Text style={styles.modalActionText}>Unhide / Export</Text>
              </PressableScale>
              <PressableScale onPress={() => handleDelete(selected)} style={[styles.modalActionBtn, { backgroundColor: colors.danger }]}>
                <Ionicons name="trash-outline" size={20} color="#FFF" />
                <Text style={styles.modalActionText}>Delete</Text>
              </PressableScale>
            </View>
          )}
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerBtn: { width: MIN_TARGET, height: MIN_TARGET, borderRadius: MIN_TARGET / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  authWrap: { flex: 1, paddingHorizontal: 24, justifyContent: 'space-between', paddingTop: 12 },
  authHeader: { alignItems: 'center', gap: 10 },
  lockBadge: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  authTitle: { fontFamily: fonts.bold, fontSize: 22, textAlign: 'center' },
  authSub: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 16, marginTop: 14 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  errText: { fontFamily: fonts.semi, fontSize: 13.5, marginTop: 4 },
  bioToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14 },
  bioLabel: { flex: 1, fontFamily: fonts.semi, fontSize: 14 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, maxWidth: 280, alignSelf: 'center' },
  key: { width: 76, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.bold, fontSize: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  vaultStat: { fontFamily: fonts.bold, fontSize: 17 },
  vaultSub: { fontFamily: fonts.body, fontSize: 12.5, marginTop: 2 },
  emptyWrap: { flex: 1, paddingHorizontal: 20, justifyContent: 'center' },
  emptyCard: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  tile: { borderRadius: radius.sm, overflow: 'hidden' },
  videoBadge: { position: 'absolute', bottom: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.68)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 4 },
  videoBadgeText: { color: '#FFF', fontFamily: fonts.semi, fontSize: 11 },
  modalBg: { flex: 1, backgroundColor: 'rgba(5,8,18,0.96)', justifyContent: 'space-between', paddingHorizontal: 16 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  modalTitle: { color: '#FFF', fontFamily: fonts.semi, fontSize: 15 },
  modalSub: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.medium, fontSize: 12 },
  modalPreview: { flex: 1, justifyContent: 'center', alignItems: 'center', marginVertical: 12 },
  modalImage: { width: '100%', height: '100%' },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalActionBtn: { flex: 1, minHeight: 50, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  modalActionText: { color: '#FFF', fontFamily: fonts.bold, fontSize: 15 },
});
