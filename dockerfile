FROM node:20-alpine

# Installer des outils pour bcrypt et compilation native
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    && ln -sf python3 /usr/bin/python

WORKDIR /usr/src/app

# Copier les fichiers package en premier pour cache Docker
COPY package*.json ./ 

# Installer toutes les dépendances (y compris devDependencies pour nodemon)
RUN npm install

# Créer un utilisateur non-root pour la sécurité
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Donner les permissions au dossier
RUN chown -R nodejs:nodejs /usr/src/app

# Passer à l'utilisateur non-root
USER nodejs

EXPOSE 3000

# Commande par défaut pour le développement avec nodemon
CMD ["npm", "run", "dev"]