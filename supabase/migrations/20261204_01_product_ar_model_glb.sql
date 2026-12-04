-- Add ar_model_glb column to public.products for storing 3D .glb asset URLs
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS ar_model_glb TEXT;
