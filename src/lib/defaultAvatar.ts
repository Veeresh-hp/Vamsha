/**
 * Editorial default portrait SVG data URLs matching Vamsha's Botanical Parchment theme.
 * Used automatically whenever a family member does not have an uploaded photograph yet.
 */

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const MALE_PORTRAIT_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect width="120" height="120" rx="60" fill="#E8F0EA"/>
  <circle cx="60" cy="60" r="56" fill="#DCE8DF"/>
  <path d="M24 114c4-22 18-34 36-34s32 12 36 34" fill="#193D32"/>
  <path d="M47 80l13 13 13-13" fill="#F8F7F2"/>
  <rect x="52" y="65" width="16" height="18" rx="7" fill="#D9A882"/>
  <circle cx="60" cy="48" r="20" fill="#E5B893"/>
  <path d="M40 46c0-13 9-22 21-22 11 0 19 8 19 20-4-7-11-10-20-10-8 0-15 4-20 12z" fill="#2A2E2B"/>
  <circle cx="53" cy="49" r="2" fill="#252923"/>
  <circle cx="67" cy="49" r="2" fill="#252923"/>
  <path d="M55 58c3 2.2 7 2.2 10 0" stroke="#9C6A4E" stroke-width="2" stroke-linecap="round"/>
</svg>
`);

const FEMALE_PORTRAIT_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect width="120" height="120" rx="60" fill="#FFF3E0"/>
  <circle cx="60" cy="60" r="56" fill="#FBEBD2"/>
  <path d="M36 52c0-18 11-30 24-30s24 12 24 30v24c0 4-3 7-7 7H43c-4 0-7-3-7-7V52z" fill="#2E2A27"/>
  <path d="M24 114c4-22 18-33 36-33s32 11 36 33" fill="#8C4E32"/>
  <path d="M42 87c6 7 12 10 18 10s12-3 18-10" stroke="#C4A46A" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="53" y="65" width="14" height="16" rx="6" fill="#E0AF89"/>
  <circle cx="60" cy="49" r="19" fill="#E8BA96"/>
  <path d="M41 47c4-11 13-16 21-16 8 0 14 5 17 14-5-4-11-6-18-6-7 0-14 3-20 8z" fill="#2E2A27"/>
  <circle cx="60" cy="43" r="2" fill="#BA1A1A"/>
  <circle cx="53" cy="50" r="2" fill="#252923"/>
  <circle cx="67" cy="50" r="2" fill="#252923"/>
  <path d="M55 58c3 2.2 7 2.2 10 0" stroke="#A66A52" stroke-width="2" stroke-linecap="round"/>
</svg>
`);

const NEUTRAL_PORTRAIT_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect width="120" height="120" rx="60" fill="#EFEEE9"/>
  <circle cx="60" cy="60" r="56" fill="#E5E4DE"/>
  <path d="M25 114c4-21 17-33 35-33s31 12 35 33" fill="#5D7065"/>
  <circle cx="60" cy="49" r="20" fill="#C4B6A6"/>
  <circle cx="53" cy="49" r="2" fill="#3B423E"/>
  <circle cx="67" cy="49" r="2" fill="#3B423E"/>
  <path d="M55 58c3 2 7 2 10 0" stroke="#7A6D60" stroke-width="2" stroke-linecap="round"/>
</svg>
`);

export function getDefaultAvatarUrl(gender?: string | null): string {
  if (gender === 'female') return FEMALE_PORTRAIT_SVG;
  if (gender === 'male') return MALE_PORTRAIT_SVG;
  return NEUTRAL_PORTRAIT_SVG;
}
