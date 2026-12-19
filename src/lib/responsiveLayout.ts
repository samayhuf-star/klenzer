/**
 * Responsive layout math for iPhone, iPad (portrait/landscape, 13") and Apple Silicon Mac ("Designed for iPad").
 * Phones are unchanged; wide windows get a centered, comfortable column and adaptive grids. Pure, so it is unit tested.
 */
export type ResponsiveLayout = {
  width: number;
  height: number;
  /** Window is at least a tablet-ish width (>= 700). */
  isWide: boolean;
  /** Roomy window (>= 1000): split views and 3-column grids. */
  isExtraWide: boolean;
  isLandscape: boolean;
  /** Max width of the main content column. */
  contentMaxWidth: number;
  /** Narrower column for single-purpose screens (onboarding, paywall, done). */
  narrowMaxWidth: number;
  /** Horizontal page padding. */
  gutter: number;
  /** Columns for card grids. */
  columns: 1 | 2 | 3;
  /** Two-pane layouts (e.g. hero | content) make sense. */
  splitView: boolean;
};

export function computeLayout(width: number, height: number): ResponsiveLayout {
  const isWide = width >= 700;
  const isExtraWide = width >= 1000;
  return {
    width,
    height,
    isWide,
    isExtraWide,
    isLandscape: width > height,
    contentMaxWidth: isExtraWide ? 1080 : isWide ? 760 : width,
    narrowMaxWidth: isWide ? 560 : width,
    gutter: isExtraWide ? 32 : isWide ? 28 : 18,
    columns: isExtraWide ? 3 : isWide ? 2 : 1,
    splitView: isExtraWide || (isWide && width > height),
  };
}

