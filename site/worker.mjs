// Serves the static build. `.html` requests are mapped to the clean asset
// path before asking the asset binding, so local page links load directly
// instead of being stored as redirect responses by service workers.
function cleanAssetPath(pathname) {
  if (!pathname.endsWith('.html')) return pathname;
  const base = pathname.slice(0, -5);
  if (base === '' || base === '/index') return '/';
  if (base.endsWith('/index')) return `${base.slice(0, -5)}/`;
  return base;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const clean = cleanAssetPath(url.pathname);
      if (clean !== url.pathname) {
        const target = new URL(url.toString());
        target.pathname = clean;
        return env.ASSETS.fetch(new Request(target.toString(), request));
      }
    }
    return env.ASSETS.fetch(request);
  },
};
