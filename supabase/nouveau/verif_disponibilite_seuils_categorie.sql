-- ============================================================================
-- CONTRÔLE EN LECTURE SEULE : avant / après la règle « EVAP 60 %, IMP 70 % »
-- Ne modifie rien. Peut être lancé AVANT d'appliquer les migrations du 29/12 :
-- la nouvelle règle est recalculée ici, sans passer par les nouvelles fonctions.
--
-- Périmètre : la dernière visite évaluée de chaque point de vente depuis le
-- 01/10/2026 (les visites plus anciennes n'ont pas de quantités).
--
-- Colonne « avant »  : le niveau enregistré aujourd'hui (resultat_perfect_store).
-- Colonne « apres »  : la règle de la réunion du 29/12/2026 :
--   - poids « taux revus » ;
--   - sans les 17 quantités minimales retirées (BRB 380g, BR 1kg, Pearl 1kg) ;
--   - disponibilité = EVAP >= 60 et IMP >= 70 (une catégorie sans note ne
--     bloque pas, il faut au moins une note) ;
--   - visibilité à 100 % du niveau, promotion à 100 % si une promotion est en
--     cours ; le niveau le plus haut atteint est retenu.
--
-- Résultat attendu le 29/12/2026 : 52 Perfect Stores avant, 167 après.
-- Après le recalcul complet, les deux colonnes doivent être identiques.
-- ============================================================================
with regle as (
  select 60::numeric as seuil_evap, 70::numeric as seuil_imp
),
retires(nom, segment, grade) as (
  values ('BRB 380g','Boutique','A'), ('BRB 380g','Boutique','B'), ('BRB 380g','Boutique','C'),
         ('BRB 380g','Minimarket','A'), ('BRB 380g','Minimarket','B'),
         ('BR 1kg','Boutique','A'), ('BR 1kg','Minimarket','A'), ('BR 1kg','Minimarket','B'),
         ('Pearl 1kg','Boutique','A'), ('Pearl 1kg','Boutique','B'), ('Pearl 1kg','Boutique','C'),
         ('Pearl 1kg','Minimarket','A'), ('Pearl 1kg','Minimarket','B'),
         ('Pearl 1kg','Kiosque','A'), ('Pearl 1kg','Kiosque','B'),
         ('Pearl 1kg','Aboki','A'), ('Pearl 1kg','Aboki','B')
),
derniere as (
  select distinct on (v.pdv_id) v.id, v.pdv_id, v.data, r.niveau as niveau_avant
  from visites v
  join resultat_perfect_store r on r.visite_id = v.id
  where v.date_visite >= '2026-10-01'
  order by v.pdv_id, v.date_visite desc
),
ctx as (
  select d.*, coalesce(cp.canal, 'GT') as canal, sg.segment, sg.grade, sv.segment as vis_segment,
         coalesce((d.data->'visibilite'->>'promotion_applicable')::boolean, false) as promo
  from derniere d
  join pdv p on p.pdv_id = d.pdv_id
  left join lateral (
    select c.* from type_pdv c
    where regexp_replace(trim(c.nom), '\s+', ' ', 'g') = regexp_replace(trim(p.sous_categorie_pdv), '\s+', ' ', 'g')
    order by (c.nom = p.sous_categorie_pdv) desc
    limit 1
  ) tp on true
  left join categorie_pdv cp on cp.id = tp.categorie_pdv_id
  left join segment_grade_type_pdv sg on sg.type_pdv_id = tp.id
  left join segment_visibilite_type_pdv sv on sv.type_pdv_id = tp.id
),
notes as (
  -- Même calcul que calculer_dispo_categorie, avec les poids « taux revus » et
  -- sans les quantités retirées.
  select c.id, cr.categorie_jsonb as cat,
         case when sum(pr.poids) > 0 then round(
           sum(pr.poids * (case when public.releve_sku_disponible(c.data->'produits'->cr.categorie_jsonb, cr.sku_key,
                                      coalesce(mt.quantite_min, sd.quantite_min), mt.facings) then 1 else 0 end))
           / sum(pr.poids) * 100) end as note
  from ctx c
  join seuil_disponibilite sd on sd.segment = c.segment and sd.grade = c.grade
  join reference_produit rp on rp.id = sd.reference_produit_id
  join correspondance_reference cr on cr.reference_produit_id = rp.id and cr.categorie_jsonb in ('evap', 'imp')
  join poids_reference pr on pr.reference_produit_id = rp.id and pr.canal = c.canal and pr.base_calcul = 'taux_revu'
  left join seuil_disponibilite_mt mt on c.canal = 'MT' and mt.reference_produit_id = rp.id
    and mt.segment_mt = case c.grade when 'A' then 'Hypermarche' when 'B' then 'MoyenSuper' when 'C' then 'PetitSuper' end
  where not exists (select 1 from retires x where x.nom = rp.nom and x.segment = sd.segment and x.grade = sd.grade)
  group by c.id, cr.categorie_jsonb
),
juge as (
  select c.id, c.niveau_avant, c.data, c.vis_segment, c.promo,
         (e.note is null or e.note >= r.seuil_evap)
         and (i.note is null or i.note >= r.seuil_imp)
         and (e.note is not null or i.note is not null) as dispo_ok
  from ctx c
  cross join regle r
  left join notes e on e.id = c.id and e.cat = 'evap'
  left join notes i on i.id = c.id and i.cat = 'imp'
),
apres as (
  select j.id, j.niveau_avant, j.dispo_ok,
         (select n.code
          from niveau_perfect_store n
          cross join lateral (select case when n.code ilike 'FLAGSHIP%' then 'flagship' when n.code ilike 'VIP%' then 'vip'
                                          when n.code ilike 'CORE%' then 'core' else 'basic' end as cle) k
          where j.dispo_ok
            and public.calculer_taux_standard(j.data, j.vis_segment, k.cle, 'visibilite') >= coalesce(n.visibilite_min, 100)
            and (not j.promo
                 or public.calculer_taux_standard(j.data, j.vis_segment, k.cle, 'promotion') is null
                 or public.calculer_taux_standard(j.data, j.vis_segment, k.cle, 'promotion') >= coalesce(n.promotion_min, 100))
          order by n.rang desc
          limit 1) as niveau_apres
  from juge j
)
select 'Points de vente évalués' as ligne, count(*) as avant, count(*) as apres from apres
union all select 'Bons en disponibilité (nouvelle règle)', null, count(*) filter (where dispo_ok) from apres
union all select 'Perfect Stores', count(*) filter (where niveau_avant is not null), count(*) filter (where niveau_apres is not null) from apres
union all select '  Flagship', count(*) filter (where niveau_avant ilike 'FLAGSHIP%'), count(*) filter (where niveau_apres ilike 'FLAGSHIP%') from apres
union all select '  VIP', count(*) filter (where niveau_avant ilike 'VIP%'), count(*) filter (where niveau_apres ilike 'VIP%') from apres
union all select '  Core', count(*) filter (where niveau_avant ilike 'CORE%'), count(*) filter (where niveau_apres ilike 'CORE%') from apres
union all select '  Basic', count(*) filter (where niveau_avant ilike 'BASIC%'), count(*) filter (where niveau_apres ilike 'BASIC%') from apres
union all select 'Perfect Stores perdus (doit être 0)', null, count(*) filter (where niveau_avant is not null and niveau_apres is null) from apres;
