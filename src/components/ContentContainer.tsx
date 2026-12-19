import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

/** Centers content in a comfortable max-width column on wide windows. On phones it is a transparent pass-through. */
export function ContentContainer({ children, narrow, style }: { children: ReactNode; narrow?: boolean; style?: StyleProp<ViewStyle> }) {
  const l = useResponsiveLayout();
  if (!l.isWide) return <View style={[{ flex: 1 }, style]}>{children}</View>;
  return (
    <View style={[{ flex: 1, width: '100%', maxWidth: narrow ? l.narrowMaxWidth : l.contentMaxWidth, alignSelf: 'center' }, style]}>{children}</View>
  );
}
