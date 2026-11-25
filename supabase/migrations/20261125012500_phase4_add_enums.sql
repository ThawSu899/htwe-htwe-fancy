ALTER TYPE public.rental_status ADD VALUE IF NOT EXISTS 'pending_conflict';
ALTER TYPE public.item_status ADD VALUE IF NOT EXISTS 'damaged';
ALTER TYPE public.item_status ADD VALUE IF NOT EXISTS 'available';
