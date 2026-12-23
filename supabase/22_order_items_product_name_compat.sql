begin;

alter table public.order_items
  add column if not exists product_name text not null default '';

notify pgrst, 'reload schema';
commit;
