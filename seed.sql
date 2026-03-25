-- Sample artworks with varied tags for autocomplete testing
INSERT INTO Artworks (filename, caption, display_caption, tags) VALUES
  ('2025/sample-furry-bust.png', 'Furry Bust Test', 'Furry Bust', '["2025","furry","bust","fullcolor","finished"]'),
  ('2025/sample-feral.png', 'Feral Character Test', 'Feral Test', '["2025","feral","fullcolor","finished"]'),
  ('2025/sample-chibi.png', 'Chibi Icon', 'Chibi', '["2025","chibi","icon","flatcolor","finished"]'),
  ('2025/sample-sketch.png', 'Rough Sketch', 'Sketch', '["2025","furry","halfbody","sketches"]'),
  ('2024/sample-old.png', 'Old Artwork', 'Old', '["2024","furry","fullbody","finished","fullcolor"]'),
  ('2024/sample-protogen.png', 'Protogen Art', 'Protogen', '["2024","protogen","bust","flatcolor","finished"]');

-- Sample blog post
INSERT INTO BlogPosts (title, content) VALUES
  ('Dev Test Post', 'This is a local development test blog post. It will not appear in production.');

-- Sample commissions
INSERT INTO Commissions (name, name_platform, email, commission_type, description, budget, status, gallery_agreed) VALUES
  ('TestUser', 'Twitter/X', 'testuser@example.com', 'headshot', 'Headshot of my wolf fursona. Blue eyes, grey fur, red bandana.', '$25', 'pending', 'yes'),
  ('ArtLover99', 'Discord', 'artlover@example.com', 'fullbody', 'Full body ref of a dragon character standing proudly.', '$60', 'in_progress', 'no'),
  ('SketchFan', null, 'sketch@example.com', 'halfbody', 'Half body of a protogen OC.', '$40', 'accepted', 'yes');
