// ─── Notes de version affichées dans « À propos » ─────
// Source : `git log` du dépôt (sujets de commits + dates), regroupées par
// version. Ordre : plus récent en premier.
export interface ReleaseNote {
  version: string;
  date: string; // AAAA-MM-JJ, telle que git la renvoie
  notes: string[];
}

export const CHANGELOG: ReleaseNote[] = [
  {
    version: '1.0.15',
    date: '2026-12-12',
    notes: [
      'Double backend : l\u0027application accepte Strata (port 47832) ou Basalt (port 8080) — le moteur est déduit du port de l\u0027adresse.',
      'Sélecteur Strata/Basalt dans Préférences : aligne le port et persiste le choix du moteur.',
      'Libellés génériques : plus de « Strata » codé en dur (placeholders, indications, À propos, messages d\u0027erreur).',
      'Bouton \u21bb sous la dernière réponse : régénère la réponse depuis le dernier message utilisateur.',
    ],
  },
  {
    version: '1.0.14',
    date: '2026-12-12',
    notes: [
      'Modèle informé du réel : date actuelle (jour, date, mois, année) envoyée en contexte à chaque requête, sans message `system` (Strata ne l\u0027expose pas).',
      'Date affichée sur l\u0027écran d\u0027accueil.',
      'Formatage manuel (pas d\u0027Intl), français et anglais.',
      'Outils web : indisponibles côté serveur (routes /v1/tools, /v1/search en 404) — non simulés.',
    ],
  },
  {
    version: '1.0.13',
    date: '2026-12-11',
    notes: [
      'Icône du lanceur refaite : bulle de dialogue dégradée bleu #4285F4 → #1E5BC6 sur fond clair, trois points — au lieu des visuels Expo par défaut.',
      'Adaptive Icon complète : foreground (zone sûre 66 %), background et monochrome (themed icons Android).',
      'Icône legacy, splash et favicon alignés sur le même motif.',
    ],
  },
  {
    version: '1.0.12',
    date: '2026-12-11',
    notes: [
      'Menu ☰ sans doublon : « Accueil » disparaît depuis l\u0027écran de chat (on s\u0027y trouve déjà) et ne reste que sur les écrans secondaires, où c\u0027est le seul retour.',
      'Sur le chat : Préférences, Historique, Nouvelle discussion, puis À propos sous le filet.',
    ],
  },
  {
    version: '1.0.11',
    date: '2026-12-11',
    notes: [
      'Renommé « Biscotte » : libellé du lanceur, titre du chat, titre de l\u0027écran À propos, placeholders FR/EN et titre de la feuille de partage.',
      'Identifiant Android inchangé (com.jm.ui_pro) : mise à jour en place, historique et clé conservés.',
    ],
  },
  {
    version: '1.0.10',
    date: '2026-12-11',
    notes: [
      'Partager ou sélectionner une photo bascule les suggestions sur le visuel : décrire, extraire le texte, résumer un document, proposer une légende, traduire, signaler ce à quoi on pourrait améliorer — et l\u0027envoi joint la photo.',
      'Retirer la photo fait revenir le jeu de suggestions général ; un titre de section a été ajouté (il n\u0027existait pas).',
    ],
  },
  {
    version: '1.0.9',
    date: '2026-12-11',
    notes: [
      'Suggestions de l\u0027accueil repens\u00e9es : six cartes (r\u00e9sum\u00e9, r\u00e9daction, brainstorm, explication, correction, plan) faisables sans Internet — les anciennes \u00e9taient h\u00e9rit\u00e9es du client code.',
      'Grille de suggestions g\u00e9n\u00e9rique : le nombre de lignes d\u00e9coule des cl\u00e9s, plus de `[0, 2]` cod\u00e9 en dur.',
    ],
  },
  {
    version: '1.0.8',
    date: '2026-12-11',
    notes: [
      'Menu d\u0027alignement : le panneau pend sous le \u2630 (\u00e0 gauche) au lieu de flotter à droite ; l\u0027inset du \u2630 de Pr\u00e9f\u00e9rences align\u00e9 sur les autres \u00e9crans.',
      'Colonne d\u0027ic\u00f4ne de largeur fix\u00e9e : les libell\u00e9s du menu s\u0027alignent tous, quelle que soit la largeur d\u0027un emoji.',
    ],
  },
  {
    version: '1.0.7',
    date: '2026-12-11',
    notes: [
      'Partage d\u0027une réponse : 📤 sous chaque réponse de l\u0027assistant ouvre la feuille de partage de l\u0027appareil.',
      'Diagnostic réseau affiché (clé refusée, code HTTP, absence de réponse, adresse manquante).',
    ],
  },
  {
    version: '1.0.6',
    date: '2026-12-11',
    notes: [
      'Diagnostic réseau : le verdict du serveur est distingué (clé refusée 401/403, code HTTP, aucune réponse, adresse manquante) au lieu d\u0027un « Hors ligne » sans cause.',
    ],
  },
  {
    version: '1.0.5',
    date: '2026-12-11',
    notes: [
      'Menu : « À propos » déplacé en bas, sous un filet ; « Accueil » a désormais un effet sur l\u0027accueil (remonte au dernier message) et dépile la modale ailleurs.',
    ],
  },
  {
    version: '1.0.4',
    date: '2026-12-11',
    notes: [
      'À propos enrichi : numéro de build, permissions réelles du manifeste fusionné, notes de version.',
    ],
  },
  {
    version: '1.0.3',
    date: '2026-12-11',
    notes: [
      'Écran À propos (serveur, modèle actif, moteur, langue, clé API).',
      'Entrée « À propos » dans le menu ☰, partagée par les trois écrans.',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-12-11',
    notes: [
      'Renommé « Bulle » : libellé du lanceur, titre du chat, placeholders FR/EN.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-12-11',
    notes: [
      'Menu ☰ : Accueil (ferme les modales), Préférences, Historique, Nouvelle conversation.',
      'Bulles : pilule utilisateur bleue #2F6FD0, carte assistante #1E1E1E, audit de contraste 36 paires.',
      'Thème dark Gemini (noir pur, accent bleu seul).',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-10',
    notes: [
      'Branchement direct Strata sur le LAN (API OpenAI /v1, SSE reasoning-safe, TTS).',
      'Images en pièce jointe (base64), partage entrant SEND/SEND_MULTIPLE, dictée vocale.',
      'Vitesse en tok/s sous la réponse (usage SSE), clavier edge-to-edge mesuré.',
      'Historique multi-sessions (20 conversations, restauration).',
    ],
  },
];