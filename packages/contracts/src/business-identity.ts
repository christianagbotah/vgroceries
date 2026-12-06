import { z } from "zod";

/** Bounded server-generated raster logo, never a user-supplied URL or SVG. */
export const MAX_BUSINESS_LOGO_BYTES = 131072;
export const businessLogoDataUrlSchema = z.string().max(23 + 4 * Math.ceil(MAX_BUSINESS_LOGO_BYTES / 3))
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);
// Null/omitted retains the installation's historical default theme.
export const brandPaletteSchema=z.enum(["forest","ocean","plum","slate","copper"]);
export type BrandPalette=z.infer<typeof brandPaletteSchema>;
export const brandPaletteUpdateSchema=z.strictObject({version:z.number().int().min(0).max(2147483646),palette:brandPaletteSchema.nullable()});
export const businessBrandingViewSchema = z.strictObject({
  version: z.number().int().nonnegative().max(2147483647),
  logoDataUrl: businessLogoDataUrlSchema.nullable(),
  palette: brandPaletteSchema.optional(),
});
export type BusinessBrandingView = z.infer<typeof businessBrandingViewSchema>;

/** Customer-facing identity only. Private business and licensing details
 * must never be included in this projection. */
export const publicBusinessIdentitySchema = z.strictObject({
  businessName: z.string().trim().min(1).max(160).refine(v => !/[\u0000-\u001f\u007f]/.test(v)),
  logoDataUrl: businessLogoDataUrlSchema.optional(),
  palette: brandPaletteSchema.optional(),
});
export type PublicBusinessIdentity = z.infer<typeof publicBusinessIdentitySchema>;
