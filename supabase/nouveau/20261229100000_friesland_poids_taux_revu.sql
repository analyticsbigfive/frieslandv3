-- ============================================================================
-- PERFECT STORE : LE CALCUL UTILISE LES POIDS « TAUX REVU » (29/12/2026)
--
-- Règle du client (fichier « BIG FIVE KPI UPDATE vf SEND », onglets
-- DISPONIBILITE, ligne « TAUX REVU ») : la note de disponibilité d'une
-- catégorie est la somme des poids « taux revu » des produits disponibles.
-- Exemple EVAP en GT : BR 150g pèse 65 %, et non 74,94 % (taux de vente).
--
-- Avant : le moteur lisait les poids « taux_vente » (valeur par défaut des
-- fonctions, déclencheur, comparaison avant / après). Les poids « taux_revu »
-- étaient en base, mais aucun calcul ne les lisait.
--
-- Après : une seule fonction, base_calcul_perfect_store(), dit quels poids
-- le moteur utilise. Elle renvoie 'taux_revu'. Les fonctions de calcul la
-- prennent comme valeur par défaut ; le déclencheur et la comparaison
-- l'appellent. Signatures et droits inchangés.
--
-- Non touché : l'ancien calcul (compute_perfect_store, déclencheur
-- trg_compute_perfect_store, table visite_perfect_store). Aucun écran ne le
-- lit.
--
-- CETTE MIGRATION NE RECALCULE RIEN. Les résultats déjà enregistrés gardent
-- leurs notes « taux_vente » jusqu'au recalcul complet
-- (recalculer_perfect_store_lot), à lancer avec l'accord de Jean-Luc, une
-- seule fois, après la migration des seuils par catégorie. Un recalcul
-- partiel créerait de fausses pertes de statut.
--
-- Idempotent.
-- ============================================================================
begin;

-- Poids utilisés par le moteur Perfect Store. Le seul endroit à changer.
create or replace function public.base_calcul_perfect_store()
 returns text
 language sql
 stable
 set search_path to 'public'
as $function$
  select 'taux_revu'::text;
$function$;

comment on function public.base_calcul_perfect_store() is
  'Poids lus par le calcul Perfect Store (poids_reference.base_calcul). Fichier client du 27/12/2026 : taux_revu.';

revoke all on function public.base_calcul_perfect_store() from public;
grant execute on function public.base_calcul_perfect_store() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Notes de disponibilité et de présence par catégorie : nouveau défaut
-- ---------------------------------------------------------------------------
create or replace function public.calculer_dispo_categorie(p_data jsonb, p_cat text, p_canal text, p_segment text, p_grade text, p_base_calcul text default public.base_calcul_perfect_store())
 returns numeric
 language sql
 stable
 set search_path to 'public'
as $function$
  select case
    when sum(pr.poids) > 0 then
      round(
        sum(pr.poids * (case
          -- Seuil quantité : en MT, priorité au standard MT vivant (seuil_disponibilite_mt),
          -- sinon seuil_disponibilite (GT ou repli). Sans quantité saisie : statut
          -- « Disponible » sans « En rupture » (20261010160000).
          when public.releve_sku_disponible(p_data->'produits'->cr.categorie_jsonb, cr.sku_key,
                 coalesce(mt.quantite_min, sd.quantite_min), mt.facings)
          then 1 else 0 end))
        / sum(pr.poids) * 100
      )
    else null
  end
  from correspondance_reference cr
  join reference_produit rp on rp.id = cr.reference_produit_id
  join poids_reference pr on pr.reference_produit_id = rp.id
    and pr.canal = p_canal
    and pr.base_calcul = p_base_calcul
  join seuil_disponibilite sd on sd.reference_produit_id = rp.id
    and sd.segment = p_segment
    and sd.grade = p_grade
  left join seuil_disponibilite_mt mt on p_canal = 'MT'
    and mt.reference_produit_id = rp.id
    and mt.segment_mt = case p_grade
      when 'A' then 'Hypermarche'
      when 'B' then 'MoyenSuper'
      when 'C' then 'PetitSuper'
    end
  where cr.categorie_jsonb = p_cat;
$function$;

create or replace function public.calculer_presence_categorie(p_data jsonb, p_cat text, p_canal text, p_segment text, p_grade text, p_base_calcul text default public.base_calcul_perfect_store())
 returns numeric
 language sql
 stable
 set search_path to 'public'
as $function$
  select case
    when sum(pr.poids) > 0 then
      round(
        sum(pr.poids * (case
          when public.releve_sku_present(p_data->'produits'->cr.categorie_jsonb, cr.sku_key)
          then 1 else 0 end))
        / sum(pr.poids) * 100
      )
    else null
  end
  from correspondance_reference cr
  join reference_produit rp on rp.id = cr.reference_produit_id
  join poids_reference pr on pr.reference_produit_id = rp.id
    and pr.canal = p_canal
    and pr.base_calcul = p_base_calcul
  join seuil_disponibilite sd on sd.reference_produit_id = rp.id
    and sd.segment = p_segment
    and sd.grade = p_grade
  where cr.categorie_jsonb = p_cat;
$function$;

-- ---------------------------------------------------------------------------
-- Calcul d'une visite : nouveau défaut (corps inchangé)
-- ---------------------------------------------------------------------------
create or replace function public.calculer_perfect_store_complet(p_visite_id uuid, p_base_calcul text default public.base_calcul_perfect_store())
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_data jsonb;
  v_pdv text;
  v_canal text;
  v_segment text;
  v_grade text;
  v_vis_segment text;
  v_evap numeric;
  v_imp numeric;
  v_scm numeric;
  v_dispo numeric;
  -- PRÉSENCE
  v_pres_evap numeric;
  v_pres_imp numeric;
  v_pres_scm numeric;
  v_presence numeric;
  v_sku_presents integer;
  v_min_sku_presents integer;
  v_heros_obligatoires boolean;
  v_heros_total integer;
  v_heros_presents_count integer;
  v_assortiment numeric;
  v_heros_ok boolean;
  v_visi numeric;
  v_promo numeric;
  v_score numeric;
  v_niveau text;
  v_promo_applicable boolean;
  v_niveau_key text;
  n niveau_perfect_store%rowtype;
begin
  select data,pdv_id into v_data,v_pdv from visites where id=p_visite_id;
  if v_data is null then return; end if;

  select coalesce(cp.canal,'GT'),sg.segment,sg.grade,sv.segment
  into v_canal,v_segment,v_grade,v_vis_segment
  from pdv p
  left join lateral (
    select candidate.*
    from type_pdv candidate
    where regexp_replace(trim(candidate.nom),'\s+',' ','g')
      = regexp_replace(trim(p.sous_categorie_pdv),'\s+',' ','g')
    order by (candidate.nom=p.sous_categorie_pdv) desc
    limit 1
  ) tp on true
  left join categorie_pdv cp on cp.id=tp.categorie_pdv_id
  left join segment_grade_type_pdv sg on sg.type_pdv_id=tp.id
  left join segment_visibilite_type_pdv sv on sv.type_pdv_id=tp.id
  where p.pdv_id=v_pdv;

  v_canal := coalesce(v_canal,'GT');
  v_evap := calculer_dispo_categorie(v_data,'evap',v_canal,v_segment,v_grade,p_base_calcul);
  v_imp  := calculer_dispo_categorie(v_data,'imp',v_canal,v_segment,v_grade,p_base_calcul);
  v_scm  := calculer_dispo_categorie(v_data,'scm',v_canal,v_segment,v_grade,p_base_calcul);

  select round(avg(x)) into v_dispo
  from (values(v_evap),(v_imp),(v_scm)) as t(x)
  where x is not null;

  -- PRÉSENCE : même assiette de SKU, seuil ramené à 1.
  v_pres_evap := calculer_presence_categorie(v_data,'evap',v_canal,v_segment,v_grade,p_base_calcul);
  v_pres_imp  := calculer_presence_categorie(v_data,'imp',v_canal,v_segment,v_grade,p_base_calcul);
  v_pres_scm  := calculer_presence_categorie(v_data,'scm',v_canal,v_segment,v_grade,p_base_calcul);

  select round(avg(x)) into v_presence
  from (values(v_pres_evap),(v_pres_imp),(v_pres_scm)) as t(x)
  where x is not null;

  select sa.min_sku_presents, sa.heros_obligatoires
  into v_min_sku_presents, v_heros_obligatoires
  from standard_assortiment sa
  where sa.segment = v_segment
    and sa.grade = v_grade;

  if v_min_sku_presents is not null then
    -- Référence présente : quantité ≥ 1, ou statut « Présent » / « Disponible »
    -- sans « En rupture » (20261010160000).
    select
      count(*) filter (
        where public.releve_sku_present(v_data->'produits'->cr.categorie_jsonb, cr.sku_key)
      ),
      count(*) filter (where rp.role = 'phare'),
      count(*) filter (
        where rp.role = 'phare'
          and public.releve_sku_present(v_data->'produits'->cr.categorie_jsonb, cr.sku_key)
      )
    into v_sku_presents, v_heros_total, v_heros_presents_count
    from correspondance_reference cr
    join reference_produit rp on rp.id = cr.reference_produit_id;

    v_assortiment := round(
      least(v_sku_presents::numeric / v_min_sku_presents, 1) * 100,
      2
    );
    v_heros_ok := not v_heros_obligatoires
      or v_heros_total = v_heros_presents_count;
  else
    v_sku_presents := null;
    v_assortiment := null;
    v_heros_ok := null;
  end if;

  v_promo_applicable := coalesce(
    (v_data->'visibilite'->>'promotion_applicable')::boolean,
    false
  );

  for n in select * from niveau_perfect_store order by rang desc
  loop
    v_niveau_key := case
      when n.code ilike 'FLAGSHIP%' then 'flagship'
      when n.code ilike 'VIP%' then 'vip'
      when n.code ilike 'CORE%' then 'core'
      else 'basic'
    end;
    v_visi := calculer_taux_standard(v_data,v_vis_segment,v_niveau_key,'visibilite');
    v_promo := case when v_promo_applicable
      then calculer_taux_standard(v_data,v_vis_segment,v_niveau_key,'promotion')
      else null
    end;

    if v_dispo is not null
       and v_dispo >= coalesce(n.dispo_rayon_min,0)
       and (
         v_assortiment is null
         or (v_assortiment >= 100 and coalesce(v_heros_ok,false))
       )
       and v_visi is not null
       and v_visi >= coalesce(n.visibilite_min,100)
       and (
         not v_promo_applicable
         or v_promo is null
         or v_promo >= coalesce(n.promotion_min,100)
       )
    then
      v_niveau := n.code;
      exit;
    end if;
  end loop;

  -- La présence n'entre PAS dans le score : le score reste la moyenne
  -- disponibilité / visibilité / promotion définie par le fichier Big Five.
  select round(avg(x),2) into v_score
  from (values
    (v_dispo),
    (v_visi),
    (case when v_promo_applicable then v_promo else null end)
  ) as t(x)
  where x is not null;

  insert into resultat_perfect_store(
    visite_id,base_calcul,dispo_rayon_evap,dispo_rayon_imp,dispo_rayon_scm,
    dispo_rayon,presence_rayon,presence_rayon_evap,presence_rayon_imp,presence_rayon_scm,
    assortiment,sku_presents,heros_presents,
    visibilite,promotion,score_global,niveau,calcule_le
  ) values (
    p_visite_id,p_base_calcul,v_evap,v_imp,v_scm,
    v_dispo,v_presence,v_pres_evap,v_pres_imp,v_pres_scm,
    v_assortiment,v_sku_presents,v_heros_ok,
    v_visi,v_promo,v_score,v_niveau,now()
  )
  on conflict (visite_id) do update set
    base_calcul=excluded.base_calcul,
    dispo_rayon_evap=excluded.dispo_rayon_evap,
    dispo_rayon_imp=excluded.dispo_rayon_imp,
    dispo_rayon_scm=excluded.dispo_rayon_scm,
    dispo_rayon=excluded.dispo_rayon,
    presence_rayon=excluded.presence_rayon,
    presence_rayon_evap=excluded.presence_rayon_evap,
    presence_rayon_imp=excluded.presence_rayon_imp,
    presence_rayon_scm=excluded.presence_rayon_scm,
    assortiment=excluded.assortiment,
    sku_presents=excluded.sku_presents,
    heros_presents=excluded.heros_presents,
    visibilite=excluded.visibilite,
    promotion=excluded.promotion,
    score_global=excluded.score_global,
    niveau=excluded.niveau,
    calcule_le=excluded.calcule_le;
end;
$function$;

create or replace function public.calculer_perfect_store(p_visite_id uuid, p_base_calcul text default public.base_calcul_perfect_store())
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_data jsonb;
begin
  select data into v_data from visites where id = p_visite_id;
  if v_data is null then return; end if;
  if public.visite_sans_releve(v_data) then
    delete from resultat_perfect_store where visite_id = p_visite_id;
    return;
  end if;
  perform public.calculer_perfect_store_complet(p_visite_id, p_base_calcul);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Recalculs : nouveau défaut
-- ---------------------------------------------------------------------------
create or replace function public.recalculer_perfect_store_lot(
  p_limit integer default 500,
  p_offset integer default 0,
  p_base_calcul text default public.base_calcul_perfect_store()
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  if p_base_calcul not in ('taux_vente','taux_revu') then
    raise exception 'Base de calcul invalide : %', p_base_calcul;
  end if;

  if not public.est_gestionnaire_perfect_store() then
    raise exception 'Permission refusée : rôle admin ou superviseur requis'
      using errcode = '42501';
  end if;

  -- `order by id` : un ordre total et stable. Sans lui, deux appels successifs
  -- pourraient rendre les mêmes lignes et en oublier d'autres.
  with lot as (
    select v.id from public.visites v
    order by v.id
    limit greatest(coalesce(p_limit, 500), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select count(*) into v_count from lot;

  perform public.calculer_perfect_store(id, p_base_calcul)
  from (
    select v.id from public.visites v
    order by v.id
    limit greatest(coalesce(p_limit, 500), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  ) s;

  -- Nombre de visites RÉELLEMENT traitées : l'appelant s'arrête quand il
  -- reçoit moins que `p_limit`.
  return v_count;
end;
$$;

create or replace function public.recalculer_tous_perfect_store(
  p_base_calcul text default public.base_calcul_perfect_store()
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  if p_base_calcul not in ('taux_vente','taux_revu') then
    raise exception 'Base de calcul invalide : %', p_base_calcul;
  end if;

  if not public.est_gestionnaire_perfect_store() then
    raise exception 'Permission refusée : rôle admin ou superviseur requis'
      using errcode = '42501';
  end if;

  select count(*) into v_count from public.visites;
  perform public.calculer_perfect_store(id,p_base_calcul)
  from public.visites;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Déclencheur : une visite enregistrée est notée avec les poids du moteur
-- ---------------------------------------------------------------------------
create or replace function public.trg_calculer_perfect_store()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform calculer_perfect_store(new.id, public.base_calcul_perfect_store());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Comparaison avant / après (pertes de statut) : mêmes poids que le moteur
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
      and pr.canal = c.canal and pr.base_calcul = public.base_calcul_perfect_store()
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

commit;
