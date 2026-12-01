import { useMemo } from 'react';
import { lightColors, useColors, type Palette } from '../theme';

export type Kind = 'photos' | 'duplicates' | 'similar' | 'blurry' | 'screenshots' | 'videos' | 'videoDuplicates' | 'shortVideos' | 'screenRecordings' | 'live' | 'temp' | 'forwarded' | 'aiImages';

export type KindMeta = { title: string; icon: string; tone: string; soft: string };

/** Category titles, icons and colors for a palette. */
export function kindsFor(colors: Palette): Record<Kind, KindMeta> {
  return {
  photos: { title: 'Photos', icon: 'image', tone: colors.sky, soft: colors.skySoft },
  similar: { title: 'Similar', icon: 'images', tone: colors.blue, soft: colors.blueSoft },
  duplicates: { title: 'Duplicate', icon: 'copy', tone: colors.violet, soft: colors.violetSoft },
  blurry: { title: 'Blurry', icon: 'eye-off', tone: colors.amber, soft: colors.amberSoft },
  screenshots: { title: 'Screenshots', icon: 'phone-portrait', tone: colors.coral, soft: colors.coralSoft },
  videos: { title: 'Large videos', icon: 'film', tone: colors.amber, soft: colors.amberSoft },
  videoDuplicates: { title: 'Duplicate videos', icon: 'videocam', tone: colors.violet, soft: colors.violetSoft },
  shortVideos: { title: 'Short recordings', icon: 'timer-outline', tone: colors.sky, soft: colors.skySoft },
  screenRecordings: { title: 'Screen recordings', icon: 'recording-outline', tone: colors.coral, soft: colors.coralSoft },
  live: { title: 'Live Photos', icon: 'aperture', tone: colors.green, soft: colors.mintSoft },
  forwarded: { title: 'Chat images', icon: 'chatbubbles', tone: colors.green, soft: colors.mintSoft },
  aiImages: { title: 'AI Images', icon: 'sparkles', tone: colors.violet, soft: colors.violetSoft },
  temp: { title: 'Temporary files', icon: 'folder-open', tone: colors.danger, soft: colors.dangerSoft },
};
}

/** Light-palette metadata, for code outside React. */
export const KINDS = kindsFor(lightColors);

/** The active palette's metadata. */
export function useKinds(): Record<Kind, KindMeta> {
  const colors = useColors();
  return useMemo(() => kindsFor(colors), [colors]);
}
