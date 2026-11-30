
create table public.pdf_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  user_email text,
  academic_year text not null,
  file_path text not null,
  file_name text not null,
  file_size integer,
  created_at timestamptz not null default now()
);
alter table public.pdf_exports enable row level security;

create policy "exports read" on public.pdf_exports for select to authenticated
using (has_role(auth.uid(),'admin'::app_role) or has_role(auth.uid(),'accountant'::app_role) or user_id = auth.uid());

create policy "exports insert" on public.pdf_exports for insert to authenticated
with check (user_id = auth.uid() and (has_role(auth.uid(),'admin'::app_role) or has_role(auth.uid(),'accountant'::app_role)));

create policy "exports admin delete" on public.pdf_exports for delete to authenticated
using (has_role(auth.uid(),'admin'::app_role));

insert into storage.buckets (id, name, public) values ('exports','exports', false)
on conflict (id) do nothing;

create policy "exports bucket read" on storage.objects for select to authenticated
using (bucket_id = 'exports' and (has_role(auth.uid(),'admin'::app_role) or has_role(auth.uid(),'accountant'::app_role) or owner = auth.uid()));

create policy "exports bucket write" on storage.objects for insert to authenticated
with check (bucket_id = 'exports' and (has_role(auth.uid(),'admin'::app_role) or has_role(auth.uid(),'accountant'::app_role)));

create policy "exports bucket delete" on storage.objects for delete to authenticated
using (bucket_id = 'exports' and has_role(auth.uid(),'admin'::app_role));
