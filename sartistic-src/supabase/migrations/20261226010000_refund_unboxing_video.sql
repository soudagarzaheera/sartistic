-- Refund requests now need an unboxing video as well as photos, submitted
-- within 24 hours of delivery (rule: src/lib/returns.ts, enforced on the server).
--
-- RUN THIS BEFORE DEPLOYING the matching site code. Safe to run early and safe
-- to run more than once. Existing requests keep video_path NULL.

ALTER TABLE public.refund_requests ADD COLUMN IF NOT EXISTS video_path text;
COMMENT ON COLUMN public.refund_requests.video_path IS
  'Unboxing video in the private return-evidence bucket; NULL on requests made before it was required';

-- Let the private evidence bucket take videos, up to 50 MB (the most Supabase's
-- Free plan allows per file). Photos are still limited to 10 MB by the site.
-- Upload and read policies are unchanged.
UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/avif','image/gif',
                               'video/mp4','video/quicktime','video/webm','video/3gpp']
WHERE id = 'return-evidence';
