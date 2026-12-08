export const contentAssets = Object.freeze({
  illustrations: ['music-box-flower'],
  melodies: ['music-box-theme'],
});

export function safeExternalLink(value) {
  if (typeof value !== 'string' || value.length > 1024 || !/^https:\/\//iu.test(value) || /[\x00-\x20\x7f]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function publishableLocales(content, locale) {
  return content?.locales?.[locale === 'id' ? 'id' : 'en'] ?? content?.locales?.en ?? content?.locales?.id ?? null;
}
