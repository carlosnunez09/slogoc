export async function onRequest(context) {
  const url = new URL(context.request.url);
  const isPreview = url.hostname === 'slogoc.pages.dev' || url.hostname.endsWith('.slogoc.pages.dev');

  if (isPreview) {
    // Block admin UI on preview — redirect to production
    if (url.pathname.startsWith('/admin')) {
      return Response.redirect('https://slogoc.com', 301);
    }

    // Block all mutating API calls on preview so the real DB/storage can't be touched
    if (url.pathname.startsWith('/api/') && context.request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Write operations are disabled on preview deployments.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  return context.next();
}
