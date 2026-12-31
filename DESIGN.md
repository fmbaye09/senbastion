# Design de SENbastion

Outil de crise : on doit voir en un coup d'œil quel dossier expire en premier.

- **Élément principal** : le compte à rebours du dossier le plus urgent, puis la frise des 24 h.
- **Couleurs** : fond clair, menu flottant marine `#16213F`, bleu pour les actions et les liens (clair `#9CC7F7` sur fond sombre, `#1F5A9E` sur fond clair), bleu moyen pour les barres neutres. Vert de l'emblème (`#00843C`, `#60CC54`) pour « dans les délais » et « validé ». Orange et rouge réservés à l'urgence : jamais sur un bouton courant, un lien ou une barre neutre. Thème sombre disponible.
- **Polices** : Saira pour les titres, Manrope pour le texte, IBM Plex Mono pour les références et les durées. Embarquées dans l'application.
- **Logo** : emblème officiel (`frontend/public/senbastion.png`, tiré de `backend/assets/senbastion_emblem.png`) et nom SENbastion en blanc sur le menu marine. Même image pour l'icône d'onglet.
- **Étiquette de dossier** : gravité, état et référence forment une seule pièce. La gravité est un aplat de couleur avec les créneaux du bastion : un créneau plein par niveau, sur quatre (`SeverityLabel`).
- **Délai** : l'état de l'échéance est un bloc plein à droite de la frise (neutre avec le temps en vert, orange dès 12 h, rouge dès 20 h ; seuils dans `deadlineTone`). Barres fines, durée du retard à droite. Pas de petites pastilles à contour.
- **Détails** : chaque information n'apparaît qu'une fois ; calcul du score, base légale, alerte d'origine et sanctions sont repliés (`Fold`).
- **Textes** : phrases courtes, casse normale, article de loi entre parenthèses.
