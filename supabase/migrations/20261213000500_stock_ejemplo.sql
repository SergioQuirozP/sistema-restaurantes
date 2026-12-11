-- Stock de ejemplo realista: la mayoría con stock de sobra y unos pocos por debajo del mínimo.
update public.insumos set stock_actual = round(stock_minimo * case when abs(hashtext(nombre)) % 7 = 0 then 0.6 else 1.5 + (abs(hashtext(nombre)) % 15) / 10.0 end, 3)
 where es_ejemplo and stock_actual = 0 and stock_minimo > 0;
