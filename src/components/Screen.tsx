import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

/** Themed canvas with a faint brand aurora at the top. Replaces the old pastel screen. */
export function Screen({ children, style, aurora = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; aurora?: boolean }) {
  const { colors, isDark } = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: colors.bg }, style]}>
      {aurora && (
        <LinearGradient
          pointerEvents="none"
          colors={[`${colors.ring[0]}${isDark ? '33' : '1F'}`, `${colors.ring[2]}00`]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 0.6 }}
          style={[StyleSheet.absoluteFill, { height: 360 }]}
        />
      )}
      {children}
    </View>
  );
}
