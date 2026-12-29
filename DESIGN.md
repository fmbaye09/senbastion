# Design de SENbastion

Outil de crise : on doit voir en un coup d'œil quel dossier expire en premier.

- **Élément principal** : le compte à rebours du dossier le plus urgent, puis la frise des 24 h.
- **Couleurs** : fond clair, menu flottant marine `#16213F`, framboise `#A8193F` pour les actions, orange et rouge réservés à l'urgence. Thème sombre disponible.
- **Polices** : Saira pour les titres, Manrope pour le texte, IBM Plex Mono pour les références et les durées. Embarquées dans l'application.
- **Logo** : emblème officiel (`frontend/public/senbastion.png`, tiré de `backend/assets/senbastion_emblem.png`) et nom SENbastion en blanc sur le menu marine. Même image pour l'icône d'onglet.
- **Étiquette de dossier** : gravité, état et référence forment une seule pièce. La gravité est un aplat de couleur avec les créneaux du bastion : un créneau plein par niveau, sur quatre (`SeverityLabel`).
- **Délai** : l'état de l'échéance est un bloc plein à droite de la frise (neutre, orange dès 12 h, rouge dès 20 h). Pas de petites pastilles à contour.
- **Détails** : chaque information n'apparaît qu'une fois ; calcul du score, base légale, alerte d'origine et sanctions sont repliés (`Fold`).
- **Textes** : phrases courtes, casse normale, article de loi entre parenthèses.
