-- Seed data for FAQ entries
INSERT INTO faq_entries (question, answer, sort_order) VALUES
('Wie funktioniert die Belegorganisation?', 'Sie laden Ihre Belege einfach über unser Portal hoch. Wir kategorisieren und ordnen diese für Ihre EÜR oder den Steuerberater.', 1),
('Welche Dateiformate werden unterstützt?', 'Wir unterstützen alle gängigen Formate: PDF, JPG, PNG, PNG und HEIC. Scans oder Fotos von Belegen sind problemlos möglich.', 2),
('Wie sicher sind meine Daten?', 'Ihre Daten werden verschlüsselt in Deutschland gespeichert. Nur Sie und Ihr Steuerberater haben darauf Zugriff.', 3),
('Kann ich auch ohne Steuerberater nutzen?', 'Natürlich! Sie können alle Ihre Belege eigenständig verwalten und bei Bedarf an Ihren Steuerberater übergeben.', 4),
('Wie schnell werden Anträge bearbeitet?', 'Standardmäßig innerhalb von 3-5 Werktagen. Bei dringenden Anfragen bieten wir eine Express-Bearbeitung an.', 5),
('Gibt es eine Mindestvertragslaufzeit?', 'Nein, Sie können monatlich kündigen. Wir möchten, dass Sie aus Überzeugung bleiben.', 6);


-- Seed data for site settings
INSERT INTO site_settings (key, value) VALUES
('company_name', 'BüroKlarNie'),
('tagline', 'Deine Belege. Klar und einfach organisiert.'),
('contact_email', 'kontakt@bueroklarnie.de'),
('contact_phone', '+49 123 456789'),
('address', 'Musterstraße 1, 12345 Berlin'),
('datenschutz_url', '/datenschutz'),
('impressum_url', '/impressum');


-- Seed data for pricing plans
INSERT INTO pricing_plans (name, subtitle, price_text, description, features, is_featured, sort_order) VALUES
('Starter', 'Für Gelegenheits-Nutzer', '0 €', 'Perfekt für Selbstständige mit wenigen Dokumenten.', ARRAY['30 Belege pro Monat', 'E-Mail Support', 'Grundlegende Kategorisierung', 'PDF Export'], false, 1),
('Professional', 'Für regelmäßige Selbstständige', '29 €/Monat', 'Die optimale Lösung für aktive Unternehmer.', ARRAY['Unbegrenzte Belege', 'Prioritäts-Support', 'Automatische Zuordnung', 'Steuerberater-Export', 'DMS Integration'], true, 2),
('Enterprise', 'Für Unternehmen und Steuerberater', '99 €/Monat', 'Für größere Unternehmen und Buchhaltungsfirmen.', ARRAY['Alles aus Professional', 'API-Zugang', 'Multi-Account', 'Persönlicher Ansprechpartner', 'Individuelle Reports', 'White-Label Option'], false, 3);


-- Seed data for process steps
INSERT INTO process_steps (title, description, icon, sort_order) VALUES
('Belege hochladen', 'Laden Sie Ihre Rechnungen, Quittungen und Dokumente einfach per Drag & Drop hoch.', 'Upload', 2),
('Automatische Zuordnung', 'Unser System kategorisiert und ordnet Ihre Belege automatisch den passenden Konten zu.', 'FileCheck', 3),
('Prüfung durch BüroKlarNie', 'Unsere Experten prüfen Ihre Dokumente auf Vollständigkeit und Richtigkeit.', 'CheckCircle', 4),
('Export an Steuerberater', 'Auf Knopfdruck erhalten Sie – oder Ihr Steuerberater – alle Belege sortiert und digitalisiert.', 'Send', 5);


-- Seed data for trust items
INSERT INTO trust_items (title, description, icon, sort_order) VALUES
('DSGVO-konform', 'Alle Daten werden verschlüsselt in Deutschland gespeichert und verarbeitet.', 'Shield', 1),
('Made in Germany', 'Entwickelt von erfahrenen Steuer-Profis und Software-Experten.', 'Flag', 2),
('100% Digital', 'Keine Papierflut mehr. Alle Dokumente sicher und verfügbar in der Cloud.', 'Cloud', 3),
('Steuerberater-Integration', 'Nahtlose Zusammenarbeit mit Ihrem Steuerberater über digitale Kanäle.', 'UserCheck', 4);
;
