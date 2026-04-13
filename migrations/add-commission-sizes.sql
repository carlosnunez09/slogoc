-- Migration: Add new commission sizes (Standard Reference Sheet, Custom Reference Sheet, Multiple Characters)
-- No schema changes required — commission_size is a TEXT column with no enum constraint.
-- This file adds sample seed entries for local development/testing of the new sizes.
-- Note: commission_size is NOT a separate DB column; it is embedded in commission_type and
-- computed at runtime. Only commission_style is stored as a dedicated column.

-- Standard Reference Sheet samples (fixed prices: Lineart $30, Flat Color $45, Full Render $70)
INSERT INTO Commissions (name, name_platform, email, commission_type, commission_style, description, budget, status, gallery_agreed) VALUES
  ('RefSheetTest', 'Twitter/X', 'refsheet@example.com',
   'Lineart - Standard Reference Sheet - Transparent/Simple/Photo Background',
   'lineart',
   'Standard ref sheet for my wolf fursona. Front/back fullbody, headshot, color palette.',
   '$30', 'pending', 'yes'),
  ('FlatRefTest', 'Discord', 'flatref@example.com',
   'Flat Color - Standard Reference Sheet - Transparent/Simple/Photo Background',
   'flat_color',
   'Standard ref sheet for a dragon OC with flat colors.',
   '$45', 'pending', 'no');

-- Custom Reference Sheet sample (price TBD)
INSERT INTO Commissions (name, name_platform, email, commission_type, commission_style, description, budget, status, gallery_agreed) VALUES
  ('CustomRefTest', 'Toyhouse', 'customref@example.com',
   'Custom Reference Sheet - TBD',
   null,
   'I want a custom ref sheet with 3 fullbodies, 2 headshots, and a detailed accessories sheet.',
   'TBD', 'pending', 'no');

-- Multiple Characters sample (price TBD)
INSERT INTO Commissions (name, name_platform, email, commission_type, commission_style, description, budget, status, gallery_agreed) VALUES
  ('MultiCharTest', 'Instagram', 'multichar@example.com',
   'Multiple Characters - TBD',
   null,
   'Commission of my wolf and dragon OCs together in a fullbody scene.',
   'TBD', 'pending', 'yes');
