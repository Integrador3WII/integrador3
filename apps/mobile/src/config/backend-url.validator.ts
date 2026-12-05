export function isAllowedBackendUrl(url: URL): boolean {
  if (url.username || url.password || url.hash) {
    return false;
  }

  if (url.protocol === 'https:') {
    return true;
  }

  return (
    __DEV__ &&
    url.protocol === 'http:' &&
    url.hostname === '127.0.0.1' &&
    url.port === '8080'
  );
}
