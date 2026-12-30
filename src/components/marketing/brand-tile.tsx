/** A platform's own mark, so people spot the account they use without reading. */

import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

type Glyph = ComponentProps<typeof Ionicons>['name'];

/** The platforms' own colors: they don't follow our theme. */
const BRANDS: Record<string, { glyph: Glyph; color: string }> = {
  instagram: { glyph: 'logo-instagram', color: '#D62F7F' },
  tiktok_posts: { glyph: 'logo-tiktok', color: '#111111' },
  meta: { glyph: 'logo-facebook', color: '#1877F2' },
  youtube: { glyph: 'logo-youtube', color: '#E62117' },
  google: { glyph: 'logo-google', color: '#3B78E7' },
};

export function BrandTile({ platform, size = 40, faded = false }: { platform: string; size?: number; faded?: boolean }) {
  const brand = Object.hasOwn(BRANDS, platform) ? BRANDS[platform] : { glyph: 'link' as Glyph, color: '#6B6F66' };
  return (
    <View
      aria-hidden
      style={[styles.tile, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: brand.color }, faded && styles.faded]}>
      <Ionicons name={brand.glyph} size={size * 0.56} color="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  // The hairline keeps TikTok's black tile visible on a dark background.
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)' },
  faded: { opacity: 0.45 },
});
