-- ============================================================================
-- VÉRIFICATION EN LECTURE SEULE : le calcul lit les poids « taux revus »
-- À lancer après 20261229100000_friesland_poids_taux_revu.sql. Ne modifie rien.
--
-- 1) Les poids « taux_revu » font 100 % par catégorie et par canal.
-- 2) La fonction base_calcul_perfect_store() renvoie 'taux_revu'.
-- 3) Les trois relevés historiques (EVAP, GT, Boutique A) donnent 93 / 22 / 90
--    (ils donnaient 92 / 14 / 91 avec les taux de vente). BRB 380g compte ici :
--    le relevé est noté avec les poids seuls, sans passer par les seuils.
-- 4) Les exemples du fichier client (onglets DISPONIBILITE, lignes 21 à 23).
-- Chaque ligne doit afficher ok = true.
-- ============================================================================

-- 1) Somme des poids par catégorie et par canal
select 'poids ' || cp.code || ' ' || pr.canal as controle,
       round(sum(pr.poids) * 100, 2)          as obtenu,
       100                                    as attendu,
       abs(sum(pr.poids) - 1) < 0.0001        as ok
from poids_reference pr
join reference_produit rp on rp.id = pr.reference_produit_id
join categorie_produit cp on cp.id = rp.categorie_produit_id
where pr.base_calcul = 'taux_revu'
group by cp.code, pr.canal

union all

-- 2) Base lue par le moteur
select 'base du calcul', null, null, public.base_calcul_perfect_store() = 'taux_revu'

union all

-- 3) et 4) Note = somme des poids des produits disponibles (1 = disponible)
select c.controle, round(n.note, 2), c.attendu, abs(n.note - c.attendu) < 0.01
from (values
  -- relevés historiques, EVAP GT : 150g rouge, 150g bleu, 380g rouge, 380g bleu, Gold, Pearl
  ('EVAP GT historique V1', 'GT', array['BR 150g','BR 380g','BRB 380g','BR Gold 160g','Pearl 380g'], 93.00),
  ('EVAP GT historique V2', 'GT', array['BRB 150g','BR 380g','BR Gold 160g'],                        22.00),
  ('EVAP GT historique V3', 'GT', array['BR 150g','BR 380g','BR Gold 160g','Pearl 380g'],            90.00),
  -- fichier client, PDV 1 à 3
  ('EVAP GT PDV 1', 'GT', array['BR 380g','BRB 380g','BR Gold 160g','Pearl 380g'], 28.00),
  ('EVAP GT PDV 2', 'GT', array['BRB 150g','BR 380g','BR Gold 160g'],              22.00),
  ('EVAP GT PDV 3', 'GT', array['BR 150g','BR 380g','BR Gold 160g','Pearl 380g'],  90.00),
  ('EVAP MT PDV 1', 'MT', array['BR 380g','BRB 380g','BR Gold 160g','Pearl 380g'], 33.00),
  ('EVAP MT PDV 2', 'MT', array['BRB 150g','BR 380g','BR Gold 160g'],              35.00),
  ('EVAP MT PDV 3', 'MT', array['BR 150g','BR 380g','BR Gold 160g','Pearl 380g'],  83.00),
  ('IMP GT PDV 1',  'GT', array['BR Délice 15g','BR Delice Pouch 350g','BR tin 400g','BR tin 900g'], 15.00),
  ('IMP GT PDV 2',  'GT', array['BR Pouch 360g','BR Délice 15g','BR tin 400g','BR tin 2500g'],       19.00),
  ('IMP GT PDV 3',  'GT', array['BR 15g','BR Délice 15g','BR tin 400g','BR tin 900g'],               88.00),
  ('IMP MT PDV 1',  'MT', array['BR Délice 15g','BR Delice Pouch 350g','BR tin 400g','BR tin 900g'], 52.00),
  ('IMP MT PDV 2',  'MT', array['BR Pouch 360g','BR Délice 15g','BR tin 400g','BR tin 2500g'],       53.00),
  ('IMP MT PDV 3',  'MT', array['BR 15g','BR Délice 15g','BR tin 400g','BR tin 900g'],               67.00),
  ('SCM GT PDV 2',  'GT', array['BR 1kg'],    5.38),
  ('SCM GT PDV 3',  'GT', array['Pearl 1kg'], 94.62),
  ('SCM MT PDV 2',  'MT', array['BR 1kg'],    70.00),
  ('SCM MT PDV 3',  'MT', array['Pearl 1kg'], 30.00)
) as c(controle, canal, disponibles, attendu)
cross join lateral (
  select sum(pr.poids) * 100 as note
  from poids_reference pr
  join reference_produit rp on rp.id = pr.reference_produit_id
  where pr.base_calcul = public.base_calcul_perfect_store()
    and pr.canal = c.canal
    and rp.nom = any (c.disponibles)
) n
order by 1;
