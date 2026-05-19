export async function onRequestGet(context) {
    const { request } = context;
    const url = new URL(request.url);
    const origin = url.origin;

    // Define the public URLs for the SPA
    // We intentionally exclude /admin and all /api/* routes.
    const pages = [
        '/'
    ];

    let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    const today = new Date().toISOString().split('T')[0];

    for (const page of pages) {
        sitemap += `
    <url>
        <loc>${origin}${page}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>1.0</priority>
    </url>`;
    }

    sitemap += `\n</urlset>`;

    return new Response(sitemap, {
        headers: {
            'Content-Type': 'application/xml;charset=UTF-8',
        },
    });
}
