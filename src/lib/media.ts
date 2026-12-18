/**
 * Optimizes Cloudinary CDN image URLs dynamically (`f_auto,q_auto`) with optional
 * face-aware portrait resizing, leaving non-Cloudinary URLs untouched.
 */
export function optimizeMediaUrl(url: string | null | undefined, size?: number): string | undefined {
  if (!url) return undefined;
  const marker = '/image/upload/';
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) {
    return url;
  }
  const idx = url.indexOf(marker);
  const rest = url.slice(idx + marker.length);
  // Avoid double-transforming if transforms already injected
  if (rest.startsWith('f_auto') || rest.startsWith('w_')) {
    return url;
  }
  const transforms = size
    ? `f_auto,q_auto,w_${size},h_${size},c_fill,g_face`
    : 'f_auto,q_auto';
  return `${url.slice(0, idx + marker.length)}${transforms}/${rest}`;
}
