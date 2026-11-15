/** Endpoint normalization shared by Host configuration and the settings page. */

/**
 * Accept one OpenAI-compatible base URL and remove trailing slashes.
 * @param value - URL supplied by the profile or the settings page.
 * @returns the normalized URL.
 * Rejects non-HTTP schemes, credentials, and fragments: reasoning text is sent
 * to this URL verbatim, so a value the model server could misinterpret is not
 * an acceptable endpoint.
 */
export function endpointUrl(value: string): string {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username !== '' || url.password !== '' || url.hash !== '') {
    throw new Error('PLaMo endpoint must be an HTTP(S) URL without credentials or a fragment')
  }
  return url.href.replace(/\/+$/, '')
}
