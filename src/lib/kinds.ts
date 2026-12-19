import type { ThemePalette } from '../theme/palettes';

export type Kind = 'duplicates' | 'screenshots' | 'videos' | 'live' | 'temp';

export const KINDS: Record<Kind, { title: string; icon: string }> = {
  duplicates: { title: 'Duplicates & near-identical', icon: 'copy' },
  screenshots: { title: 'Screenshots', icon: 'phone-portrait' },
  videos: { title: 'Large videos', icon: 'videocam' },
  live: { title: 'Live Photos', icon: 'aperture' },
  temp: { title: 'Temporary files', icon: 'folder-open' },
};

/** Theme-aware icon tint + badge background for a kind. */
export function kindTone(kind: Kind, c: ThemePalette): { tone: string; soft: string } {
  switch (kind) {
    case 'duplicates':
      return { tone: c.info, soft: c.infoSoft };
    case 'screenshots':
      return { tone: c.violet, soft: c.violetSoft };
    case 'videos':
      return { tone: c.warning, soft: c.warningSoft };
    case 'live':
      return { tone: c.success, soft: c.successSoft };
    case 'temp':
      return { tone: c.danger, soft: c.dangerSoft };
  }
}
