// What a cited web page says about itself, read from its meta tags. Every
// field is optional because many pages leave some out.
export type LinkPreview = {
  title?: string;
  description?: string;
  siteName?: string;
  published?: string; // ISO date
};
