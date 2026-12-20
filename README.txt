MON BUDGET À DEUX — INSTALLATION SUR TABLETTE

1) Ouvrez index.html pour tester l'application sur un ordinateur.
2) Pour l'installer comme une vraie application sur une tablette, les fichiers doivent être publiés sur une adresse HTTPS.
   Méthode simple : créez un compte sur GitHub, créez un dépôt public ou privé, téléversez le contenu de ce dossier, puis activez GitHub Pages dans Settings > Pages (branche main, dossier /root). GitHub fournit une adresse https://...github.io/...
   Vous pouvez aussi utiliser un hébergeur statique HTTPS de votre choix.
3) Sur la tablette, ouvrez cette adresse dans Chrome (Android) ou Safari (iPad).
   Android/Chrome : menu ⋮ > Installer l'application ou Ajouter à l'écran d'accueil.
   iPad/Safari : bouton Partager > Sur l'écran d'accueil > Ajouter.
4) Ouvrez l'icône « Mon Budget ».

IMPORTANT — LIMITES ET SÉCURITÉ
- Cette version est une base fonctionnelle de suivi budgétaire : ajout des revenus/dépenses, enveloppes, charges fixes, calcul du reste estimé et export CSV.
- Les données sont enregistrées localement dans le navigateur de la tablette. Elles ne sont pas synchronisées entre appareils et peuvent être perdues si les données du navigateur sont effacées. Exportez régulièrement le CSV.
- Les charges fixes sont déduites chaque mois dans le calcul, mais ne sont pas débitées automatiquement du compte.
- Aucune connexion au Crédit Agricole n'est active. Pour importer automatiquement les transactions, il faut intégrer un agrégateur bancaire agréé DSP2 (par exemple un prestataire autorisé dans votre pays), avec un serveur backend sécurisé, une authentification OAuth/consentement et des clés API. Cette partie ne doit jamais être réalisée en demandant ou stockant vos identifiants bancaires dans le navigateur.
- Les comparaisons avec d'autres foyers ne sont pas incluses dans cette version : elles nécessitent une source statistique fiable et des critères comparables (revenus, statut propriétaire, région, composition du foyer).
- Le montant du « reste disponible » est une estimation à partir des opérations que vous avez saisies/importées et des charges fixes configurées.
