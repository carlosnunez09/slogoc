-- Sample artworks with varied tags for autocomplete testing
INSERT INTO Artworks (filename, caption, display_caption, tags, status, published_at) VALUES
  ('2025/sample-furry-bust.png', 'Furry Bust Test', 'Furry Bust', '["2025","furry","bust","fullcolor","finished"]', 'published', CURRENT_TIMESTAMP),
  ('2025/sample-feral.png', 'Feral Character Test', 'Feral Test', '["2025","feral","fullcolor","finished"]', 'published', CURRENT_TIMESTAMP),
  ('2025/sample-chibi.png', 'Chibi Icon', 'Chibi', '["2025","chibi","icon","flatcolor","finished"]', 'published', CURRENT_TIMESTAMP),
  ('2025/sample-sketch.png', 'Rough Sketch', 'Sketch', '["2025","furry","halfbody","sketches"]', 'published', CURRENT_TIMESTAMP),
  ('2024/sample-old.png', 'Old Artwork', 'Old', '["2024","furry","fullbody","finished","fullcolor"]', 'published', CURRENT_TIMESTAMP),
  ('2024/sample-protogen.png', 'Protogen Art', 'Protogen', '["2024","protogen","bust","flatcolor","finished"]', 'published', CURRENT_TIMESTAMP);

-- Sample blog post
INSERT INTO BlogPosts (title, content) VALUES
  ('Dev Test Post', 'This is a local development test blog post. It will not appear in production.');

-- Sample commissions — new style (commission_style set, pipeline-driven)
INSERT INTO Commissions (name, name_platform, email, commission_type, commission_style, description, budget, status, gallery_agreed) VALUES
  ('TestUser', 'Twitter/X', 'testuser@example.com', 'Lineart - Bust - No Background', 'lineart', 'Bust of my wolf fursona. Blue eyes, grey fur, red bandana.', '$3', 'pending', 'yes'),
  ('ArtLover99', 'Discord', 'artlover@example.com', 'Flat Color - Fullbody - Flat Color/Blurred Detailed Background', 'flat_color', 'Full body of a dragon character standing proudly.', '$10', 'coloring', 'no'),
  ('SketchFan', null, 'sketch@example.com', 'Full Render - Halfbody - No Background', 'full_render', 'Half body of a protogen OC in full render style.', '$10', 'sketching', 'yes');

-- Sample commissions — old style (no commission_style, simple status flow)
INSERT INTO Commissions (name, name_platform, email, commission_type, commission_style, description, budget, status, gallery_agreed) VALUES
  ('OldClient', 'Twitter/X', 'oldclient@example.com', 'headshot', null, 'Simple headshot of my fursona from back in the day.', '$25', 'pending', 'yes'),
  ('RetroUser', 'Discord', 'retro@example.com', 'fullbody', null, 'Full body standing pose of a dragon OC.', '$60', 'in_progress', 'no'),
  ('ClassicFan', null, 'classic@example.com', 'halfbody', null, 'Half body of a protogen, old submission style.', '$40', 'accepted', 'yes');
