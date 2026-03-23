export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.hostname === 'slogoc.pages.dev' || url.hostname.endsWith('.slogoc.pages.dev')) {
    return Response.redirect('https://slogoc.com' + url.pathname + url.search, 301);
  }

  return context.next();
}
