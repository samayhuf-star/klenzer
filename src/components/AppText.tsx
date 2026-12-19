import { forwardRef } from 'react';
import { Text as RNText, TextProps } from 'react-native';
import { MAX_FONT_SCALE } from '../theme';

/**
 * Drop-in for react-native Text with Dynamic Type on and a sane ceiling.
 * Pass `maxFontSizeMultiplier` to tighten it for chrome (pills, dock labels) or hero numerals.
 */
export const Text = forwardRef<RNText, TextProps>(function Text({ maxFontSizeMultiplier = MAX_FONT_SCALE.body, allowFontScaling = true, ...rest }, ref) {
  return <RNText ref={ref} allowFontScaling={allowFontScaling} maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
});

export { MAX_FONT_SCALE };
