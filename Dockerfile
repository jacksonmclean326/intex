# fhss-synced-file

FROM node:lts AS builder
WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY tsconfig*.json angular.json ./
COPY public/ public/
COPY src/ src/

RUN npm run build


FROM node:lts
WORKDIR /app

ENV NODE_ENV=production

COPY drizzle/ drizzle/
COPY --from=builder /app/dist ./dist
COPY package.json package-lock.json ./

RUN npm ci --omit=dev

CMD npx drizzle-kit migrate && npm run start:prod
