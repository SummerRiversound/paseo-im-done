im done vous montre lesquelles de vos sessions Paseo sont vraiment terminées, puis les archive avec leur espace de travail depuis une seule carte à cocher. La carte liste cette session, ses sous-agents, les autres sessions de l’espace de travail et l’espace de travail lui-même ; des règles fixes écartent ce qui est encore occupé ou en attente, et l’IA lit le dernier tour des sessions qui les passent et indique si le travail est terminé.

## Fonctionnement

Ouvrez la carte avec la pastille « im done » au-dessus du champ de message, avec ⌘⇧. sous macOS (Ctrl+Shift+. sous Windows et Linux) ou avec « Ouvrir im done » dans le Centre de commandes. Elle se déplie en bas du chat. Dans un navigateur et dans l’app de bureau, l’ouvrir au clavier ou depuis le Centre de commandes place le focus sur Archiver, si bien qu’Entrée actionne le bouton. Échap replie la carte et garde le texte que vous avez saisi.

La carte applique d’abord des règles fixes, puis interroge l’IA sur cette session et sur les autres sessions qui les passent. Les sous-agents ne sont pas lus.

- Cette session est toujours cochée au départ. La ligne sous le titre indique si elle semble terminée. Cette ligne est un simple avertissement : l’archivage n’est jamais bloqué.
- Un sous-agent suit sa session, car Paseo l’archive avec elle. Il est coché et verrouillé tant que sa session est cochée. Un sous-agent ouvert dans son propre onglet se choisit à part.
- Une autre session est décochée au départ quand elle travaille encore (tour en cours, messages en file d’attente, travail en arrière-plan ou agents qu’elle attend), attend une autorisation, a été arrêtée par une erreur, a fait l’objet d’un échange aujourd’hui ou que son espace de travail a une pull request ouverte. Elle l’est aussi quand son dernier tour n’est pas terminé, que sa dernière réponse vous pose une question ou dit attendre une revue, ou que vous lui avez demandé d’attendre. Les autres ne sont cochées au départ que si l’IA les dit terminées.
- L’espace de travail n’est coché au départ que s’il est un worktree, n’est pas épinglé, n’a ni battement périodique ni pull request ouverte, et que toutes ses sessions ont été jugées terminées. Un sous-agent n’est pas lu : il suffit qu’il n’ait ni travail en cours ni erreur.

### Archivage

Un appui archive ce qui est coché. Un second appui dans les 5 secondes est nécessaire quand l’espace de travail est inclus, quand un élément coché travaille encore ou n’a pas été jugé terminé, ou quand le champ de message de cette session contient du texte non envoyé. Le bouton dit lequel de ces cas s’applique. Tant que l’IA lit encore cette session, un seul appui suffit pour l’archiver. Archiver une session qui travaille encore arrête son tour en cours. Si un élément coché a changé après la lecture de la liste, rien n’est archivé et la liste est relue.

Archiver l’espace de travail archive toutes ses sessions et ferme ses terminaux. Paseo supprime le dossier d’un worktree qu’il a créé et conserve la branche ; tout autre dossier reste. La ligne de l’espace de travail dit quel cas s’applique et signale les terminaux ouverts, les modifications non commitées et les commits non poussés.

im done ne force jamais l’archivage de vos sessions ni de votre espace de travail. Si Paseo ou un autre plugin émet un avertissement à l’archivage de l’espace de travail, ou si cet archivage échoue, la carte affiche la raison et propose « Archiver seulement les sessions ».

Une session archivée revient quand vous lui envoyez un message. Un espace de travail archivé se restaure depuis Archivés dans l’app de bureau.

### Suppression

« Supprimer… » ouvre une étape distincte pour effacer définitivement des sessions. Cette session n’est présélectionnée que si elle a été jugée terminée ; les autres, vous les choisissez vous-même. Une session qui a encore du travail en cours ne peut pas être supprimée. La suppression demande toujours deux appuis et ne peut pas être annulée. Les espaces de travail et les projets ne peuvent pas être supprimés ici.

## Prérequis

- Paseo 0.22.0 ou version ultérieure.
- Pour l’avis de l’IA, un fournisseur prêt dans Paseo. Claude est utilisé en priorité. Sans fournisseur utilisable, la carte fonctionne quand même et les autres sessions sont décochées au départ.
- Pour supprimer, la commande `paseo` sur l’ordinateur qui exécute le démon. Sans elle, « Supprimer… » est désactivé.

## Paramètres

Paramètres > Plugins > im done :

- Lignes de la carte : « Cette session », « Ses sous-agents », « Les autres sessions de l’espace de travail » et « L’espace de travail ». Une ligne masquée est quand même archivée avec la ligne qui la contient, et cette ligne le signale.
- « Évaluer cette session » : désactivé, cette session n’est pas lue et seul le travail en cours déclenche un avertissement. La ligne de l’espace de travail la compte alors comme terminée, sauf si du travail est encore en cours.

## Ce que l’IA lit et où cela va

L’ouverture de la carte lance un agent en arrière-plan quand il y a une session à lire. Pour chaque session, il reçoit le titre, la fin de votre dernier message (400 caractères au plus) et la fin du texte de l’assistant qui suit (1 500 caractères au plus), sans la sortie des outils. Ce texte est envoyé au fournisseur qui exécute l’agent. im done n’envoie rien ailleurs et n’écrit pas le contenu des sessions dans son journal.

- Fournisseur : Claude quand il est prêt, sinon un autre fournisseur intégré prêt qui dispose d’un mode en lecture seule. Codex n’a pas ce mode aujourd’hui, il n’est donc pas utilisé, pas plus que les fournisseurs ajoutés à la main. Le petit modèle du fournisseur est utilisé s’il en a un, sinon son modèle par défaut. Cela passe par votre compte chez ce fournisseur.
- Claude s’exécute sans aucun outil, sans serveur MCP et sans vos fichiers de paramètres : vos hooks, vos plugins et CLAUDE.md ne sont donc pas chargés.
- Un autre fournisseur s’exécute dans son mode en lecture seule, et toute autorisation qu’il demande est refusée. Il peut tout de même être en mesure de lire des fichiers de l’ordinateur sans demander.
- L’agent s’exécute dans son propre espace de travail en arrière-plan, sur un dossier vide situé dans le dossier principal de Paseo. Cet espace de travail est archivé quand la réponse arrive, quand vous repliez la carte ou après 60 secondes sans réponse.

Les avis sont gardés en mémoire jusqu’au redémarrage du plugin : rouvrir la carte n’envoie donc pas à l’IA une session inchangée. Une lecture qui a échoué n’est pas conservée.

## Limites

- L’IA peut se tromper. Vérifiez les lignes cochées avant d’archiver.
- 30 sessions au plus sont lues à la fois : celle-ci d’abord, puis les plus récemment utilisées en conversation. Les autres sont décochées au départ.
- 200 sessions au plus sont affichées. S’il y en a davantage, l’espace de travail n’est jamais coché au départ.
- Les règles fixes pour « vous lui avez demandé d’attendre » et « attend une revue » ne reconnaissent que des formulations en anglais et en coréen. Dans les autres langues, seule l’IA peut le repérer.
- Pendant que l’IA lit, un espace de travail nommé « im done » apparaît dans la barre latérale si « Afficher les espaces en arrière-plan » est activé.
- Une connexion Claude qui n’existe que dans un fichier de paramètres de Claude, comme un assistant de clé d’API, n’est pas disponible pour l’agent lecteur.
- Un tour qui commence dans l’instant entre la dernière vérification et une suppression est arrêté et supprimé avec sa session.
