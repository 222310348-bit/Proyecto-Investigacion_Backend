# Imagen de la API del Portal de Investigación ITSL
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Primero solo los manifiestos: si no cambian, Docker reutiliza la capa de dependencias
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

USER node
EXPOSE 3000

# Node directo (sin npm) para que el contenedor reciba bien la señal de apagado
CMD ["node", "src/server.js"]
