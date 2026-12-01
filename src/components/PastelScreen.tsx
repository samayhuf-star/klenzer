import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

/** Soft lavender into mint, with a second wash so the background feels layered. */
export function PastelScreen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1 }, style]}>
      <LinearGradient colors={['#F6E9FF', '#FFF8FC', '#E7FFF6']} locations={[0, 0.48, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(167,139,250,0.38)', 'rgba(255,255,255,0)', 'rgba(93,220,184,0.32)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}
