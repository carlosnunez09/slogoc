export async function onRequest(context) {
  const url = new URL(context.request.url);
  const isPreview = url.hostname === 'slogoc.pages.dev' || url.hostname.endsWith('.slogoc.pages.dev');

  // On preview deployments only block the admin panel — everything else works normally with real data
  if (isPreview && url.pathname.startsWith('/admin')) {
    return Response.redirect('https://slogoc.com', 301);
  }

  return context.next();
}
