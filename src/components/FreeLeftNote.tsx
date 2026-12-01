import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { FREE_DAILY_ACTIONS, remainingLine } from '../lib/gating';
import { useStore } from '../lib/store';
import { fonts, makeStyles } from '../theme';

/** Subtle "3 free items left today" line. Hidden for Pro. */
export function FreeLeftNote({ style }: { style?: StyleProp<TextStyle> }) {
  const styles = useStyles();
  const { isPro, freeLeft } = useStore();
  if (isPro || FREE_DAILY_ACTIONS === 0) return null;
  return (
    <Text style={[styles.note, style]} testID="free-left">
      {remainingLine(freeLeft)}
    </Text>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  note: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.ink3, textAlign: 'center' },
}));
