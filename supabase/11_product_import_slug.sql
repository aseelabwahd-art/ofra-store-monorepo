-- Required for the admin importer to upsert via on_conflict=slug.
-- If creation fails, review duplicates before retrying. No products are deleted.
-- SELECT slug, count(*) FROM public.products WHERE slug IS NOT NULL
-- GROUP BY slug HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS ofra_products_slug_unique ON public.products (slug);
