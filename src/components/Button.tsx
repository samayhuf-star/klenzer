import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, radius } from '../theme';
import { PressableScale } from './PressableScale';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'light';
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function Button({ label, onPress, variant = 'primary', icon, busy, disabled, style, accessibilityLabel, accessibilityHint, testID }: Props) {
  const textColor = variant === 'primary' || variant === 'danger' ? '#fff' : variant === 'light' ? colors.ink : colors.blue;
  const inner = (
    <View style={styles.row}>
      {busy ? <ActivityIndicator color={textColor} /> : icon}
      <Text style={[styles.label, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
        {label}
      </Text>
    </View>
  );
  return (
    <PressableScale onPress={onPress} disabled={disabled || busy} accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint} testID={testID} style={[styles.wrap, style]}>
      {variant === 'primary' ? (
        <LinearGradient colors={[colors.blue, '#C4B5FD']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
          {inner}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.fill,
            variant === 'danger' && { backgroundColor: colors.danger },
            variant === 'light' && { backgroundColor: '#fff' },
            variant === 'ghost' && { backgroundColor: colors.blueSoft },
          ]}>
          {inner}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.pill, overflow: 'hidden' },
  fill: { paddingVertical: 17, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: 0.1, flexShrink: 1, textAlign: 'center' },
});
