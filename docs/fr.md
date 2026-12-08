# Decent Espresso

## Présentation

Cette intégration amène votre **machine Decent Espresso** (DE1, DE1+, DE1Pro, DE1XL, DE1XXL…) dans Gladys. Elle suit la machine en direct (état, températures du groupe et de la vapeur, pression, balance, réservoir, profil chargé), garde le dernier shot (rendement, durée, pression maximale, raison de l’arrêt, courbe) et permet à vos scènes de réveiller la machine, de la mettre en veille, de charger un profil, de tarer la balance, de l’arrêter et, si vous l’autorisez, de lancer un espresso, de l’eau chaude, un rinçage ou la vapeur.

Usages typiques : réveiller la machine quand votre réveil sonne pour qu’elle soit chaude quand vous descendez, la mettre en veille quand la maison est vide, recevoir un message quand le réservoir est vide, garder une trace de chaque shot, afficher la courbe du dernier shot sur le tableau de bord.

Une machine Decent communique en Bluetooth ou en USB avec sa tablette : Gladys l’atteint par **Decaid**, l’appli open source de Decent Espresso (ex-REA / Streamline Bridge), qui publie une API REST et WebSocket sur votre réseau. Sans compte, sans cloud.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Une machine Decent Espresso connectée à Decaid, qui tourne sur sa tablette ou sur un ordinateur (Android, Linux, macOS, Windows), sur le même réseau que Gladys. Laissez Decaid ouverte : appli fermée ou tablette en veille, Gladys ne peut plus joindre la machine.
- L’adresse IP de la tablette ou de l’ordinateur qui fait tourner Decaid (visible dans ses réglages ; une adresse fixe dans votre box aide).
- Facultatif : une balance connectée à Decaid (Decent Scale, Bookoo, Acaia…), pour le poids et la tare.

## Configuration

1. **Adresse de Decaid** : l’adresse IP de la tablette ou de l’ordinateur, par exemple `192.168.1.40` (port 8080 si vous l’omettez). Plusieurs machines, chacune avec sa Decaid : adresses séparées par des virgules. Decaid ne s’annonce pas sur le réseau : il n’y a pas de découverte automatique.
2. **Autoriser l’écoulement d’eau** : désactivé par défaut. Gladys peut toujours réveiller la machine, la mettre en veille, l’arrêter, tarer la balance et charger un profil ; un espresso, de l’eau chaude, un rinçage ou la vapeur font couler de l’eau, il faut donc ce réglage. Activez-le seulement si vous préparez la tasse, le café ou le pichet avant que vos scènes ne lancent la machine.
3. **Langue des textes** : la langue des noms des fonctionnalités et des textes transmis aux scènes. Automatique suit la langue du dernier widget affiché.
4. Appuyez sur **Tester la connexion** : pour chaque Decaid, la version, la machine connectée, son état, le nombre de profils et de shots, ou la raison pour laquelle elle ne répond pas.

## Utilisation

### Appareils

Ouvrez **Découvrir** : la machine connectée à Decaid devient un appareil Gladys, nommé d’après son modèle (« Decent DE1Pro »). L’appareil apparaît dès que Decaid a vu la machine ; il reste proposé quand la machine est éteinte.

| Fonctionnalité        | Signification                                                                   |
| --------------------- | ------------------------------------------------------------------------------- |
| État                  | Prête, Chauffe, Espresso, Eau chaude, Rinçage, Vapeur, En veille, Manque d’eau… |
| Réveillée             | Interrupteur : allumé réveille la machine, éteint la met en veille (sans eau)   |
| Profil chargé         | Le profil que lancera le prochain espresso                                      |
| Température du groupe | °C                                                                              |
| Température vapeur    | °C                                                                              |
| Pression              | bar, en direct pendant un espresso                                              |
| Balance (g)           | Le poids sur la balance connectée à Decaid, au gramme près                      |
| Niveau d’eau (mm)     | La hauteur d’eau dans le réservoir, telle que la machine la mesure              |
| Dernier shot (g)      | Le rendement du dernier shot                                                    |
| Durée du dernier shot | Secondes, de la préinfusion à la fin de l’extraction                            |
| Shots réalisés        | Le nombre de shots enregistrés par Decaid                                       |

Pendant que l’eau coule, les valeurs sont envoyées toutes les 5 secondes ; au repos, toutes les minutes. Un changement d’état est envoyé aussitôt.

### Widgets du tableau de bord

![Illustration générée des trois widgets : la machine Decent avec ses tuiles, son état et ses boutons, la courbe du dernier shot et les profils de Decaid — pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-decent-espresso/main/docs/assets/widgets.fr.png)

- **Machine Decent** : température du groupe (de la vapeur pendant la vapeur), pression et balance, l’état, le profil chargé, le réservoir et le dernier shot ; boutons **Réveiller** ou **Mettre en veille**, **Tarer** (avec une balance), **Charger un profil** (choisi dans une liste) et **Espresso** (si autorisé, avec confirmation) ou **Arrêter** pendant que l’eau coule.
- **Dernier shot** : la courbe du dernier shot (pression, débit et poids ; le poids est divisé par 10 pour partager l’échelle), son rendement, sa durée et sa pression maximale.
- **Profils d’espresso** : les profils de Decaid, celui qui est chargé en premier, avec leur poids cible, leur nombre d’étapes et leur auteur, et un bouton **Charger un profil**.

Chaque widget peut être lié à une machine (réglage « Machine ») ; vide, il affiche la première.

### Scènes

Déclencheurs :

- **Shot lancé** : la préinfusion ou l’extraction commence.
- **Shot terminé** : le shot est fini et enregistré par Decaid, avec son profil, son rendement (g), sa durée (s), sa pression maximale (bar), la raison de l’arrêt (`targetWeight`, `targetVolume`, `appStop`, `machineEnded`…) et un résumé tout prêt (« Default : 36,4 g en 30 s, jusqu’à 9,1 bar. »).
- **Réservoir vide** : la machine s’arrête et réclame de l’eau.
- **Erreur de la machine** : la machine signale une erreur, avec son code (`errorTSensor`, `errorWLevel`…).
- **Connexion perdue ou rétablie** : Decaid ne répond plus depuis 90 secondes (appli fermée, tablette en veille, Wi-Fi) ou répond de nouveau.

Actions : **Réveiller**, **Mettre en veille**, **Lancer** (espresso, eau chaude, rinçage ou vapeur ; nécessite « Autoriser l’écoulement d’eau »), **Arrêter** (ne fait rien au repos), **Charger un profil** (par son titre, ou son début), **Tarer la balance** et **Lire le dernier shot** (pour un message ou une réponse vocale).

Exemples :

- En semaine à 6 h 30 → Réveiller → Charger un profil « Default ».
- Quand la maison devient vide → Mettre en veille.
- Quand le réservoir est vide → envoyer « Remplis le réservoir de la machine à café » sur votre téléphone.
- Quand un shot est terminé → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.

### Transport

Local uniquement : l’intégration joint Decaid sur le port 8080 de votre réseau, la lit par son API REST et reçoit ses flux en direct par WebSocket (instantanés de la machine, niveaux d’eau, séquenceur de shot, balance, appareils, workflow). L’API de Decaid n’a pas de mot de passe : toute personne sur votre réseau peut piloter la machine, avec ou sans Gladys.

## Dépannage

- **« Saisissez l’adresse de la tablette ou de l’ordinateur qui fait tourner Decaid »** : le champ d’adresse est vide.
- **« Decaid ne répond pas pour l’instant »** : l’appli est fermée, la tablette en veille ou son adresse a changé. Ouvrez Decaid, laissez l’écran allumé ou donnez une adresse fixe à la tablette ; l’intégration se reconnecte seule.
- **« Machine non connectée »** : Decaid fonctionne mais la machine est éteinte ou n’y est pas connectée (Bluetooth ou USB). Connectez-la dans Decaid.
- **« Démarrage depuis Gladys désactivé »** : activez « Autoriser l’écoulement d’eau » dans la configuration.
- **« Decaid a refusé … No scale detected »** : Decaid est réglée pour bloquer un espresso sans balance. Connectez la balance ou changez ce réglage dans Decaid.
- **Lancer ne fait rien** : sur une machine avec contrôleur de groupe (GHC), le firmware peut n’accepter un départ que depuis le groupe.
- **Le poids semble faux** : tarez la balance (bouton **Tarer**) avec une tasse vide.
- Pour signaler un problème : les versions de Gladys, de Decaid et de l’intégration, le résultat de « Tester la connexion » et les journaux de l’intégration (Intégrations → Decent Espresso).
