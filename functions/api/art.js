export async function onRequestGet(context) {
    const { env } = context;

    try {
        const { results } = await env.DB.prepare('SELECT * FROM Artworks ORDER BY created_at DESC').all();

        // We parse the tags since SQLite stores them as a JSON string
        const artworks = results.map(art => ({
            ...art,
            tags: art.tags ? JSON.parse(art.tags) : [],
            url: art.filename.startsWith('/') ? art.filename : `/api/image/${art.filename}`
        }));

        return new Response(JSON.stringify(artworks), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { 'Content-Type': 'application/json' },
            status: 500
        });
    }
}
