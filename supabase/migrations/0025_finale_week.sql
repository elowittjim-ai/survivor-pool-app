-- Final week switch: while it's on, the current week's pick is a "who will
-- win" pick instead of a "who survives" pick. The admin skips recording that
-- week's eliminations and declares the winner instead, so the finale week
-- stays the current week and its picks decide the pot.

alter table public.season_state
  add column if not exists is_finale boolean not null default false;

notify pgrst, 'reload schema';

select current_week, is_finale, is_complete from public.season_state where id = 1;
