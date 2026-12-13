// Use the project path on multi-tenant hosts. A domain match is only a review hint.
export function productKey(value: string, shared: string[]) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return '';
    const host = url.hostname.replace(/^www\./, '').replace(/\.$/, '');
    if (!shared.includes(host)) return host;
    const parts = url.pathname.split('/').filter(Boolean);
    if (['github.com', 'huggingface.co'].includes(host)) {
      parts.splice(
        host === 'huggingface.co' && ['spaces', 'datasets'].includes(parts[0] ?? '') ? 3 : 2,
      );
    }
    if (host === 'play.google.com' || host === 'marketplace.visualstudio.com') {
      const id = url.searchParams.get(host === 'play.google.com' ? 'id' : 'itemName');
      return id ? host + '/' + id : '';
    }
    return [host, ...parts]
      .join('/')
      .replace(/\.git$/i, '')
      .toLowerCase();
  } catch {
    return '';
  }
}

export function checkSubmission(value: string, shared: string[]) {
  const key = productKey(value.trim(), shared);
  if (!key || !/^https:\/\//i.test(value.trim()) || !key.split('/')[0]?.includes('.'))
    return { error: 'Use a complete public HTTPS address without credentials.' };
  const url = new URL(value);
  if (
    /^[0-9.]+$|(^|\.)(localhost|local|internal|invalid|test|home|lan|onion)\.?$/i.test(url.hostname)
  )
    return { error: 'Use the public product website.' };
  if (
    [...url.searchParams.keys()].some((k) =>
      /^(utm_|ref$|aff$|affiliate$|referral$|gclid$|fbclid$)/i.test(k),
    )
  )
    return { error: 'Remove tracking or referral parameters and check again.' };
  return { key };
}
