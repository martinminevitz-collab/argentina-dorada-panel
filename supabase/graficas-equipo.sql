-- =====================================================================
-- GRÁFICAS A MEDIO HACER, COMPARTIDAS POR EL EQUIPO (panel → resultado → "Gráfica")
-- Cada gráfica queda guardada hasta que alguien toca "Publicado". Las olvidadas se borran a los 30 días.
-- Pegar TODO en Supabase → SQL Editor → New query → Run. Se puede correr más de una vez.
-- Va a salir el cartel "Potential issue detected" por el "drop policy" y el "delete": es seguro, solo tocan esta tabla nueva.
-- =====================================================================

create table if not exists public.graficas_equipo (
  evento_id      text primary key,
  evento_titulo  text not null default '',
  datos          jsonb not null,
  fotos          jsonb not null default '[]'::jsonb,
  version        text not null,
  guardado_por   text not null default (auth.jwt() ->> 'email'),
  actualizado_en timestamptz not null default now()
);

alter table public.graficas_equipo enable row level security;

drop policy if exists "miembros usan graficas" on public.graficas_equipo;
create policy "miembros usan graficas" on public.graficas_equipo
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

grant select, insert, update, delete on public.graficas_equipo to authenticated;

select cron.schedule(
  'limpiar-graficas-equipo',
  '41 7 * * *',
  $$delete from public.graficas_equipo where actualizado_en < now() - interval '30 days'$$
);
