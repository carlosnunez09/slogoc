export async function onRequestGet(context) {
    const { env } = context;

    try {
        const { results } = await env.DB.prepare('SELECT * FROM Artworks ORDER BY id DESC').all();

        // We parse the tags since SQLite stores them as a JSON string
        const artworks = results.map(art => {
            // Check if the filename contains the local folder prefix from the sync script
            let r2Key = art.filename;
            if (r2Key.startsWith('/assets/watermarked/')) {
                r2Key = r2Key.replace('/assets/watermarked/', '');
            }
            return {
                ...art,
                tags: art.tags ? JSON.parse(art.tags) : [],
                url: `/api/image/${r2Key}`
            };
        });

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
