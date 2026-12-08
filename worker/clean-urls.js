// Clean URLs for the static site: /courses instead of /courses.html
const PAGES = new Set([
  'index', 'teacher', 'courses', 'membership', 'virtual-session',
  'resources', 'contact', 'privacy-policy', 'terms-conditions',
  'signup', 'login', 'account'
]);
const ORIGIN = 'https://atmanyayoga.github.io';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const host = url.hostname.toLowerCase();

    if (host === 'atmanyayoga.in') {
      url.hostname = 'www.atmanyayoga.in';
      return Response.redirect(url.toString(), 301);
    }

    let path = url.pathname;
    if (path.length > 1 && path.endsWith('/')) {
      url.pathname = path.slice(0, -1);
      return Response.redirect(url.toString(), 301);
    }

    if (path === '/index' || path === '/index.html') {
      url.pathname = '/';
      return Response.redirect(url.toString(), 301);
    }

    if (path.endsWith('.html')) {
      const base = path.slice(0, -5).replace(/^\//, '');
      if (PAGES.has(base)) {
        url.pathname = '/' + base;
        return Response.redirect(url.toString(), 301);
      }
    }

    const name = path.replace(/^\//, '');
    if (name && !name.includes('.') && PAGES.has(name)) {
      const target = ORIGIN + '/' + name + '.html' + (url.search || '');
      const res = await fetch(target, { headers: { Accept: 'text/html' } });
      return new Response(res.body, {
        status: res.status,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=3600'
        }
      });
    }

    const target = ORIGIN + url.pathname + (url.search || '');
    const res = await fetch(target, { method: req.method, headers: req.headers });
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
};
