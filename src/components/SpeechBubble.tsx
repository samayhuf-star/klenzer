import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, shadow } from '../theme';
import { PressableScale } from './PressableScale';

type Props = { text: string; onDismiss: () => void; onPress?: () => void };

/** Warm, dismissible note in the sheep's voice. */
export function SpeechBubble({ text, onDismiss, onPress }: Props) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <View style={styles.tail} />
      <View style={styles.card}>
        <PressableScale onPress={onPress} haptic={false} style={styles.body} accessibilityLabel={text}>
          <Text style={styles.text}>{text}</Text>
        </PressableScale>
        <PressableScale onPress={onDismiss} haptic={false} accessibilityLabel="Dismiss note" style={styles.close}>
          <Ionicons name="close" size={16} color={colors.ink3} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4 },
  tail: {
    width: 16,
    height: 16,
    backgroundColor: colors.card,
    transform: [{ rotate: '45deg' }],
    marginLeft: 36,
    marginBottom: -8,
    borderRadius: 3,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: 8,
    paddingLeft: 6,
    paddingRight: 8,
    ...shadow,
  },
  body: { flex: 1, paddingVertical: 6, paddingLeft: 10 },
  text: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blueSoft },
});
