alter table public.stock_records
  add column if not exists "brand" text not null default '',
  add column if not exists "imageUrl" text not null default '';