# 🚀 Guide de Déploiement Railway - SoltyBet v2

## 📋 **Fichiers de Configuration Créés**

### 1. `Makefile.railway` - Commandes de Production

- Commandes spécifiques pour Railway
- Gestion des services en production
- Installation et build optimisés

### 2. `railway.toml` - Configuration Railway

- Configuration de déploiement
- Health checks
- Variables d'environnement

---

## 🎯 **Étapes de Déploiement**

### **Étape 1 : Préparation du Repository**

1. **Commiter les nouveaux fichiers :**

```bash
git add Makefile.railway railway.toml railway-deploy.md
git commit -m "Add Railway deployment configuration"
git push origin main
```

### **Étape 2 : Déploiement sur Railway**

1. **Aller sur [railway.app](https://railway.app)**
2. **Cliquer sur "New Project"**
3. **Sélectionner "Deploy from GitHub repo"**
4. **Choisir votre repository**
5. **Railway va détecter automatiquement la configuration**

### **Étape 3 : Configuration des Services**

Railway va créer **4 services séparés** :

#### **Service 1 : Backend**

```bash
# Variables d'environnement à configurer
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://... # Railway génère automatiquement
CORS_ORIGIN=https://your-app.railway.app
INTERNAL_TOKEN=your-secure-token
```

#### **Service 2 : Frontend**

```bash
# Variables d'environnement
NODE_ENV=production
NEXT_PUBLIC_API_URL=https://backend-production.railway.app
NEXT_PUBLIC_RPC_URL=https://api.mainnet-beta.solana.com
```

#### **Service 3 : Oracle**

```bash
# Variables d'environnement
NODE_ENV=production
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
BACKEND_API_URL=https://backend-production.railway.app
ORACLE_API_KEY=your-secure-token
```

#### **Service 4 : Scraper**

```bash
# Variables d'environnement
NODE_ENV=production
BACKEND_API_URL=https://backend-production.railway.app
SCRAPER_API_KEY=your-secure-token
TWITCH_TOKEN=your-twitch-token
```

---

## 🔧 **Commandes Railway Disponibles**

### **Commandes de Production :**

```bash
# Utiliser le Makefile Railway
make -f Makefile.railway help
make -f Makefile.railway run
make -f Makefile.railway run-backend
make -f Makefile.railway run-frontend
make -f Makefile.railway run-oracle
make -f Makefile.railway run-scraper
```

### **Commandes de Développement :**

```bash
# Utiliser le Makefile original
make help
make run
make run-backend
make run-frontend
```

---

## 📊 **URLs Temporaires Railway**

Railway génère automatiquement des URLs temporaires :

- **Backend** : `https://backend-production.railway.app`
- **Frontend** : `https://frontend-production.railway.app`
- **Oracle** : `https://oracle-production.railway.app`
- **Scraper** : `https://scraper-production.railway.app`

---

## ✅ **Checklist de Déploiement**

- [ ] Repository GitHub configuré
- [ ] Fichier `Makefile.railway` créé
- [ ] Fichier `railway.toml` créé
- [ ] Service Backend configuré
- [ ] Service Frontend configuré
- [ ] Service Oracle configuré
- [ ] Service Scraper configuré
- [ ] Variables d'environnement configurées
- [ ] Tests de déploiement effectués

---

## 🎯 **Avantages de cette Configuration**

1. **Séparation claire** : Makefile original pour dev, Makefile.railway pour prod
2. **Configuration optimisée** : Commandes spécifiques à Railway
3. **Health checks** : Monitoring automatique des services
4. **Variables d'environnement** : Configuration flexible
5. **Restart automatique** : Gestion des pannes

---

## 🚨 **Points d'Attention**

1. **Variables d'environnement** : Bien configurer toutes les variables
2. **Health checks** : Vérifier que les endpoints de santé fonctionnent
3. **Logs** : Surveiller les logs de déploiement
4. **Tests** : Tester chaque service individuellement

---

## 🔄 **Workflow de Déploiement**

1. **Développement** : `make run` (Makefile original)
2. **Test local** : `make -f Makefile.railway run`
3. **Déploiement** : Push sur GitHub → Railway déploie automatiquement
4. **Monitoring** : Vérifier les logs et health checks
