import { StyleProp, TextStyle } from 'react-native';
import { Text } from './AppText';

/**
 * A changing number, always painted as one plain line of text.
 * It used to roll each digit in a clipped 0-9 column, but an interrupted spring (Home re-renders a lot as a scan
 * ends) could leave digits parked halfway, so the count looked cut off. A number people act on must be readable.
 * No adjustsFontSizeToFit here: iOS ignores minimumFontScale and can shrink the number to 4pt in a content-sized row.
 * Cap growth with maxFontSizeMultiplier instead.
 */
export function RollingNumber({ text, style, lineHeight = 26, maxFontSizeMultiplier }: { text: string; style?: StyleProp<TextStyle>; lineHeight?: number; maxFontSizeMultiplier?: number }) {
  return (
    <Text style={[style, { lineHeight }]} numberOfLines={1} maxFontSizeMultiplier={maxFontSizeMultiplier} accessibilityLabel={text}>
      {text}
    </Text>
  );
}
