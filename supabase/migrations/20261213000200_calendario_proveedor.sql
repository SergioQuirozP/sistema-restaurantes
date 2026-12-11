-- Si se borra un proveedor (por ejemplo, al borrar los datos de ejemplo), el evento se queda y solo pierde el proveedor.
alter table public.eventos drop constraint eventos_restaurante_id_proveedor_id_fkey;
alter table public.eventos
  add constraint eventos_restaurante_id_proveedor_id_fkey
  foreign key (restaurante_id, proveedor_id) references public.proveedores (restaurante_id, id)
  on delete set null (proveedor_id);