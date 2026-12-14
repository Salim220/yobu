# Hébergement Oracle Cloud Always Free

Yobu tourne sur une VM Ubuntu avec Node.js, nginx (HTTPS), un service systemd et un disque persistant.
Le catalogue, les demandes de commande et les images sont conservés sur la VM, même après redémarrage ou mise à jour du code.

> ⚠️ La synchronisation WhatsApp ne peut pas tourner sur cette VM : elle lit WhatsApp Desktop installé sur votre PC. Le serveur est configuré avec `AUTO_SYNC=0` et `WA_SYNC_AVAILABLE=0` : l’admin affiche « Synchro à lancer depuis le PC » au lieu d’un bouton qui échouerait. Importez le catalogue depuis le PC avec `push-data.ps1` (voir plus bas). Toutes les autres fonctions (site, catalogue, admin, commandes, images) restent opérationnelles.

## 1. Créer la VM (console Oracle)

1. Créez un compte sur <https://www.oracle.com/cloud/free/> puis ouvrez la console.
2. **Compute → Instances → Create instance**.
3. Paramètres :
   - Name : `yobu`
   - Image : **Canonical Ubuntu 24.04** (ARM64)
   - Shape : **VM.Standard.A1.Flex** — **4 OCPU / 24 Go RAM** (Always Free)
   - SSH Keys : générez une paire ou téléchargez votre clé publique (gardez la clé privée sur le PC)
   - Réseau : laissez le VCN par défaut avec une IP publique
4. Créez l’instance. Si Oracle répond « capacité insuffisante », réessayez plus tard ou choisissez une autre région (Always Free varie selon les régions).
5. Dans **Networking → Virtual Cloud Networks → votre VCN → Security Lists → Default Security List**, ajoutez des règles **Ingress** :
   - `22` (SSH, depuis votre IP si possible)
   - `80` (HTTP)
   - `443` (HTTPS)
   - destination `0.0.0.0/0`
6. Notez l’**IP publique** de la VM.

## 2. Déployer

Depuis PowerShell, dans le dossier du projet :

```powershell
ssh -i C:\cles\yobu_key ubuntu@IP_PUBLIQUE
```

Puis, **dans la VM** :

```bash
curl -fsSL https://raw.githubusercontent.com/Salim220/yobu/main/deploy/oracle/setup.sh -o setup.sh
chmod +x setup.sh
ADMIN_PASSWORD='votre-mot-de-passe-solide' DOMAIN='yobu.exemple.com' EMAIL='vous@exemple.com' ./setup.sh
```

- `DOMAIN` est **optionnel** : sans domaine, le site est accessible en `http://IP_PUBLIQUE` et l’admin en `/admin`.
- Avec `DOMAIN`, créez d’abord un enregistrement DNS **A** pointant le domaine vers l’IP publique. Le script installe alors automatiquement un certificat Let’s Encrypt et redirige HTTP → HTTPS.
- Si vous n’avez pas fourni `ADMIN_PASSWORD`, le script le demande interactivement.

Le script installe Node.js 22, nginx, clone `Salim220/yobu`, compile le site, copie le catalogue initial dans `/var/lib/yobu`, crée le service `yobu` et ouvre le reverse proxy.

## 3. Vérifier

```bash
sudo systemctl status yobu
curl http://127.0.0.1:3001/api/health
sudo journalctl -u yobu -f
```

Ouvrez ensuite `https://votre-domaine` (ou `http://IP_PUBLIQUE`) et `https://votre-domaine/admin`.

## 4. Mises à jour du code

```bash
curl -fsSL https://raw.githubusercontent.com/Salim220/yobu/main/deploy/oracle/update.sh -o update.sh
chmod +x update.sh
./update.sh
```

`update.sh` récupère GitHub, recompile et redémarre le service **sans toucher** au catalogue, aux commandes ni aux images modifiées en ligne.

## 5. Importer le catalogue depuis le PC (synchro WhatsApp)

Après une synchronisation sur votre PC, transférez le résultat vers la VM :

```powershell
.\deploy\oracle\push-data.ps1 -Server "IP_PUBLIQUE" -SshKey "C:\cles\yobu_key"
```

Sans clé privée spéciale (login mot de passe SSH) : omettez `-SshKey`.

Ce script envoie :
- `server/data/products.json` et `seed-products.json` ;
- les visuels de `public/images/products` ;
- les photos ajoutées dans `server/uploads`.

Il **ne touche pas** à `orders.json` : les demandes enregistrées sur la VM sont préservées.

### Automatiser cette étape (recommandé)

Sur le PC, en **PowerShell administrateur** :

```powershell
.\deploy\oracle\install-auto-sync.ps1 `
  -Server "IP_PUBLIQUE" `
  -SshKey "C:\cles\yobu_key" `
  -LocalPassword "mot-de-passe-admin-du-PC"
```

Cela crée la tâche Windows **Yobu Auto Sync** : tous les 3 jours à 03 h, elle ouvre si besoin WhatsApp Desktop,
lance la synchro sur le serveur local, puis transfère le catalogue vers la VM. Le catalogue en ligne se met
à jour sans intervention, même si vous éteignez le PC juste après.

- Par défaut : tous les **3 jours à 03:00**. Personnalisez avec `-DaysInterval 2` et `-At '20:30'`.
- Le mot de passe admin local est stocké dans la variable utilisateur `YOBU_ADMIN_PASSWORD`.
- La tâche s’exécute dans votre session Windows : WhatsApp Desktop doit pouvoir se lancer.
- Logs : `deploy/oracle/logs/auto-sync-AAAAAMMJJ.log`.
- Test sans effet : `.\deploy\oracle\auto-sync.ps1 -Server "IP_PUBLIQUE" -DryRun`.
- Arrêt : `Unregister-ScheduledTask -TaskName 'Yobu Auto Sync' -Confirm:$false`.

## 6. Stockage et sauvegardes

Données persistantes sur la VM :

| Emplacement | Contenu |
| --- | --- |
| `/var/lib/yobu/data/products.json` | catalogue (statuts inclus) |
| `/var/lib/yobu/data/orders.json` | demandes de commande |
| `/var/lib/yobu/uploads/` | photos importées dans l’admin |
| `/var/lib/yobu/images/products/` | visuels produits |
| `/etc/yobu.env` | mot de passe admin et réglages (`WA_SYNC_AVAILABLE=0`) |

Sauvegarde rapide (à programmer en cron si souhaité) :

```bash
sudo tar czf /home/ubuntu/yobu-backup-$(date +%F).tar.gz /var/lib/yobu /etc/yobu.env
```

## 7. Dépannage

- **502 / site vide** : `sudo systemctl status yobu`, `sudo journalctl -u yobu -n 100`.
- **admin refuse le mot de passe** : vérifiez `/etc/yobu.env`, puis `sudo systemctl restart yobu`.
- **images absentes après mise à jour** : `cp -n /opt/yobu/public/images/products/* /var/lib/yobu/images/products/` puis `sudo systemctl restart yobu`.
- **HTTPS non actif** : vérifiez le DNS puis `sudo certbot --nginx -d votre-domaine`.
- **Port 3001 exposé** : inutile, seul nginx (80/443) doit être ouvert dans la security list Oracle.
