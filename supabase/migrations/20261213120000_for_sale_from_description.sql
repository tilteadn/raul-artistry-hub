-- The store used to treat an artwork as "for sale" when its description
-- contained "A la venta". From now on the for_sale column is the source of
-- truth, toggled from the admin panel. Carry the current selection over.
--
-- Descriptions are left untouched here: clearing the "A la venta" text is a
-- separate, visible change to the public gallery.
update public.artworks
set for_sale = true
where description ilike '%A la venta%'
  and for_sale = false;
