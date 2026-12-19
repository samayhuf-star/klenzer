import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { radius, useElevation, useTheme } from '../theme';

/** Dark glass / white card with a 1px border and soft elevation. */
export function Card({ children, style, raised }: { children: ReactNode; style?: StyleProp<ViewStyle>; raised?: boolean }) {
  const { colors } = useTheme();
  const elevation = useElevation(raised ? 'raised' : 'card');
  return (
    <View style={[{ backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, padding: 18 }, elevation, style]}>{children}</View>
  );
}
