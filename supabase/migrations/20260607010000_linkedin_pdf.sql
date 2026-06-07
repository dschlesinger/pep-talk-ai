-- Add a storage path for the user's LinkedIn "Save to PDF" export.
-- Mirrors resume_path: the PDF lands in the private `resumes` bucket and is
-- parsed by Unsiloed into the LinkedIn section of profile_text. LinkedIn blocks
-- URL scraping, so an uploaded PDF is how we ingest real LinkedIn content.
alter table public.profiles
  add column if not exists linkedin_pdf_path text;
