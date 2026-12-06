-- =====================================================================
-- PROGRAMAR PUBLICACIONES (panel → 🎨 Gráficas → "📅 Programar" y pestaña "📅 Programados")
-- Pegar TODO en Supabase → SQL Editor → New query → Run. Se puede correr más de una vez.
-- Va a salir el cartel "Potential issue detected" por los "drop policy" / "drop function":
-- es seguro, solo reemplaza reglas de esta misma parte. No borra datos de nada más.
-- =====================================================================

-- 1) Lo que hay para publicar (una fila por posteo)
create table if not exists public.programados (
  id             uuid primary key default gen_random_uuid(),
  tipo           text not null check (tipo in ('feed', 'historia', 'reel')),
  archivos       jsonb not null default '[]'::jsonb,         -- [{"ruta": "<id>/01.png", "video": false}, ...]
  texto          text not null default '' check (length(texto) <= 2200),
  cuando         timestamptz not null,
  facebook       boolean not null default true,
  estado         text not null default 'programado' check (estado in ('programado', 'publicando', 'publicado', 'error', 'cancelado')),
  resultado      text,
  link           text,
  creado_por     text not null default (auth.jwt() ->> 'email'),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.programados enable row level security;

drop policy if exists "miembros ven programados" on public.programados;
create policy "miembros ven programados" on public.programados
  for select to authenticated using (public.es_miembro());

drop policy if exists "miembros crean programados" on public.programados;
create policy "miembros crean programados" on public.programados
  for insert to authenticated with check (public.es_miembro() and estado = 'programado');

-- cambiar solo lo que no salió todavía (cancelar, cambiar hora/texto) o reintentar uno con error
drop policy if exists "miembros cambian programados" on public.programados;
create policy "miembros cambian programados" on public.programados
  for update to authenticated using (public.es_miembro() and estado in ('programado', 'error'))
  with check (public.es_miembro() and estado in ('programado', 'cancelado'));

drop policy if exists "miembros borran programados" on public.programados;
create policy "miembros borran programados" on public.programados
  for delete to authenticated using (public.es_miembro() and estado <> 'publicando');

-- 2) Carpeta pública para las imágenes y videos (Instagram los toma de un link). Se borran solos al publicarse.
insert into storage.buckets (id, name, public, file_size_limit)
values ('programados', 'programados', true, 104857600)   -- hasta 100 MB por archivo
on conflict (id) do update set public = true, file_size_limit = 104857600;

drop policy if exists "miembros suben programados" on storage.objects;
create policy "miembros suben programados" on storage.objects
  for insert to authenticated with check (bucket_id = 'programados' and public.es_miembro());

drop policy if exists "miembros ven archivos programados" on storage.objects;
create policy "miembros ven archivos programados" on storage.objects
  for select to authenticated using (bucket_id = 'programados' and public.es_miembro());

drop policy if exists "miembros borran archivos programados" on storage.objects;
create policy "miembros borran archivos programados" on storage.objects
  for delete to authenticated using (bucket_id = 'programados' and public.es_miembro());

-- el bot solo puede borrar archivos de posteos ya publicados o cancelados
drop policy if exists "bot ve archivos terminados" on storage.objects;
create policy "bot ve archivos terminados" on storage.objects
  for select to anon using (bucket_id = 'programados' and exists (
    select 1 from public.programados p where p.id::text = (storage.foldername(name))[1] and p.estado in ('publicado', 'cancelado')));

drop policy if exists "bot borra archivos terminados" on storage.objects;
create policy "bot borra archivos terminados" on storage.objects
  for delete to anon using (bucket_id = 'programados' and exists (
    select 1 from public.programados p where p.id::text = (storage.foldername(name))[1] and p.estado in ('publicado', 'cancelado')));

-- 3) Funciones para el bot de GitHub (usa la clave pública, no ve nada más de la base)
drop function if exists public.bot_tomar_programados();
create function public.bot_tomar_programados() returns setof public.programados
language plpgsql security definer set search_path = public as $$
begin
  -- si una vuelta anterior se cortó a mitad de camino, queda como error para reintentar desde el panel
  update public.programados set estado = 'error', resultado = 'Se cortó mientras se publicaba. Revisá Instagram antes de reintentar.', actualizado_en = now()
   where estado = 'publicando' and actualizado_en < now() - interval '40 minutes';
  return query
    update public.programados set estado = 'publicando', actualizado_en = now()
     where estado = 'programado' and cuando <= now() + interval '2 minutes'
    returning *;
end $$;

drop function if exists public.bot_resultado_programado(uuid, text, text, text);
create function public.bot_resultado_programado(p_id uuid, p_estado text, p_resultado text, p_link text) returns void
language sql security definer set search_path = public as $$
  update public.programados
     set estado = p_estado, resultado = left(p_resultado, 1000), link = p_link, actualizado_en = now()
   where id = p_id and estado = 'publicando' and p_estado in ('publicado', 'error');
$$;

revoke all on function public.bot_tomar_programados() from public;
revoke all on function public.bot_resultado_programado(uuid, text, text, text) from public;
grant execute on function public.bot_tomar_programados() to anon;
grant execute on function public.bot_resultado_programado(uuid, text, text, text) to anon;

-- 4) Colaboradores de Instagram (05/12): hasta 3 cuentas invitadas a compartir el posteo
alter table public.programados add column if not exists colaboradores jsonb not null default '[]'::jsonb;
