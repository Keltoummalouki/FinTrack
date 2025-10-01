FROM node:20-alpine

# ✅ Installer des outils pour bcrypt et compilation native
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    && ln -sf python3 /usr/bin/python

WORKDIR /usr/src/app

# Copier les fichiers package
COPY package*.json ./ 

# ✅ CORRIGER : Installer TOUTES les dépendances (pas seulement production)
RUN npm install
# OU pour le développement spécifiquement :
# RUN npm ci

COPY . .

# ✅ Créer un utilisateur non-root pour la sécurité
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# ✅ Changer la propriété des fichiers
RUN chown -R nodejs:nodejs /usr/src/app

# ✅ Passer à l'utilisateur non-root
USER nodejs

EXPOSE 3000

# ✅ CORRIGER : Commande pour développement
CMD ["npm", "run", "dev"]