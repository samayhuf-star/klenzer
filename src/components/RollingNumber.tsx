import { StyleProp, TextStyle } from 'react-native';
import { Text } from './AppText';

/**
 * A changing number, always painted as one plain line of text.
 * It used to roll each digit in a clipped 0-9 column, but an interrupted spring (Home re-renders a lot as a scan
 * ends) could leave digits parked halfway, so the count looked cut off. A number people act on must be readable.
 */
export function RollingNumber({ text, style, lineHeight = 26 }: { text: string; style?: StyleProp<TextStyle>; lineHeight?: number }) {
  return (
    <Text style={[style, { lineHeight }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityLabel={text}>
      {text}
    </Text>
  );
}
