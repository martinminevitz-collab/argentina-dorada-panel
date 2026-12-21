-- =====================================================================
-- PUBLICAR AHORA (panel → Gráficas → "Programar en IG" → botón "Publicar ahora")
-- Despierta al bot Publicador en el momento, en vez de esperar su pasada de cada 15 minutos.
-- Usa la función despertar_bot y la llave de GitHub que ya están guardadas (Vault). No hay claves nuevas.
-- Pegar TODO en Supabase → SQL Editor → New query → Run. Se puede correr más de una vez.
-- No borra nada: no debería salir el cartel "Potential issue detected".
-- =====================================================================

create or replace function public.publicar_ya()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  -- solo los miembros del equipo
  if not public.es_miembro() then
    raise exception 'Solo miembros del equipo';
  end if;
  -- solo si hay algo para salir ya (evita despertar al bot por nada)
  if not exists (
    select 1 from public.programados
    where estado = 'programado' and cuando <= now() + interval '2 minutes'
  ) then
    return false;
  end if;
  perform public.despertar_bot('publicador.yml');
  return true;
end;
$$;

revoke all on function public.publicar_ya() from public, anon;
grant execute on function public.publicar_ya() to authenticated;
