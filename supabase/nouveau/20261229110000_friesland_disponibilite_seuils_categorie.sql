-- ============================================================================
-- PERFECT STORE : DISPONIBILITÉ JUGÉE PAR CATÉGORIE (réunion Atom du 29/12/2026)
--
-- Règle du client :
--   1. Un produit est disponible quand sa quantité minimale est atteinte
--      (inchangé).
--   2. La note d'une catégorie est la somme des poids « taux revus » des
--      produits disponibles (migration 20261229100000).
--   3. Un magasin est bon en disponibilité quand la note EVAP atteint 60 %
--      ET la note IMP atteint 70 %.
--   4. Perfect Store = disponibilité + visibilité à 100 % + promotion si une
--      promotion est en cours. La visibilité donne le niveau (Basic, Core,
--      VIP, Flagship).
--   5. La SCM ne bloque pas (« il n'y a plus de SCM ; il est seulement
--      maintenu dans le système »). Le minimum de produits par boutique ne
--      bloque pas non plus (« ne doit pas encore intervenir dans les
--      paramétrages »).
--
-- Avant : un seul chiffre, la moyenne EVAP / IMP / SCM, comparé au seuil de
-- chaque niveau (95 / 85 / 75 / 60), plus un minimum de produits présents et
-- les produits phares en boutique et en mini market.
--
-- Ce que fait cette migration :
--   a. Table seuil_disponibilite_categorie : EVAP 60, IMP 70, SCM sans seuil.
--      Modifiable par un gestionnaire, aucun chiffre en dur dans le calcul.
--   b. disponibilite_atteinte() : la règle 3, à un seul endroit.
--   c. calculer_perfect_store_complet : la règle 3 remplace le seuil par
--      niveau et l'assortiment. L'assortiment reste calculé, pour information.
--   d. Retrait de 17 quantités minimales en GT (fichier « DISPONIBILITE MAJ »
--      du 29/12) : BRB 380g (délisté), BR 1kg et Pearl 1kg.
--   e. perfect_store_comparaison, v_perfect_store_manques et
--      perfect_store_manques_filtre : même règle, détail par catégorie.
--
-- Hypothèses signalées à Jean-Luc (aucune n'est écrite par le client) :
--   - Une catégorie sans note ne bloque pas : un pushcart n'a que l'IMP, un
--     kiosque n'a que l'EVAP. Il faut au moins une catégorie notée avec seuil.
--   - Mêmes seuils en GT et en MT.
--   - BRB 380g retiré : la note EVAP se calcule sur les poids restants (97 %).
--   - Les quantités SCM du MT (seuil_disponibilite_mt) ne sont pas touchées.
--
-- Non touché : niveau_perfect_store.dispo_rayon_min et standard_assortiment
-- gardent leurs valeurs. Le calcul ne les lit plus.
--
-- CETTE MIGRATION NE RECALCULE RIEN. Recalcul complet à lancer une seule
-- fois, avec l'accord de Jean-Luc (recalculer_perfect_store_lot).
--
-- Idempotent.
-- ============================================================================
begin;

-- ---------------------------------------------------------------------------
-- a. Seuils de disponibilité par catégorie
-- ---------------------------------------------------------------------------
create table if not exists public.seuil_disponibilite_categorie (
  categorie_produit_id bigint primary key references public.categorie_produit(id) on delete cascade,
  -- Note minimale de la catégorie, en %. Vide = la catégorie ne bloque pas.
  seuil_min numeric check (seuil_min is null or (seuil_min >= 0 and seuil_min <= 100)),
  modifie_le timestamptz not null default now()
);

comment on table public.seuil_disponibilite_categorie is
  'Note minimale de disponibilité par catégorie pour être Perfect Store (réunion du 29/12/2026 : EVAP 60 %, IMP 70 %). Seuil vide = la catégorie ne bloque pas.';

-- Valeurs de la réunion. « do nothing » : un réglage fait ensuite par un
-- gestionnaire n'est pas écrasé si la migration est rejouée.
insert into public.seuil_disponibilite_categorie (categorie_produit_id, seuil_min)
select cp.id, v.seuil
from (values ('EVAP', 60::numeric), ('IMP', 70::numeric), ('SCM', null::numeric)) as v(code, seuil)
join public.categorie_produit cp on cp.code = v.code
on conflict (categorie_produit_id) do nothing;

alter table public.seuil_disponibilite_categorie enable row level security;

-- Mêmes droits que niveau_perfect_store : lecture pour tout compte connecté,
-- écriture pour les gestionnaires.
drop policy if exists seuil_disponibilite_categorie_authenticated_read on public.seuil_disponibilite_categorie;
create policy seuil_disponibilite_categorie_authenticated_read on public.seuil_disponibilite_categorie
  for select to authenticated using (true);
drop policy if exists seuil_disponibilite_categorie_manager_write on public.seuil_disponibilite_categorie;
create policy seuil_disponibilite_categorie_manager_write on public.seuil_disponibilite_categorie
  for all to authenticated
  using (public.est_gestionnaire_perfect_store())
  with check (public.est_gestionnaire_perfect_store());

revoke all on table public.seuil_disponibilite_categorie from public, anon;
grant select, insert, update, delete on table public.seuil_disponibilite_categorie to authenticated;
grant all on table public.seuil_disponibilite_categorie to service_role;

comment on column public.niveau_perfect_store.dispo_rayon_min is
  'Ancien seuil de disponibilité par niveau. Le calcul ne le lit plus depuis le 29/12/2026 : voir seuil_disponibilite_categorie.';

-- ---------------------------------------------------------------------------
-- b. La règle de disponibilité d'un magasin
-- ---------------------------------------------------------------------------
-- Version pure (notes et seuils en paramètres) : utilisable dans une requête
-- sur beaucoup de lignes sans relire la table à chaque ligne.
--   - une catégorie avec seuil et avec note doit atteindre son seuil ;
--   - une catégorie sans seuil, ou sans note, ne bloque pas ;
--   - il faut au moins une catégorie avec seuil et avec note.
create or replace function public.disponibilite_atteinte(
  p_evap numeric, p_imp numeric, p_scm numeric,
  p_seuil_evap numeric, p_seuil_imp numeric, p_seuil_scm numeric
) returns boolean
language sql
immutable
as $function$
  select (p_seuil_evap is null or p_evap is null or p_evap >= p_seuil_evap)
     and (p_seuil_imp  is null or p_imp  is null or p_imp  >= p_seuil_imp)
     and (p_seuil_scm  is null or p_scm  is null or p_scm  >= p_seuil_scm)
     and (   (p_seuil_evap is not null and p_evap is not null)
          or (p_seuil_imp  is not null and p_imp  is not null)
          or (p_seuil_scm  is not null and p_scm  is not null));
$function$;

-- Les trois seuils sur une ligne (toujours une ligne, même si la table est vide).
create or replace function public.seuils_disponibilite_categorie()
returns table (seuil_evap numeric, seuil_imp numeric, seuil_scm numeric)
language sql
stable
set search_path to 'public'
as $function$
  select max(s.seuil_min) filter (where cp.code = 'EVAP'),
         max(s.seuil_min) filter (where cp.code = 'IMP'),
         max(s.seuil_min) filter (where cp.code = 'SCM')
  from seuil_disponibilite_categorie s
  join categorie_produit cp on cp.id = s.categorie_produit_id;
$function$;

-- Version qui lit les seuils en base : celle du moteur.
create or replace function public.disponibilite_atteinte(p_evap numeric, p_imp numeric, p_scm numeric)
returns boolean
language sql
stable
set search_path to 'public'
as $function$
  select public.disponibilite_atteinte(p_evap, p_imp, p_scm, s.seuil_evap, s.seuil_imp, s.seuil_scm)
  from public.seuils_disponibilite_categorie() s;
$function$;

comment on function public.disponibilite_atteinte(numeric, numeric, numeric) is
  'Vrai si le magasin est bon en disponibilité : chaque catégorie qui a un seuil (seuil_disponibilite_categorie) et une note l''atteint, et au moins une catégorie est jugée.';

revoke all on function public.disponibilite_atteinte(numeric, numeric, numeric, numeric, numeric, numeric) from public;
revoke all on function public.disponibilite_atteinte(numeric, numeric, numeric) from public;
revoke all on function public.seuils_disponibilite_categorie() from public;
grant execute on function public.disponibilite_atteinte(numeric, numeric, numeric, numeric, numeric, numeric) to authenticated, service_role;
grant execute on function public.disponibilite_atteinte(numeric, numeric, numeric) to authenticated, service_role;
grant execute on function public.seuils_disponibilite_categorie() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- c. Le moteur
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
  -- Verdict de disponibilité : chaque catégorie qui a un seuil l'atteint.
  v_dispo_ok boolean;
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

  -- Moyenne des catégories notées : affichée et gardée dans le score global.
  -- Elle ne décide plus du Perfect Store.
  select round(avg(x)) into v_dispo
  from (values(v_evap),(v_imp),(v_scm)) as t(x)
  where x is not null;

  -- Disponibilité du magasin (réunion du 29/12/2026) : EVAP >= 60 et IMP >= 70,
  -- seuils lus dans seuil_disponibilite_categorie.
  v_dispo_ok := public.disponibilite_atteinte(v_evap, v_imp, v_scm);

  -- PRÉSENCE : même assiette de SKU, seuil ramené à 1.
  v_pres_evap := calculer_presence_categorie(v_data,'evap',v_canal,v_segment,v_grade,p_base_calcul);
  v_pres_imp  := calculer_presence_categorie(v_data,'imp',v_canal,v_segment,v_grade,p_base_calcul);
  v_pres_scm  := calculer_presence_categorie(v_data,'scm',v_canal,v_segment,v_grade,p_base_calcul);

  select round(avg(x)) into v_presence
  from (values(v_pres_evap),(v_pres_imp),(v_pres_scm)) as t(x)
  where x is not null;

  -- ASSORTIMENT : calculé et enregistré pour information. Il ne bloque plus
  -- un Perfect Store (« ne doit pas encore intervenir dans les paramétrages »).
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

    -- Le niveau vient de la visibilité : la disponibilité est la même condition
    -- à tous les niveaux. niveau_perfect_store.dispo_rayon_min n'est plus lu.
    if v_dispo_ok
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

-- ---------------------------------------------------------------------------
-- d. Quantités minimales retirées en GT (fichier « DISPONIBILITE MAJ », 29/12)
-- ---------------------------------------------------------------------------
-- BRB 380g est délisté ; BR 1kg et Pearl 1kg n'ont plus de quantité en GT.
-- Un produit sans quantité minimale sort de la note de son type de magasin.
-- Les lignes du MT (segment SupermarcheMT, table seuil_disponibilite_mt) restent.
delete from public.seuil_disponibilite sd
using public.reference_produit rp
where rp.id = sd.reference_produit_id
  and (
       (rp.nom = 'BRB 380g'  and ((sd.segment = 'Boutique' and sd.grade in ('A','B','C')) or (sd.segment = 'Minimarket' and sd.grade in ('A','B'))))
    or (rp.nom = 'BR 1kg'    and ((sd.segment = 'Boutique' and sd.grade = 'A')            or (sd.segment = 'Minimarket' and sd.grade in ('A','B'))))
    or (rp.nom = 'Pearl 1kg' and ((sd.segment = 'Boutique' and sd.grade in ('A','B','C')) or (sd.segment = 'Minimarket' and sd.grade in ('A','B'))
                               or (sd.segment in ('Kiosque','Aboki') and sd.grade in ('A','B'))))
  );

-- ---------------------------------------------------------------------------
-- e. Comparaison avant / après, et manques pour le niveau suivant
-- ---------------------------------------------------------------------------
-- Changements dans le résultat :
--   + « categories » : pour EVAP, IMP et SCM, le seuil, la note avant, la note
--     après et les produits sous leur quantité minimale ;
--   + « dispo_ok_avant », « dispo_ok_apres » : le verdict de disponibilité ;
--   - « dispo_min » n'existe plus (plus de seuil par niveau) ;
--   - « sku_min » est vide et « phares_manques » est une liste vide :
--     l'assortiment ne bloque plus, et une application mobile pas encore mise à
--     jour ne doit pas le demander au commercial.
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
    select case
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
           niv.cle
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
    select rp.nom, upper(cr.categorie_jsonb) as categorie,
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
    group by rp.nom, cr.categorie_jsonb
  )
  select jsonb_build_object(
    'dispo_avant', ra.dispo_rayon, 'dispo_apres', rp.dispo_rayon,
    'dispo_ok_avant', public.disponibilite_atteinte(ra.dispo_rayon_evap, ra.dispo_rayon_imp, ra.dispo_rayon_scm),
    'dispo_ok_apres', public.disponibilite_atteinte(rp.dispo_rayon_evap, rp.dispo_rayon_imp, rp.dispo_rayon_scm),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'code', cat.code,
               'seuil', s.seuil_min,
               'avant', case cat.code when 'EVAP' then ra.dispo_rayon_evap when 'IMP' then ra.dispo_rayon_imp else ra.dispo_rayon_scm end,
               'apres', case cat.code when 'EVAP' then rp.dispo_rayon_evap when 'IMP' then rp.dispo_rayon_imp else rp.dispo_rayon_scm end,
               'produits_manques', (select coalesce(jsonb_agg(x.nom order by x.nom), '[]') from produits x where x.categorie = cat.code and not x.dispo_ap)
             ) order by cat.code), '[]')
      from categorie_produit cat
      left join seuil_disponibilite_categorie s on s.categorie_produit_id = cat.id
      where cat.code in ('EVAP', 'IMP', 'SCM')
    ),
    'assortiment_avant', ra.assortiment, 'assortiment_apres', rp.assortiment,
    'sku_presents', rp.sku_presents,
    'sku_min', null,
    'visibilite_avant', calculer_taux_standard(c.d_av, c.vis_segment, c.cle, 'visibilite'),
    'visibilite_apres', calculer_taux_standard(c.d_ap, c.vis_segment, c.cle, 'visibilite'),
    'promotion_avant', case when c.promo_av then calculer_taux_standard(c.d_av, c.vis_segment, c.cle, 'promotion') end,
    'promotion_apres', case when c.promo_ap then calculer_taux_standard(c.d_ap, c.vis_segment, c.cle, 'promotion') end,
    'elements_perdus', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.vu_av and not e.vu_ap),
    'produits_perdus', (select coalesce(jsonb_agg(x.nom order by x.nom), '[]') from produits x where x.dispo_av and not x.dispo_ap),
    'visibilite_manques', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.pilier = 'visibilite' and not e.vu_ap),
    'promotion_manques', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from elements e where e.pilier = 'promotion' and not e.vu_ap),
    'produits_manques', (select coalesce(jsonb_agg(x.nom order by x.nom), '[]') from produits x where not x.dispo_ap),
    'phares_manques', '[]'::jsonb
  )
  from ctx c
  left join resultat_perfect_store ra on ra.visite_id = p_visite_avant
  left join resultat_perfect_store rp on rp.visite_id = p_visite_apres;
$$;

-- Vue des manques pour le niveau suivant. « create or replace » : les colonnes
-- existantes gardent leur place, les nouvelles sont ajoutées à la fin
-- (notes et seuils par catégorie). Droits et option security_invoker gardés.
--   - dispo_manque : la règle par catégorie n'est pas atteinte ;
--   - dispo_rayon_min : vide, il n'y a plus de seuil par niveau ;
--   - assortiment_manque : toujours faux, l'assortiment ne bloque plus.
create or replace view public.v_perfect_store_manques as
with base as (
  select r.visite_id, v.pdv_id, v.data, r.niveau as niveau_actuel,
         r.dispo_rayon, r.dispo_rayon_evap, r.dispo_rayon_imp, r.dispo_rayon_scm,
         coalesce(n.rang, 0) as rang_actuel,
         p.nom_pdv, p.sous_categorie_pdv as type_pdv, p.zone, p.quartier as secteur, p.distributor_name,
         rg.nom_affichage as division
  from resultat_perfect_store r
  join visites v on v.id = r.visite_id
  join pdv p on p.pdv_id = v.pdv_id
  left join niveau_perfect_store n on n.code = r.niveau
  left join territoire t on t.nom = p.zone
  left join sous_region sr on sr.code = t.sous_region_code
  left join region rg on rg.code = sr.region_code
),
resolu as (
  select b.*, sv.segment as vis_segment
  from base b
  left join lateral (
    select c_1.id
    from type_pdv c_1
    where regexp_replace(trim(c_1.nom), '\s+', ' ', 'g') = regexp_replace(trim(b.type_pdv), '\s+', ' ', 'g')
    order by (c_1.nom = b.type_pdv) desc
    limit 1
  ) tp on true
  left join segment_visibilite_type_pdv sv on sv.type_pdv_id = tp.id
),
cible as (
  select r.*, nt.code as niveau_cible, s.seuil_evap, s.seuil_imp, s.seuil_scm,
         case
           when nt.code ilike 'FLAGSHIP%' then 'flagship'
           when nt.code ilike 'VIP%' then 'vip'
           when nt.code ilike 'CORE%' then 'core'
           else 'basic'
         end as key_cible
  from resolu r
  join niveau_perfect_store nt on nt.rang = r.rang_actuel + 1
  cross join public.seuils_disponibilite_categorie() s
)
select c.visite_id, c.pdv_id, c.nom_pdv, c.type_pdv, c.division, c.zone, c.secteur as quartier,
       c.distributor_name, c.niveau_actuel, c.niveau_cible,
       not public.disponibilite_atteinte(c.dispo_rayon_evap, c.dispo_rayon_imp, c.dispo_rayon_scm,
                                         c.seuil_evap, c.seuil_imp, c.seuil_scm) as dispo_manque,
       c.dispo_rayon,
       null::numeric as dispo_rayon_min,
       false as assortiment_manque,
       (select coalesce(array_agg(e.nom order by e.nom), '{}'::text[])
          from standard_visibilite s
          join element_visibilite e on e.id = s.element_visibilite_id
         where s.segment = c.vis_segment and s.niveau_perfect_store = c.key_cible and s.requis
           and not e.optionnel and e.pilier = 'visibilite'
           and not element_visibilite_observe(c.data, e.code)) as visibilite_manques,
       (select coalesce(array_agg(e.nom order by e.nom), '{}'::text[])
          from standard_visibilite s
          join element_visibilite e on e.id = s.element_visibilite_id
         where s.segment = c.vis_segment and s.niveau_perfect_store = c.key_cible and s.requis
           and not e.optionnel and e.pilier = 'promotion'
           and coalesce(((c.data -> 'visibilite') ->> 'promotion_applicable')::boolean, false)
           and not element_visibilite_observe(c.data, e.code)) as promotion_manques,
       c.dispo_rayon_evap, c.dispo_rayon_imp, c.dispo_rayon_scm,
       c.seuil_evap, c.seuil_imp, c.seuil_scm
from cible c;

-- Même corps que la vue, démarré depuis les candidats (20260924120000).
create or replace function public.perfect_store_manques_filtre(
  p_division text default null,
  p_territoire text default null,
  p_area text default null,
  p_distributeur text default null,
  p_date_debut date default null,
  p_date_fin date default null,
  p_limit integer default 50
)
returns setof public.v_perfect_store_manques
language sql
stable
set search_path to 'public'
as $function$
  with seuils as (
    select * from public.seuils_disponibilite_categorie()
  ),
  derniere as (
    select distinct on (v.pdv_id) v.id as visite_id, v.pdv_id
    from visites v
    where (p_date_debut is null or v.date_visite >= p_date_debut::timestamptz)
      and (p_date_fin is null or v.date_visite < (p_date_fin + 1)::timestamptz)
    order by v.pdv_id, v.date_visite desc
  ),
  candidats as (
    select d.visite_id,
           r.niveau as niveau_actuel,
           not public.disponibilite_atteinte(r.dispo_rayon_evap, r.dispo_rayon_imp, r.dispo_rayon_scm,
                                             s.seuil_evap, s.seuil_imp, s.seuil_scm) as dispo_manque
    from derniere d
    join resultat_perfect_store r on r.visite_id = d.visite_id
    join pdv p on p.pdv_id = d.pdv_id
    cross join seuils s
    left join niveau_perfect_store n on n.code = r.niveau
    join niveau_perfect_store nt on nt.rang = coalesce(n.rang, 0) + 1
    left join territoire t on t.nom = p.zone
    left join sous_region sr on sr.code = t.sous_region_code
    left join region rg on rg.code = sr.region_code
    where (p_division is null or p_division = '' or rg.nom_affichage = p_division)
      and (p_territoire is null or p_territoire = '' or p.zone = p_territoire)
      and (p_area is null or p_area = '' or p.quartier = p_area)
      and (p_distributeur is null or p_distributeur = '' or p.distributor_name = p_distributeur)
    order by r.niveau asc nulls first, 3 desc
    limit greatest(coalesce(p_limit, 50), 1)
  ),
  base as (
    select r.visite_id, v.pdv_id, v.data, r.niveau as niveau_actuel,
           r.dispo_rayon, r.dispo_rayon_evap, r.dispo_rayon_imp, r.dispo_rayon_scm,
           coalesce(n.rang, 0) as rang_actuel, p.nom_pdv, p.sous_categorie_pdv as type_pdv, p.zone,
           p.quartier as secteur, p.distributor_name, rg.nom_affichage as division,
           c.niveau_actuel as tri_niveau, c.dispo_manque as tri_dispo
    from candidats c
    join resultat_perfect_store r on r.visite_id = c.visite_id
    join visites v on v.id = r.visite_id
    join pdv p on p.pdv_id = v.pdv_id
    left join niveau_perfect_store n on n.code = r.niveau
    left join territoire t on t.nom = p.zone
    left join sous_region sr on sr.code = t.sous_region_code
    left join region rg on rg.code = sr.region_code
  ),
  resolu as (
    select b.*, sv.segment as vis_segment
    from base b
    left join lateral (
      select c_1.id
      from type_pdv c_1
      where regexp_replace(trim(c_1.nom), '\s+', ' ', 'g') = regexp_replace(trim(b.type_pdv), '\s+', ' ', 'g')
      order by (c_1.nom = b.type_pdv) desc
      limit 1
    ) tp on true
    left join segment_visibilite_type_pdv sv on sv.type_pdv_id = tp.id
  ),
  cible as (
    select r.*, nt.code as niveau_cible,
           case
             when nt.code ilike 'FLAGSHIP%' then 'flagship'
             when nt.code ilike 'VIP%' then 'vip'
             when nt.code ilike 'CORE%' then 'core'
             else 'basic'
           end as key_cible
    from resolu r
    join niveau_perfect_store nt on nt.rang = r.rang_actuel + 1
  )
  select c.visite_id, c.pdv_id, c.nom_pdv, c.type_pdv, c.division, c.zone, c.secteur as quartier,
         c.distributor_name, c.niveau_actuel, c.niveau_cible,
         c.tri_dispo as dispo_manque, c.dispo_rayon,
         null::numeric as dispo_rayon_min,
         false as assortiment_manque,
         (select coalesce(array_agg(e.nom order by e.nom), '{}'::text[])
            from standard_visibilite s
            join element_visibilite e on e.id = s.element_visibilite_id
           where s.segment = c.vis_segment and s.niveau_perfect_store = c.key_cible and s.requis
             and not e.optionnel and e.pilier = 'visibilite'
             and not element_visibilite_observe(c.data, e.code)) as visibilite_manques,
         (select coalesce(array_agg(e.nom order by e.nom), '{}'::text[])
            from standard_visibilite s
            join element_visibilite e on e.id = s.element_visibilite_id
           where s.segment = c.vis_segment and s.niveau_perfect_store = c.key_cible and s.requis
             and not e.optionnel and e.pilier = 'promotion'
             and coalesce(((c.data -> 'visibilite') ->> 'promotion_applicable')::boolean, false)
             and not element_visibilite_observe(c.data, e.code)) as promotion_manques,
         c.dispo_rayon_evap, c.dispo_rayon_imp, c.dispo_rayon_scm,
         s.seuil_evap, s.seuil_imp, s.seuil_scm
  from cible c
  cross join seuils s
  order by c.tri_niveau asc nulls first, c.tri_dispo desc;
$function$;

commit;
