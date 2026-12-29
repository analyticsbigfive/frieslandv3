-- ============================================================================
-- PERFECT STORES ACQUIS, ADDITIONNELS ET À CORRIGER (29/12/2026)
--
-- Problème : le tableau de bord regarde seulement la DERNIÈRE visite de la
-- période. Un point de vente déjà Perfect Store qui a un problème sort donc
-- du total, et le client ne voit plus ce qui a été gagné.
--
-- Règle (réunion de décembre 2026) :
--   - première réussite = première visite du point de vente avec un niveau,
--     cherchée dans TOUT l'historique, pas seulement dans la période ;
--   - ACQUIS       : première réussite avant la fin de la période ;
--   - ADDITIONNELS : première réussite dans la période ;
--   - À CORRIGER   : acquis dont la dernière visite évaluée, à la fin de la
--     période, n'a plus de niveau.
-- Une visite sans relevé n'a pas de résultat : elle est ignorée.
--
-- Le nombre d'avant reste : « pdv_perfect_stores » = points de vente conformes
-- à leur dernière visite de la période. Seul son libellé change à l'écran.
--
-- Ce fichier remplace dashboard_perfect_store_filtre : même signature, mêmes
-- clés, mêmes filtres (division, territoire, secteur, distributeur, période),
-- et trois clés en plus : pdv_acquis, pdv_additionnels, pdv_a_corriger.
-- La fonction reste « security invoker » : la RLS de l'appelant s'applique.
--
-- Coût : on part des visites réussies (peu nombreuses), puis on lit la dernière
-- visite de ces points de vente par l'index (pdv_id, date_visite). Pas de
-- parcours de toutes les visites.
--
-- Après un changement des standards, relancer le recalcul complet : les dates
-- de première réussite suivent les résultats enregistrés.
--
-- Idempotent. Aucun recalcul. À appliquer AVANT de déployer le front.
-- ============================================================================
begin;

create or replace function public.dashboard_perfect_store_filtre(
  p_division text default null,
  p_territoire text default null,
  p_area text default null,
  p_distributeur text default null,
  p_date_debut date default null,
  p_date_fin date default null
)
returns jsonb
language sql
stable
set search_path to 'public'
set work_mem to '16MB'
as $$
  with pdv_scope as (
    select p.pdv_id, p.is_active
    from pdv p
    where (p_territoire is null or p_territoire = '' or p.zone = p_territoire)
      and (p_area is null or p_area = '' or p.area_code = p_area or p.quartier = p_area)
      and (p_distributeur is null or p_distributeur = '' or p.distributor_name = p_distributeur)
      and (p_division is null or p_division = '' or exists (
            select 1
            from territoire t
            join sous_region sr on sr.code = t.sous_region_code
            join region rg on rg.code = sr.region_code
            where t.nom = p.zone and rg.nom_affichage = p_division))
  ),
  actifs as (
    select count(*) filter (where coalesce(is_active, true)) as pdv_total from pdv_scope
  ),
  visites_scope as (
    select v.id, v.pdv_id, v.date_visite
    from visites v
    where v.date_visite >= coalesce(p_date_debut::timestamptz, '-infinity'::timestamptz)
      and v.date_visite < coalesce((p_date_fin + 1)::timestamptz, 'infinity'::timestamptz)
      and exists (select 1 from pdv_scope s where s.pdv_id = v.pdv_id)
  ),
  scored as (
    select r.niveau, r.score_global, r.dispo_rayon, r.visibilite, r.promotion,
           r.assortiment, r.calcule_le, v.pdv_id, v.date_visite,
           r.presence_rayon, r.presence_rayon_evap, r.presence_rayon_imp, r.presence_rayon_scm,
           r.dispo_rayon_evap, r.dispo_rayon_imp, r.dispo_rayon_scm
    from resultat_perfect_store r
    join visites_scope v on v.id = r.visite_id
  ),
  -- Une ligne par PDV : sa dernière visite scorée de la période, avec TOUS ses
  -- piliers. Les moyennes ci-dessous portent sur cette CTE et non sur `scored`,
  -- sinon un PDV revisité 3 fois pèserait 3 fois dans le taux de présence alors
  -- que le reste de la page le compte une fois.
  dernier as (
    select distinct on (s.pdv_id) s.*
    from scored s
    order by s.pdv_id, s.date_visite desc, s.calcule_le desc
  ),
  -- Tous les niveaux du référentiel, y compris ceux à 0 PDV : le client lit
  -- « 500 Flagship, 0 VIP, … » — un niveau absent se lirait comme un oubli.
  par_niveau as (
    select n.code as niveau, count(d.pdv_id) as nb_pdv, n.rang
    from niveau_perfect_store n
    left join dernier d on d.niveau = n.code
    group by n.code, n.rang
  ),
  -- Première réussite de chaque PDV du périmètre, dans TOUT l'historique
  -- jusqu'à la fin de la période (pas de borne de début).
  reussites as (
    select v.pdv_id, min(v.date_visite) as premiere_reussite
    from resultat_perfect_store r
    join visites v on v.id = r.visite_id
    where r.niveau is not null
      and v.date_visite < coalesce((p_date_fin + 1)::timestamptz, 'infinity'::timestamptz)
      and exists (select 1 from pdv_scope s where s.pdv_id = v.pdv_id)
    group by v.pdv_id
  ),
  -- Pour chaque PDV acquis : le niveau de sa dernière visite évaluée à la fin
  -- de la période. Une visite sans relevé n'a pas de résultat : la jointure
  -- l'écarte.
  acquis as (
    select a.pdv_id, a.premiere_reussite,
           (select r.niveau
              from visites v
              join resultat_perfect_store r on r.visite_id = v.id
             where v.pdv_id = a.pdv_id
               and v.date_visite < coalesce((p_date_fin + 1)::timestamptz, 'infinity'::timestamptz)
             order by v.date_visite desc, r.calcule_le desc
             limit 1) as dernier_niveau
    from reussites a
  )
  select jsonb_build_object(
    'pdv_scores', (select count(*) from dernier),
    'pdv_perfect_stores', (select count(*) filter (where niveau is not null) from dernier),
    'pdv_perfect_store_pct', (select round(100.0 * count(*) filter (where niveau is not null) / nullif(count(*), 0), 1) from dernier),
    'pdv_non_conformes', (select count(*) filter (where niveau is null) from dernier),
    -- Suivi du statut (réunion de décembre 2026).
    'pdv_acquis', (select count(*) from acquis),
    'pdv_additionnels', (
      select count(*) from acquis
      where premiere_reussite >= coalesce(p_date_debut::timestamptz, '-infinity'::timestamptz)
    ),
    'pdv_a_corriger', (select count(*) from acquis where dernier_niveau is null),
    'par_niveau', coalesce((
      select jsonb_agg(jsonb_build_object('niveau', niveau, 'nb_pdv', nb_pdv) order by rang desc nulls last, niveau)
      from par_niveau
    ), '[]'::jsonb),
    -- Compteurs d'activité : ceux-là comptent bien des passages.
    'visites_scorees', (select count(*) from scored),
    'perfect_stores', (select count(*) filter (where niveau is not null) from scored),
    'perfect_store_pct', (select round(100.0 * count(*) filter (where niveau is not null) / nullif(count(*), 0), 1) from scored),
    -- Moyennes des piliers : base PDV distincts, comme le KPI principal.
    'score_global_moyen_pct', (select round(avg(score_global), 1) from dernier),
    'osa_moyen_pct', (select round(avg(dispo_rayon), 1) from dernier),
    'visibilite_moyenne_pct', (select round(avg(visibilite), 1) from dernier),
    'promotion_moyenne_pct', (select round(avg(promotion), 1) from dernier),
    'assortiment_moyen_pct', (select round(avg(assortiment), 1) from dernier),
    -- Taux de présence : distribution numérique (quantité >= 1).
    'presence_moyenne_pct', (select round(avg(presence_rayon), 1) from dernier),
    'par_categorie', coalesce((
      select jsonb_agg(x order by x->>'categorie')
      from (
        select jsonb_build_object(
          'categorie', c.cat,
          'presence_pct', round(avg(case c.cat when 'evap' then s.presence_rayon_evap when 'imp' then s.presence_rayon_imp else s.presence_rayon_scm end), 1),
          'disponibilite_pct', round(avg(case c.cat when 'evap' then s.dispo_rayon_evap when 'imp' then s.dispo_rayon_imp else s.dispo_rayon_scm end), 1)
        ) as x
        from dernier s cross join (values ('evap'),('imp'),('scm')) as c(cat)
        group by c.cat
      ) t
    ), '[]'::jsonb),
    'pdv_vus', (select count(distinct pdv_id) from visites_scope),
    'pdv_total', (select pdv_total from actifs),
    'couverture_pct', (
      select round(100.0 * (select count(distinct pdv_id) from visites_scope)
        / nullif((select pdv_total from actifs), 0), 1)
    ),
    'visites_total', (select count(*) from visites_scope)
  );
$$;

comment on function public.dashboard_perfect_store_filtre(text, text, text, text, date, date) is
  'KPI Perfect Store du tableau de bord. pdv_perfect_stores = conformes à la dernière visite de la période. '
  'pdv_acquis = déjà réussis au moins une fois à la fin de la période (tout l''historique) ; '
  'pdv_additionnels = première réussite dans la période ; '
  'pdv_a_corriger = acquis dont la dernière visite évaluée n''a plus de niveau.';

commit;
