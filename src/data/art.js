// Manual list of recent art to display on the portfolio.
// You can manually add new entries here.
// Provide the path to the image, a caption, and an array of tags.
export const recentArtData = [
    {
        id: 1,
        url: new URL('../assets/watermarked/2024/DesRendered.png', import.meta.url).href,
        caption: 'Rendered portrait test',
        tags: ['Portrait', '2024', 'Des']
    },
    {
        id: 2,
        url: new URL('../assets/watermarked/2024/EthanMap.png', import.meta.url).href,
        caption: 'Ethan Map context art',
        tags: ['Environment', '2024']
    },
    {
        id: 3,
        url: new URL('../assets/watermarked/2025/Adoptable1.png', import.meta.url).href,
        caption: 'Adoptable Character Design',
        tags: ['Design', '2025', 'Adoptable']
    },
    {
        id: 4,
        url: new URL('../assets/watermarked/2025/Artfight1.png', import.meta.url).href,
        caption: 'Artfight entry',
        tags: ['Artfight', '2025']
    }
];
