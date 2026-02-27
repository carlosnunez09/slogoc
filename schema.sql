-- Create BlogPosts table
CREATE TABLE IF NOT EXISTS BlogPosts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Artworks table
CREATE TABLE IF NOT EXISTS Artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    caption TEXT,
    tags TEXT, -- Store as JSON array string like '["tag1", "tag2"]'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);