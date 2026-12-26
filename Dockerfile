FROM node:24-slim AS build
WORKDIR /game
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:online

FROM node:24-slim
ENV NODE_ENV=production PORT=8080 GAME_DIR=/game/dist SAVES_DIR=/data/saves
WORKDIR /game
COPY --from=build /game/dist dist
COPY --from=build /game/dist-server dist-server
EXPOSE 8080
CMD ["node", "dist-server/server.mjs"]
