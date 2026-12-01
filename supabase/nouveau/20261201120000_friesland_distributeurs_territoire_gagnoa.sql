-- Territoire legacy « Gagnoa » (GAG, area 202 « GAGNOA ») : aucun distributeur
-- rattaché. Les comptes dont la zone est GAGNOA (ex. DJESSOU JEMIMA, NORTH 2)
-- ne se voyaient proposer, à la création d'un PDV, que les distributeurs
-- nationaux (Modern Trade). L'area 202 regroupe Gagnoa, Divo, Lakota et Hiré :
-- SOCOCE INTERIEUR (Gagnoa, Soubré) et RIDACOM (Divo).
-- Équivalent admin : Référentiels › Territoires des distributeurs › Ajouter.
begin;

insert into public.territoire_distributeur (territoire_id, distributeur_id)
select t.id, d.id
from public.territoire t
join public.distributeur d on d.nom in ('SOCOCE INTERIEUR', 'RIDACOM')
where t.code = 'GAG'
on conflict (territoire_id, distributeur_id) do nothing;

commit;
