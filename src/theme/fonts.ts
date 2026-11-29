/**
 * Custom fonts loaded once at app start (App.tsx → useFonts).
 *
 * Imported from the per-weight subfolders on purpose: importing from
 * '@expo-google-fonts/nunito' itself `require`s all 16 Nunito files, and
 * Metro bundles every file that is required. Only the two weights the
 * v2 design uses are shipped this way.
 *
 * Each key is the font-family name to use in styles (see `font` in
 * tokens.ts). One file = one weight, so never add `fontWeight` to a style
 * that uses these families: web would draw a fake "synthetic" bold on top
 * and Android can fall back to the system font.
 */
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';

export const appFonts = {
  Nunito_800ExtraBold,
  Nunito_900Black,
};
