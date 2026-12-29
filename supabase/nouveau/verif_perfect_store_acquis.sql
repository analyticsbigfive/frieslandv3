-- ============================================================================
-- CONTRÔLE (LECTURE SEULE) : Perfect Stores acquis, additionnels, à corriger
--
-- Recompte les trois nombres par une autre route (toutes les visites évaluées,
-- sans passer par la fonction du tableau de bord), mois par mois, sur tout le
-- parc. Après la migration 20261229120000, chaque ligne doit donner les mêmes
-- nombres que dashboard_perfect_store_filtre(null, null, null, null, debut, fin)
-- (clés pdv_acquis, pdv_additionnels, pdv_a_corriger), pour un compte qui voit
-- tous les points de vente.
--
-- Rien n'est écrit : seulement des select.
-- ============================================================================
with mois as (
  select d::date as debut, (d + interval '1 month' - interval '1 day')::date as fin
  from generate_series(date '2026-07-01', date '2026-12-01', interval '1 month') d
),
evaluees as (
  -- Une visite sans relevé n'a pas de résultat : la jointure l'écarte.
  select v.pdv_id, v.date_visite, r.niveau, r.calcule_le
  from resultat_perfect_store r
  join visites v on v.id = r.visite_id
  join pdv p on p.pdv_id = v.pdv_id
)
select to_char(m.debut, 'YYYY-MM') as mois,
       count(*) filter (where x.premiere_reussite is not null) as acquis,
       count(*) filter (where x.premiere_reussite >= m.debut::timestamptz) as additionnels,
       count(*) filter (where x.premiere_reussite is not null and x.dernier_niveau is null) as a_corriger
from mois m
cross join lateral (
  select e.pdv_id,
         min(e.date_visite) filter (where e.niveau is not null) as premiere_reussite,
         (array_agg(e.niveau order by e.date_visite desc, e.calcule_le desc))[1] as dernier_niveau
  from evaluees e
  where e.date_visite < (m.fin + 1)::timestamptz
  group by e.pdv_id
) x
group by m.debut
order by m.debut;
