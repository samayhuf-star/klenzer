import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useColors, makeStyles } from '../theme';
import { FitText } from './FitText';
import { PressableScale } from './PressableScale';

export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
      <PressableScale onPress={() => router.back()} accessibilityLabel="Back" style={styles.back}>
        <Ionicons name="chevron-back" size={24} color={colors.ink} />
      </PressableScale>
      <FitText style={styles.title} minScale={0.7}>
        {title}
      </FitText>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  side: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
