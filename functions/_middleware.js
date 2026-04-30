export async function onRequest(context) {
  const url = new URL(context.request.url);

  // Root pages.dev is the production alias — redirect everything to the canonical domain
  // so Zero Trust on slogoc.com can't be bypassed by hitting this URL directly
  if (url.hostname === 'slogoc.pages.dev') {
    return Response.redirect('https://slogoc.com' + url.pathname + url.search, 301);
  }

  // Subdomain previews (e.g. abc123.slogoc.pages.dev) — block admin only, everything else works
  if (url.hostname.endsWith('.slogoc.pages.dev') && url.pathname.startsWith('/admin')) {
    return Response.redirect('https://slogoc.com', 301);
  }

  return context.next();
}
