-- Despierta al bot "Rankings LA 2028" los martes a las 6:23 y 12:23 (hora argentina; acá va en UTC).
-- Usa la función despertar_bot y la llave que ya están guardadas. No borra nada. Se puede correr más de una vez.
select cron.schedule(
  'despertar-rankings',
  '23 9,15 * * 2',
  $$select public.despertar_bot('tracker-tiro.yml')$$
);
