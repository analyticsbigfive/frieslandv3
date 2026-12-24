-- 20261224100000_friesland_espace_assis_recap.sql
-- Demande du 24/12/2026 sur les critères Perfect Store.
--
-- 1. Superette : « Panneau privilège lumineux » et « Sign board lumineux »
--    acceptent aussi la version standard ; seul le nom change. Le code reste le
--    même : les visites passées gardent leur relevé.
--    Kiosque et aboki : « Maison BR » devient « Maison FC » (même code).
-- 2. Porridge : nouvel élément de visibilité extérieure « Espace assis »,
--    exigé pour Flagship seulement ; le Tablier, exigé en Core et en Flagship,
--    l'est aussi en VIP.
-- 3. perfect_store_niveaux_par_segment() : points de vente par type et par
--    niveau, pour le récapitulatif des pages Critères et Standards.
-- 4. Recalcul des visites Porridge seulement : sans lui, une visite d'avant
--    (Flagship) et une d'après (VIP) feraient une fausse baisse.
--
-- Rejouable.

begin;

-- 1. Noms
update public.element_visibilite set nom = 'Panneau privilège (standard & lumineux)'
  where segment = 'superette' and code = 'panneau_privilege';
update public.element_visibilite set nom = 'Sign board (standard & lumineux)'
  where segment = 'superette' and code = 'sign_board';
update public.element_visibilite set nom = 'Maison FC'
  where segment = 'kiosque_aboki' and code = 'maison_br';

-- 2. Porridge
insert into public.element_visibilite (segment, code, nom, pilier, emplacement, optionnel)
values ('porridge', 'espace_assis', 'Espace assis', 'visibilite', 'exterieure', false)
on conflict (segment, code) do nothing;

insert into public.standard_visibilite (segment, niveau_perfect_store, element_visibilite_id, requis)
select e.segment, n.niveau, e.id, n.niveau = 'flagship'
from public.element_visibilite e
cross join (values ('basic'), ('core'), ('vip'), ('flagship')) as n(niveau)
where e.segment = 'porridge' and e.code = 'espace_assis'
on conflict (niveau_perfect_store, element_visibilite_id) do nothing;

insert into public.standard_visibilite (segment, niveau_perfect_store, element_visibilite_id, requis)
select e.segment, 'vip', e.id, true
from public.element_visibilite e
where e.segment = 'porridge' and e.code = 'tablier'
on conflict (niveau_perfect_store, element_visibilite_id) do update set requis = true;

-- 3. Points de vente par type et par niveau
-- Une ligne par PDV : sa dernière visite évaluée, comme les tableaux de bord.
-- niveau null = non conforme. SECURITY INVOKER : chacun compte ce qu'il peut voir.
create or replace function public.perfect_store_niveaux_par_segment()
returns table (segment text, niveau text, nb_pdv bigint)
language sql
stable
set search_path to 'public'
as $$
  with types as (
    -- Même rapprochement des noms que calculer_perfect_store_complet, fait une
    -- fois par libellé et non pour chacun des 50 000 points de vente.
    select l.libelle, min(s.segment) as segment
    from (select distinct sous_categorie_pdv as libelle from pdv) l
    join type_pdv t
      on regexp_replace(trim(t.nom), '\s+', ' ', 'g') = regexp_replace(trim(l.libelle), '\s+', ' ', 'g')
    join segment_visibilite_type_pdv s on s.type_pdv_id = t.id
    group by 1
  ),
  dernier as (
    select distinct on (v.pdv_id) v.pdv_id, r.niveau
    from resultat_perfect_store r
    join visites v on v.id = r.visite_id
    order by v.pdv_id, v.date_visite desc, r.calcule_le desc
  )
  select t.segment, d.niveau, count(*)
  from dernier d
  join pdv p on p.pdv_id = d.pdv_id
  join types t on t.libelle = p.sous_categorie_pdv
  group by 1, 2
$$;

revoke all on function public.perfect_store_niveaux_par_segment() from public, anon;
grant execute on function public.perfect_store_niveaux_par_segment() to authenticated;

-- 4. Recalcul des visites Porridge
do $$
declare
  v_id uuid;
begin
  for v_id in
    select v.id
    from public.visites v
    join public.pdv p on p.pdv_id = v.pdv_id
    join public.type_pdv t
      on regexp_replace(trim(t.nom), '\s+', ' ', 'g') = regexp_replace(trim(p.sous_categorie_pdv), '\s+', ' ', 'g')
    join public.segment_visibilite_type_pdv s on s.type_pdv_id = t.id and s.segment = 'porridge'
  loop
    perform public.calculer_perfect_store(v_id, 'taux_vente');
  end loop;
end $$;

commit;
