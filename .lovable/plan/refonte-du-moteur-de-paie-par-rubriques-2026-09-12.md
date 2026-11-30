# Refonte du moteur de paie par rubriques

Objectif : passer d'un calcul « montant contractuel → net » à une vraie paie par rubriques :
salaire de base → gains → total des gains → brut non imposable / brut fiscal → retenues → net à payer.
Aucune donnée existante n'est supprimée et les bulletins déjà générés gardent leurs valeurs.

## 1. Rubriques de gains configurables

Nouvelle table des rubriques de rémunération, liée à chaque enseignant et à l'établissement :

- libellé, code, catégorie (salaire de base, sursalaire, heures supplémentaires, prime de transport,
  prime de nourriture, prime de rendement, prime exceptionnelle, prime de responsabilité,
  indemnité, autre prime personnalisée)
- montant, base et quantité optionnelles (pour les heures supplémentaires)
- imposable / non imposable
- soumis / non soumis aux cotisations sociales
- actif / inactif, ordre d'affichage

Les primes, indemnités et heures supplémentaires déjà saisies (`bonus_default`,
`allowances_default`, `overtime_default`) sont **migrées automatiquement** en rubriques
équivalentes, et les anciennes colonnes sont conservées telles quelles.

## 2. Retenues

Les retenues restent gérées par les règles de paie existantes (page « Paramètres de paie »),
enrichies pour couvrir ISR, TRIMF, IPRES, IPM, trop-perçu, retenues diverses, avances et prêts :

- base de calcul au choix : total des gains, brut fiscal, base de cotisation propre à la rubrique,
  salaire de base, ou **base fixe** (permet par exemple IPM sur 60 000)
- taux, montant fixe, tranches, plafond, seuil, abattement, actif/inactif

Les avances et prêts en cours continuent d'apparaître comme retenues du mois.

## 3. Moteur de calcul

Le moteur produit désormais, dans cet ordre :

```text
Salaire de base
 + primes / indemnités / heures supplémentaires / sursalaire
 = TOTAL DES GAINS
 − éléments non imposables
 = BRUT FISCAL
 − retenues sociales et fiscales (chacune sur sa propre base)
 − avances, prêts, retenues diverses
 = NET À PAYER
```

Points clés :

- une prime augmente toujours le montant réellement payé ; elle ne subit que les cotisations
  auxquelles elle est explicitement soumise ;
- chaque retenue est calculée sur sa base propre, jamais sur le net ;
- arrondi à l'unité FCFA, appliqué une seule fois par rubrique (169 230 × 5,60 % → 9 477) ;
- le calcul inverse (net négocié) est conservé et adapté aux nouvelles rubriques.

## 4. Page « Contrats et rémunération »

Réorganisation en fiche par enseignant :

- **Rémunération** : salaire de base saisi, salaire net à payer estimé calculé automatiquement
  (non saisissable), type de rémunération conservé (base / brut / net garanti)
- **Gains et primes** : liste des rubriques avec « + Ajouter une prime » (nom, montant, type,
  imposable, soumis aux cotisations, actif)
- **Retenues** : retenues calculées, avec base et taux affichés
- **Récapitulatif** recalculé en temps réel à chaque saisie :
  salaire de base, total primes, total autres gains, total des gains, brut fiscal,
  total des retenues, NET À PAYER mis en évidence

Le tableau de synthèse existant est conservé (accès rapide, édition de l'enseignant, simulateur).

## 5. Bulletin de paie

Le PDF affiche les blocs demandés : GAINS détaillés par rubrique avec base/quantité/gain,
BASES DE CALCUL (brut non imposable, brut fiscal, bases des cotisations),
RETENUES détaillées, puis NET À PAYER en évidence.

## 6. Historique

Chaque bulletin généré enregistre le détail complet de ses rubriques et des règles appliquées.
Un bulletin d'août reste inchangé si le contrat ou les paramètres changent en septembre.
Les anciens bulletins sans rubriques détaillées continuent de s'afficher via leurs montants stockés.

## 7. Validation

Ajout de tests automatiques reproduisant le bulletin de référence :

| Élément | Attendu |
| --- | --- |
| Total des gains | 224 341 |
| Brut non imposable | 55 111 |
| Brut fiscal | 169 230 |
| ISR | 13 200 |
| TRIMF | 500 |
| IPRES (169 230 × 5,60 %) | 9 477 |
| IPM (60 000 × 8,40 %) | 5 040 |
| Trop-perçu | 124 |
| Total des retenues | 28 341 |
| Net à payer | 196 000 |

## Détails techniques

- Migration : nouvelle table `payroll_earning_items` (RLS + GRANT par établissement),
  colonnes ajoutées sur `payroll_rules` (`base` étend à `contribution_base` / `fixed_base`,
  `fixed_base_amount`) et sur `payslips` (`total_gains`, `non_taxable_gross`) avec valeurs par défaut,
  backfill des primes existantes vers les rubriques. Aucun DROP.
- `src/lib/payroll-engine.ts` : `EarningItem` gagne `contributable` et `category` ;
  `PayrollResult` gagne `total_gains`, `non_taxable_gross`, `contribution_base` ;
  `net` devient `total_gains − total_deductions`.
- `src/lib/payroll.functions.ts` : chargement des rubriques par enseignant, snapshot dans
  `payslips.details`.
- `src/routes/_app/hr/profiles.tsx` : éditeur de rubriques + récapitulatif temps réel.
- `src/lib/payslip-pdf.ts` : sections Gains / Bases / Retenues / Net à payer.
- `src/lib/payroll-engine.test.ts` : cas de référence ci-dessus + tests existants conservés.
