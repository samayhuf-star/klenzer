import { Image } from 'expo-image';
import { View } from 'react-native';
import { sheepAssetKey, type SheepMood } from '../lib/mascot';

const URI = {
  happy: '/mascot/sheep-happy.png',
  calm: '/mascot/sheep-calm.png',
  heavy: '/mascot/sheep-heavy.png',
} as const;

type Props = {
  mood?: SheepMood;
  size?: number;
  shedding?: boolean;
};

function webUri(path: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) return `${window.location.origin}${path}`;
  return path;
}

/** Web: static mascot for Expo web / screenshot demo (public /mascot assets). */
export function Sheep({ mood = 'calm', size = 180 }: Props) {
  const asset = sheepAssetKey(mood);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={{ uri: webUri(URI[asset]) }} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
    </View>
  );
}

export const SheepMascot = Sheep;