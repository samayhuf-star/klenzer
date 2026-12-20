import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Pill } from '../components/Pill';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  DuplicateContactGroup,
  duplicateContactsExtraCount,
  getContactsPermissionStatus,
  mergeDuplicateGroup,
  requestContactsPermission,
  scanDuplicateContacts,
} from '../lib/contacts';
import { useStore } from '../lib/store';
import { fonts, MAX_FONT_SCALE, radius, useTheme } from '../theme';

type Status = 'checking' | 'needs_permission' | 'denied' | 'scanning' | 'ready';

export default function ContactsScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { setDuplicateContactsCount } = useStore();

  const [status, setStatus] = useState<Status>('checking');
  const [totalContacts, setTotalContacts] = useState(0);
  const [groups, setGroups] = useState<DuplicateContactGroup[]>([]);
  const [mergingId, setMergingId] = useState<string | null>(null);

  const runScan = useCallback(async () => {
    setStatus('scanning');
    try {
      const res = await scanDuplicateContacts();
      setTotalContacts(res.totalContacts);
      setGroups(res.groups);
      setDuplicateContactsCount(duplicateContactsExtraCount(res.groups));
      setStatus('ready');
    } catch {
      setStatus('needs_permission');
    }
  }, [setDuplicateContactsCount]);

  useEffect(() => {
    let active = true;
    (async () => {
      const perm = await getContactsPermissionStatus();
      if (!active) return;
      if (perm === 'granted') {
        void runScan();
      } else if (perm === 'denied') {
        setStatus('denied');
      } else {
        setStatus('needs_permission');
      }
    })();
    return () => {
      active = false;
    };
  }, [runScan]);

  const askAndScan = async () => {
    const granted = await requestContactsPermission();
    if (granted) {
      await runScan();
    } else {
      setStatus('denied');
    }
  };

  const confirmMergeGroup = (group: DuplicateContactGroup) => {
    const extras = group.contacts.length - 1;
    Alert.alert(
      'Merge duplicate contacts?',
      `Keep "${group.contacts[0].name}" with all phone numbers and emails combined, and remove ${extras} duplicate ${extras === 1 ? 'entry' : 'entries'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          style: 'destructive',
          onPress: async () => {
            setMergingId(group.id);
            try {
              await mergeDuplicateGroup(group);
              await runScan();
            } catch {
              Alert.alert('Merge failed', 'Could not merge these contacts. Please check contact permissions.');
            } finally {
              setMergingId(null);
            }
          },
        },
      ],
    );
  };

  const confirmMergeAll = () => {
    const totalExtras = duplicateContactsExtraCount(groups);
    if (!totalExtras) return;
    Alert.alert(
      `Merge all ${groups.length} duplicate groups?`,
      `All unique phone numbers and emails will be kept on the primary contact, and ${totalExtras} duplicate entries will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge All',
          style: 'destructive',
          onPress: async () => {
            setMergingId('__all__');
            try {
              for (const g of groups) {
                await mergeDuplicateGroup(g);
              }
              await runScan();
            } catch {
              Alert.alert('Some merges failed', 'Refresh to see remaining duplicates.');
              await runScan();
            } finally {
              setMergingId(null);
            }
          },
        },
      ],
    );
  };

  const extraCount = duplicateContactsExtraCount(groups);

  return (
    <Screen>
      <ScreenHeader title="Contact Cleanup" />

      {(status === 'checking' || status === 'scanning') && (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={[styles.sub, { color: colors.text2, marginTop: 12 }]}>Scanning contacts on this device…</Text>
        </View>
      )}

      {status === 'needs_permission' && (
        <View style={[styles.wrap, { paddingBottom: insets.bottom + 24 }]}>
          <Card raised style={styles.card}>
            <View style={[styles.icon, { backgroundColor: colors.successSoft }]}>
              <Ionicons name="people" size={34} color={colors.success} />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
              Find & merge duplicate contacts
            </Text>
            <Text style={[styles.body, { color: colors.text2 }]}>
              Klenzer scans your address book on this device to match duplicate phone numbers, emails, and names. Nothing is uploaded and nothing is changed until you confirm.
            </Text>
            <Button label="Scan Contacts" onPress={() => void askAndScan()} />
          </Card>
        </View>
      )}

      {status === 'denied' && (
        <View style={[styles.wrap, { paddingBottom: insets.bottom + 24 }]}>
          <Card raised style={styles.card}>
            <View style={[styles.icon, { backgroundColor: colors.warningSoft }]}>
              <Ionicons name="lock-closed" size={34} color={colors.warning} />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
              Contacts access is off
            </Text>
            <Text style={[styles.body, { color: colors.text2 }]}>
              Enable Contacts access for AI Klenzer in Settings to find and merge duplicates on this device.
            </Text>
            <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
          </Card>
        </View>
      )}

      {status === 'ready' && (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 36, gap: 14 }}>
          <Card style={styles.summary}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sumTitle, { color: colors.text }]}>
                {extraCount > 0 ? `${extraCount} duplicate ${extraCount === 1 ? 'contact' : 'contacts'} found` : 'All contacts look clean'}
              </Text>
              <Text style={[styles.sub, { color: colors.text2 }]}>
                Scanned {totalContacts.toLocaleString()} contacts · {groups.length} {groups.length === 1 ? 'group' : 'groups'}
              </Text>
            </View>
            {groups.length > 1 && (
              <Button
                label={mergingId === '__all__' ? 'Merging…' : 'Merge All'}
                onPress={confirmMergeAll}
                disabled={!!mergingId}
              />
            )}
          </Card>

          {groups.length === 0 ? (
            <Card raised style={styles.card}>
              <View style={[styles.icon, { backgroundColor: colors.successSoft }]}>
                <Ionicons name="checkmark-circle" size={36} color={colors.success} />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>No duplicates found</Text>
              <Text style={[styles.body, { color: colors.text2 }]}>
                Every contact in your address book has a unique name, phone number, and email.
              </Text>
              <Button variant="light" label="Rescan Contacts" onPress={() => void runScan()} />
            </Card>
          ) : (
            groups.map((g) => (
              <Card key={g.id} style={styles.groupCard}>
                <View style={styles.groupTop}>
                  <Text style={[styles.groupName, { color: colors.text }]} numberOfLines={1}>
                    {g.contacts[0].name}
                  </Text>
                  <Pill text={`Same ${g.reason}`} tone="accent" />
                </View>
                <View style={{ gap: 6 }}>
                  {g.contacts.map((c, idx) => (
                    <View key={c.id} style={[styles.entry, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.entryName, { color: colors.text }]}>
                          {c.name} {idx === 0 ? '(Keep)' : '(Duplicate)'}
                        </Text>
                        <Text style={[styles.entryDetail, { color: colors.text2 }]} numberOfLines={1}>
                          {[...c.phones, ...c.emails].join(' · ') || 'No phone or email'}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
                <Button
                  variant="light"
                  label={mergingId === g.id ? 'Merging…' : `Merge ${g.contacts.length} into 1`}
                  onPress={() => confirmMergeGroup(g)}
                  disabled={!!mergingId}
                />
              </Card>
            ))
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  wrap: { flex: 1, paddingHorizontal: 20, justifyContent: 'center', gap: 16 },
  card: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  icon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 22, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  sub: { fontFamily: fonts.body, fontSize: 13.5, marginTop: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sumTitle: { fontFamily: fonts.bold, fontSize: 17 },
  groupCard: { gap: 10 },
  groupTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupName: { flex: 1, fontFamily: fonts.bold, fontSize: 16.5 },
  entry: { borderRadius: radius.md - 4, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 10 },
  entryName: { fontFamily: fonts.semi, fontSize: 14 },
  entryDetail: { fontFamily: fonts.body, fontSize: 12.5, marginTop: 2 },
});
