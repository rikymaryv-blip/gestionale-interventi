-- Archivio privato; nessun intervento sulle tabelle di preventivi preesistenti.
create table if not exists public.preventivi_220v (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 cliente_id uuid not null references public.clienti(id),
 cantiere_id uuid references public.cantieri(id),
 data date not null default current_date,
 descrizione text not null default '',
 ore numeric not null default 0 check (ore>=0),
 tariffa numeric not null default 0 check (tariffa>=0),
 ricarico numeric not null default 0 check (ricarico>=0),
 materiali jsonb not null default '[]'::jsonb check (jsonb_typeof(materiali)='array'),
 stato text not null default 'BOZZA' check (stato in ('BOZZA','EMESSO')),
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create index if not exists preventivi_220v_owner on public.preventivi_220v(owner_id,updated_at desc);
alter table public.preventivi_220v enable row level security;
revoke all on public.preventivi_220v from anon;
grant select,insert,update,delete on public.preventivi_220v to authenticated;
create policy preventivi_220v_owner_policy on public.preventivi_220v for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

-- Importa un documento per transazione; nessuna sovrascrittura di un documento esistente.
create or replace function public.importa_sonepar_assistita(p_doc jsonb,p_rows jsonb)
returns text language plpgsql security invoker set search_path=public as $$
declare docid uuid; k text; r jsonb; tipo_doc text:=p_doc->>'tipo'; 
begin
 if tipo_doc is null or tipo_doc not in ('bolla','carrello') or coalesce(jsonb_typeof(p_rows),'')<>'array' or coalesce(jsonb_array_length(p_rows),0) not between 1 and 1500 then raise exception 'Documento non valido'; end if;
 if tipo_doc='bolla' then
  if coalesce(p_doc->>'numero_ordine','')='' or coalesce(p_doc->>'numero_ddt','')='' then raise exception 'Ordine e DDT obbligatori'; end if;
  k:='bolla:'||(p_doc->>'numero_ordine')||':'||(p_doc->>'numero_ddt');
 else
  if btrim(coalesce(p_doc->>'nome_carrello',''))='' then raise exception 'Nome carrello obbligatorio'; end if;
  k:='carrello:'||upper(btrim(p_doc->>'nome_carrello'));
 end if;
 perform pg_advisory_xact_lock(hashtext(k));
 if tipo_doc='bolla' and exists(select 1 from public.bolle_acquisto where numero_ordine=p_doc->>'numero_ordine' and numero_ddt=p_doc->>'numero_ddt') then return 'GIA_PRESENTE'; end if;
 if tipo_doc='carrello' and exists(select 1 from public.bolle_acquisto where tipo='carrello' and upper(btrim(nome_carrello))=upper(btrim(p_doc->>'nome_carrello'))) then return 'GIA_PRESENTE'; end if;
 insert into public.bolle_acquisto(tipo,nome,nome_carrello,numero_ordine,numero_ddt,data,creatore_carrello,descrizione_ricerca,usata)
 values(tipo_doc,p_doc->>'nome_carrello',p_doc->>'nome_carrello',p_doc->>'numero_ordine',p_doc->>'numero_ddt',(p_doc->>'data')::date,p_doc->>'creatore_carrello',case when tipo_doc='carrello' then '[220V:IMPORTATA] SONEPAR' else null end,false) returning id into docid;
 for r in select * from jsonb_array_elements(p_rows) loop
  if btrim(coalesce(r->>'codice',''))='' or btrim(coalesce(r->>'descrizione',''))='' or coalesce((r->>'quantita')::numeric,0)<=0 or (r->>'prezzo')::numeric<0 then raise exception 'Riga materiale non valida'; end if;
  insert into public.bolle_righe(bolla_id,codice,descrizione,quantita,prezzo,totale)
  values(docid,upper(btrim(r->>'codice')),r->>'descrizione',(r->>'quantita')::numeric,(r->>'prezzo')::numeric,(r->>'quantita')::numeric*(r->>'prezzo')::numeric);
 end loop;
 return 'IMPORTATO';
end $$;
revoke all on function public.importa_sonepar_assistita(jsonb,jsonb) from public;
grant execute on function public.importa_sonepar_assistita(jsonb,jsonb) to authenticated;

-- Quota applicativa per la lettura delle foto: massimo 12 richieste al giorno per account.
create table if not exists public.quadri_foto_quota (
 owner_id uuid not null references auth.users(id),
 giorno date not null,
 richieste integer not null default 0,
 primary key(owner_id,giorno)
);
alter table public.quadri_foto_quota enable row level security;
revoke all on public.quadri_foto_quota from anon,authenticated;
create or replace function public.consume_quadro_foto_quota()
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; u uuid:=auth.uid();
begin
 if u is null then return false; end if;
 insert into public.quadri_foto_quota(owner_id,giorno,richieste)
 values(u,current_date,1)
 on conflict(owner_id,giorno) do update set richieste=quadri_foto_quota.richieste+1
 where quadri_foto_quota.richieste<12
 returning richieste into n;
 return n is not null;
end $$;
revoke all on function public.consume_quadro_foto_quota() from public;
grant execute on function public.consume_quadro_foto_quota() to authenticated;
