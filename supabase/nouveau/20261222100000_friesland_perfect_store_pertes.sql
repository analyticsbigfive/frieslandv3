-- ============================================================================
-- STATUTS PERFECT STORE PERDUS OU EN BAISSE, ET ACTIONS CORRECTIVES (22/12/2026)
--
-- Demande de la réunion du 22/12 : un PDV Perfect Store qui perd son statut
-- doit déclencher une action corrective, avec une trace.
--
-- Règle :
--   - niveau actuel  = dernière visite évaluée de la période ;
--   - référence      = dernière visite évaluée, avant elle, d'un niveau PLUS HAUT ;
--   - date de perte  = première visite évaluée après la référence ;
--   - le PDV est listé si la date de perte est dans la période. Une perte qui
--     dure reste donc listée ; un PDV revenu à son niveau ne l'est plus.
--   « perdu » = devenu non conforme ; « baisse » = un niveau plus bas.
-- Une visite sans relevé n'a pas de résultat : elle est ignorée.
--
-- Visibilité et promotion avant / après sont recalculées SUR LE NIVEAU DE
-- RÉFÉRENCE : les taux de resultat_perfect_store portent sur le niveau atteint
-- à chaque visite, ils ne se comparent pas entre eux.
--
-- Après un changement des standards, relancer le recalcul complet : tant que
-- des visites sont notées avec des critères différents, de fausses pertes
-- apparaissent.
--
-- Idempotent. À appliquer AVANT de déployer le front qui l'utilise.
-- ============================================================================
begin;

-- ---------------------------------------------------------------------------
-- 1) Action corrective : type, trace et photo obligatoire
-- ---------------------------------------------------------------------------
insert into public.type_action_commerciale (code, libelle, ordre) values
  ('correction_perfect_store', 'Correction Perfect Store', 5)
on conflict (code) do nothing;

alter table public.action_commerciale
  add column if not exists corrections  text[] not null default '{}',
  add column if not exists niveau_avant text,
  add column if not exists niveau_apres text,
  add column if not exists photos       text[] not null default '{}',
  add column if not exists faite_le     timestamptz,
  add column if not exists faite_par    uuid references public.profiles(id) on delete set null;

comment on column public.action_commerciale.corrections is
  'Corrections à faire, figées à la création : un recalcul des scores ne les change pas.';
comment on column public.action_commerciale.photos is
  'Photos de preuve. Au moins une pour clôturer une action correction_perfect_store.';

-- Une seule correction ouverte par PDV.
create unique index if not exists uq_action_correction_ouverte
  on public.action_commerciale (pdv_id)
  where type_code = 'correction_perfect_store' and statut in ('a_faire', 'en_cours');

create or replace function public.action_commerciale_cloture()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.type_code = 'correction_perfect_store'
     and new.type_code is distinct from old.type_code then
    raise exception 'Le type d''une correction Perfect Store ne peut pas être changé.';
  end if;

  if new.statut = 'faite' then
    if new.type_code = 'correction_perfect_store'
       and not exists (select 1 from unnest(new.photos) p where btrim(coalesce(p, '')) <> '') then
      raise exception 'Une photo est obligatoire pour marquer cette correction comme faite. Mettez l''application à jour si elle ne la demande pas.';
    end if;
    if tg_op = 'INSERT' or old.statut is distinct from 'faite' then
      new.faite_le := now();
      new.faite_par := auth.uid();
    else
      new.faite_le := old.faite_le;
      new.faite_par := old.faite_par;
    end if;
  else
    new.faite_le := null;
    new.faite_par := null;
  end if;
  return new;
end $$;

drop trigger if exists trg_action_commerciale_cloture on public.action_commerciale;
create trigger trg_action_commerciale_cloture
  before insert or update on public.action_commerciale
  for each row execute function public.action_commerciale_cloture();

-- ---------------------------------------------------------------------------
-- 2) Comparaison de deux visites sur les critères d'un niveau
-- ---------------------------------------------------------------------------
create or replace function public.perfect_store_comparaison(
  p_visite_avant uuid,
  p_visite_apres uuid,
  p_niveau text
) returns jsonb
language sql
stable
set search_path = public
as $$
  with niv as (
    select n.dispo_rayon_min,
           case
             when n.code ilike 'FLAGSHIP%' then 'flagship'
             when n.code ilike 'VIP%' then 'vip'
             when n.code ilike 'CORE%' then 'core'
             else 'basic'
           end as cle
    from niveau_perfect_store n where n.code = p_niveau
  ),
  ctx as (
    select av.data as d_av, ap.data as d_ap,
           coalesce((av.data->'visibilite'->>'promotion_applicable')::boolean, false) as promo_av,
           coalesce((ap.data->'visibilite'->>'promotion_applicable')::boolean, false) as promo_ap,
           coalesce(cp.canal, 'GT') as canal, sg.segment, sg.grade, sv.segment as vis_segment,
           niv.cle, niv.dispo_rayon_min
    from visites ap
    join visites av on av.id = p_visite_avant
    join pdv p on p.pdv_id = ap.pdv_id
    cross join niv
    -- Même rattachement que calculer_perfect_store.
    left join lateral (
      select c.* from type_pdv c
      where regexp_replace(trim(c.nom), '\s+', ' ', 'g')
          = regexp_replace(trim(p.sous_categorie_pdv), '\s+', ' ', 'g')
      order by (c.nom = p.sous_categorie_pdv) desc
      limit 1
    ) tp on true
    left join categorie_pdv cp on cp.id = tp.categorie_pdv_id
    left join segment_grade_type_pdv sg on sg.type_pdv_id = tp.id
    left join segment_visibilite_type_pdv sv on sv.type_pdv_id = tp.id
    where ap.id = p_visite_apres
  ),
  elements as (
    select e.nom, e.pilier,
           element_visibilite_observe(c.d_av, e.code) as vu_av,
           element_visibilite_observe(c.d_ap, e.code) as vu_ap
    from ctx c
    join standard_visibilite s on s.segment = c.vis_segment and s.niveau_perfect_store = c.cle and s.requis
    join element_visibilite e on e.id = s.element_visibilite_id and not e.optionnel
    -- La promotion ne compte que si elle s'applique à la visite.
    where e.pilier = 'visibilite' or (e.pilier = 'promotion' and c.promo_ap)
  ),
  produits as (
    select rp.nom,
           bool_or(releve_sku_disponible(c.d_av->'produits'->cr.categorie_jsonb, cr.sku_key,
                   coalesce(mt.quantite_min, sd.quantite_min), mt.facings)) as dispo_av,
           bool_or(releve_sku_disponible(c.d_ap->'produits'->cr.categorie_jsonb, cr.sku_key,
                   coalesce(mt.quantite_min, sd.quantite_min), mt.facings)) as dispo_ap
    from ctx c
    join seuil_disponibilite sd on sd.segment = c.segment and sd.grade = c.grade
    join reference_produit rp on rp.id = sd.reference_produit_id
    join correspondance_reference cr on cr.reference_produit_id = rp.id
      and cr.categorie_jsonb in ('evap', 'imp', 'scm')
    -- Même assiette que calculer_dispo_categorie : une référence pondérée du canal.
    join poids_reference pr on pr.reference_produit_id = rp.id
      and pr.canal = c.canal and pr.base_calcul = 'taux_vente'
    left join seuil_disponibilite_mt mt on c.canal = 'MT'
      and mt.reference_produit_id = rp.id
      and mt.segment_mt = case c.grade when 'A' then 'Hypermarche' when 'B' then 'MoyenSuper' when 'C' then 'PetitSuper' end
    group by rp.nom
  ),
  phares as (
    select rp.nom
    from ctx c
    join standard_assortiment sa on sa.segment = c.segment and sa.grade = c.grade and sa.heros_obligatoires
    join reference_produit rp on rp.role = 'phare'
    join correspondance_reference cr on cr.reference_produit_id = rp.id
    where not releve_sku_present(c.d_ap->'produits'->cr.categorie_jsonb, cr.sku_key)
  )
  select jsonb_build_object(
    'dispo_min', c.dispo_rayon_min,
    'dispo_avant', ra.dispo_rayon, 'dispo_apres', rp.dispo_rayon,
    'assortiment_avant', ra.assortiment, 'assortiment_apres', rp.assortiment,
    'sku_presents', rp.sku_presents,
    'sku_min', (select sa.min_sku_presents from standard_assortiment sa where sa.segment = c.segment and sa.grade = c.grade),
    'visibilite_avant', calculer_taux_standard(c.d_av, c.vis_segment, c.cle, 'visibilite'),
    'visibilite_apres', calculer_taux_standard(c.d_ap, c.vis_segment, c.cle, 'visibilite'),
    'promotion_avant', case when c.promo_av then calculer_taux_standard(c.d_av, c.vis_segment, c.cle, 'promotion') end,
    'promotion_apres', case when c.promo_ap then calculer_taux_standard(c.d_ap, c.vis_segment, c.cle, 'promotion') end,
    'elements_perdus', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.vu_av and not e.vu_ap),
    'produits_perdus', (select coalesce(jsonb_agg(x.nom order by x.nom), '[]') from produits x where x.dispo_av and not x.dispo_ap),
    'visibilite_manques', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.pilier = 'visibilite' and not e.vu_ap),
    'promotion_manques', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.pilier = 'promotion' and not e.vu_ap),
    'produits_manques', (select coalesce(jsonb_agg(x.nom order by x.nom), '[]') from produits x where not x.dispo_ap),
    'phares_manques', (select coalesce(jsonb_agg(distinct h.nom), '[]') from phares h)
  )
  from ctx c
  left join resultat_perfect_store ra on ra.visite_id = p_visite_avant
  left join resultat_perfect_store rp on rp.visite_id = p_visite_apres;
$$;

-- ---------------------------------------------------------------------------
-- 3) Calcul commun. SECURITY INVOKER : les droits de l'appelant s'appliquent.
--    p_pdv_ids null = tous les PDV lisibles.
-- ---------------------------------------------------------------------------
create or replace function public.perfect_store_pertes_calcul(
  p_pdv_ids text[],
  p_date_debut date,
  p_date_fin date,
  p_type text,
  p_limit integer,
  p_offset integer
) returns jsonb
language sql
stable
set search_path = public
set work_mem = '16MB'
as $$
  with ev as materialized (
    select v.id, v.pdv_id, v.date_visite, r.niveau, coalesce(n.rang, 0) as rang,
           row_number() over (partition by v.pdv_id order by v.date_visite, v.id) as num
    from resultat_perfect_store r
    join visites v on v.id = r.visite_id
    left join niveau_perfect_store n on n.code = r.niveau
    where (p_pdv_ids is null or v.pdv_id in (select unnest(p_pdv_ids)))
      and (p_date_fin is null or v.date_visite < (p_date_fin + 1)::timestamptz)
  ),
  derniere as materialized (
    select distinct on (pdv_id) * from ev
    where p_date_debut is null or date_visite >= p_date_debut::timestamptz
    order by pdv_id, num desc
  ),
  changement as (
    -- Rang de la dernière visite d'un niveau plus haut (perte) ou plus bas (progression).
    select d.pdv_id,
           max(e.num) filter (where e.rang > d.rang) as num_haut,
           max(e.num) filter (where e.rang < d.rang) as num_bas
    from derniere d
    join ev e on e.pdv_id = d.pdv_id and e.num < d.num
    group by d.pdv_id
  ),
  pertes as materialized (
    select d.pdv_id, d.id as visite_id, d.date_visite, d.niveau as niveau_apres,
           ref.id as visite_ref_id, ref.date_visite as date_ref, ref.niveau as niveau_avant,
           suiv.date_visite as date_perte,
           case when d.rang = 0 then 'perdu' else 'baisse' end as type_perte
    from changement c
    join derniere d on d.pdv_id = c.pdv_id
    join ev ref on ref.pdv_id = c.pdv_id and ref.num = c.num_haut
    join ev suiv on suiv.pdv_id = c.pdv_id and suiv.num = c.num_haut + 1
    where p_date_debut is null or suiv.date_visite >= p_date_debut::timestamptz
  ),
  progressions as (
    select count(*) as nb
    from changement c
    join ev suiv on suiv.pdv_id = c.pdv_id and suiv.num = c.num_bas + 1
    -- Remonté après une baisse, ou monté : le dernier changement est une hausse.
    where c.num_bas > coalesce(c.num_haut, 0)
      and (p_date_debut is null or suiv.date_visite >= p_date_debut::timestamptz)
  ),
  -- La page d'abord, la comparaison (lecture du JSON des visites) ensuite.
  page as materialized (
    select * from pertes
    where coalesce(p_type, '') = '' or type_perte = p_type
    order by (type_perte = 'perdu') desc, date_perte desc, pdv_id
    limit least(greatest(coalesce(p_limit, 10), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'evalues', (select count(*) from derniere),
    'perdus', (select count(*) from pertes where type_perte = 'perdu'),
    'baisses', (select count(*) from pertes where type_perte = 'baisse'),
    'progressions', (select nb from progressions),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pdv_id', g.pdv_id, 'nom_pdv', p.nom_pdv, 'type_pdv', p.sous_categorie_pdv,
        'zone', p.zone, 'quartier', p.quartier,
        'type_perte', g.type_perte,
        'niveau_avant', g.niveau_avant, 'niveau_apres', g.niveau_apres,
        'visite_id', g.visite_id, 'date_visite', g.date_visite,
        'date_reference', g.date_ref, 'date_perte', g.date_perte,
        'action_ouverte', (
          select jsonb_build_object('id', a.id, 'statut', a.statut, 'echeance', a.echeance)
          from action_commerciale a
          where a.pdv_id = g.pdv_id and a.type_code = 'correction_perfect_store'
            and a.statut in ('a_faire', 'en_cours')
          limit 1),
        'comparaison', perfect_store_comparaison(g.visite_ref_id, g.visite_id, g.niveau_avant)
      ) order by (g.type_perte = 'perdu') desc, g.date_perte desc, g.pdv_id)
      from page g join pdv p on p.pdv_id = g.pdv_id), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- 4) Admin : mêmes filtres que dashboard_perfect_store_filtre
-- ---------------------------------------------------------------------------
create or replace function public.perfect_store_pertes_filtre(
  p_division text default null,
  p_territoire text default null,
  p_area text default null,
  p_distributeur text default null,
  p_date_debut date default null,
  p_date_fin date default null,
  p_type text default null,
  p_limit integer default 10,
  p_offset integer default 0
) returns jsonb
language sql
stable
set search_path = public
as $$
  select public.perfect_store_pertes_calcul(
    case when coalesce(p_division, '') = '' and coalesce(p_territoire, '') = ''
           and coalesce(p_area, '') = '' and coalesce(p_distributeur, '') = ''
      then null
      else (
        select coalesce(array_agg(p.pdv_id), '{}')
        from pdv p
        where (coalesce(p_territoire, '') = '' or p.zone = p_territoire)
          and (coalesce(p_area, '') = '' or p.area_code = p_area or p.quartier = p_area)
          and (coalesce(p_distributeur, '') = '' or p.distributor_name = p_distributeur)
          and (coalesce(p_division, '') = '' or exists (
                select 1 from territoire t
                join sous_region sr on sr.code = t.sous_region_code
                join region rg on rg.code = sr.region_code
                where t.nom = p.zone and rg.nom_affichage = p_division)))
    end,
    p_date_debut, p_date_fin, p_type, p_limit, p_offset);
$$;

-- ---------------------------------------------------------------------------
-- 5) Mobile. SECURITY DEFINER : un merchandiser ne lit que SES visites, la
--    perte peut venir de la visite d'un collègue. Limité aux PDV que l'appelant
--    voit déjà ; ne rend jamais l'auteur des visites. Compte agence : rien (il
--    n'utilise pas l'app terrain, et son cloisonnement porte sur les visites).
-- ---------------------------------------------------------------------------
create or replace function public.mes_pertes_perfect_store(
  p_pdv_id text default null,
  p_jours integer default 90,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.role_actif_courant();
  v_ids text[];
  v_debut date := current_date - least(greatest(coalesce(p_jours, 90), 1), 365);
begin
  if v_role is null or v_role not in ('admin', 'superviseur', 'commercial', 'merchandiser') then
    return jsonb_build_object('evalues', 0, 'perdus', 0, 'baisses', 0, 'progressions', 0, 'items', '[]'::jsonb);
  end if;

  if p_pdv_id is not null then
    -- Fiche d'un PDV : mêmes règles que les politiques de lecture de pdv.
    if v_role in ('admin', 'superviseur')
       or p_pdv_id in (select public.pdv_ids_tournee())
       or p_pdv_id in (select public.pdv_ids_perimetre()) then
      v_ids := array[p_pdv_id];
    else
      v_ids := '{}';
    end if;
  elsif v_role in ('admin', 'superviseur') then
    v_ids := null;
  elsif v_role = 'commercial' then
    select coalesce(array_agg(x), '{}') into v_ids
    from (select public.pdv_ids_perimetre() as x union select public.pdv_ids_tournee()) s;
  else
    -- Merchandiser : les PDV de ses tournées et de ses visites récentes.
    select coalesce(array_agg(x), '{}') into v_ids from public.pdv_ids_tournee() x;
  end if;

  return public.perfect_store_pertes_calcul(v_ids, v_debut, null, null, p_limit, p_offset);
end $$;

revoke all on function public.action_commerciale_cloture() from public, anon, authenticated;
revoke all on function public.perfect_store_comparaison(uuid, uuid, text) from public, anon;
revoke all on function public.perfect_store_pertes_calcul(text[], date, date, text, integer, integer) from public, anon;
revoke all on function public.perfect_store_pertes_filtre(text, text, text, text, date, date, text, integer, integer) from public, anon;
revoke all on function public.mes_pertes_perfect_store(text, integer, integer, integer) from public, anon;
grant execute on function public.perfect_store_comparaison(uuid, uuid, text) to authenticated;
grant execute on function public.perfect_store_pertes_calcul(text[], date, date, text, integer, integer) to authenticated;
grant execute on function public.perfect_store_pertes_filtre(text, text, text, text, date, date, text, integer, integer) to authenticated;
grant execute on function public.mes_pertes_perfect_store(text, integer, integer, integer) to authenticated;

commit;
