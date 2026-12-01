FROM node:26-bookworm

WORKDIR /workspaces/intex

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    && rm -rf /var/lib/apt/lists/*

USER node
