import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import { Swatch } from '@/components/glass/Swatch';
import { colorFamily } from '@/domain/glass';
import { useColors } from '@/theme/theme';
import { photoUri } from '@/lib/photoUri';

/** The item's photo, or its color family swatch when there's no photo yet. */
export function GlassThumb({ uri, family, size = 64 }: { uri: string | null; family: string | null; size?: number }) {
  const c = useColors();
  // A dark lead edge, like a piece of glass set in came.
  const box = { width: size, height: size, borderRadius: 10, borderColor: c.lead };
  if (uri) {
    return <Image source={{ uri: photoUri(uri) }} style={[styles.thumb, box]} contentFit="cover" accessibilityIgnoresInvertColors />;
  }
  return <Swatch fill={colorFamily(family)?.swatch ?? c.border} style={[styles.thumb, box]} />;
}

const styles = StyleSheet.create({
  thumb: { borderWidth: 2 },
});
