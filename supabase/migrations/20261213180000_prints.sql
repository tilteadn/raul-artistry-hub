-- Prints (láminas) are sold separately from the original.
--
-- for_sale keeps meaning "the original is for sale". A print has its own
-- switch and its own characteristics, because reproductions are not the size
-- of the painting:
--   print_for_sale    the print is offered in the store
--   print_price       already existed (unused until now)
--   print_dimensions  size of the print, e.g. "30x40 cm"
--   print_details     free text: paper, limited edition, signed…

alter table public.artworks
  add column if not exists print_for_sale boolean not null default false,
  add column if not exists print_dimensions text,
  add column if not exists print_details text;

-- artworks_ordered lists its columns explicitly; append the new ones so the
-- store and the admin can read them through it.
create or replace view public.artworks_ordered
with (security_invoker = true)
as
with parsed as (
  select
    a.*,
    regexp_replace(btrim(a.title), '\s*\([^)]*\)\s*$', '') as base_title
  from public.artworks a
),
numbered as (
  select
    p.*,
    public.roman_to_int(substring(p.base_title from '\s([IVXLCDM]+)$')) as series_number
  from parsed p
),
keyed as (
  select
    n.*,
    lower(translate(
      case
        when n.series_number is not null then regexp_replace(n.base_title, '\s+[IVXLCDM]+$', '')
        else n.base_title
      end,
      'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'
    )) as series_key
  from numbered n
)
select
  k.id, k.title, k.subtitle, k.collection, k.image_url, k.thumbnail_url,
  k.description, k.dimensions, k.technique, k.year, k.orientation,
  k.featured, k.show_in_gallery, k.for_sale, k.sale_type,
  k.original_available, k.original_price, k.print_price,
  k.created_at, k.updated_at,
  k.series_key,
  k.series_number,
  max(k.created_at) over (partition by k.collection, k.series_key) as series_latest,
  k.print_for_sale,
  k.print_dimensions,
  k.print_details
from keyed k;
