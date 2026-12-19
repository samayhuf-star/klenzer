export const fonts = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'Fraunces_700Bold',
};

export const radius = { sm: 14, md: 20, lg: 28, xl: 34, pill: 999 };

/** Dynamic Type ceilings. Layouts are built to reflow up to these multipliers. */
export const MAX_FONT_SCALE = { body: 1.5, title: 1.3, hero: 1.15, chrome: 1.2 } as const;

/** Minimum touch target (points). */
export const MIN_TARGET = 44;
