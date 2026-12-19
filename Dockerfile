# One Dockerfile, three stages (architecture.md §1.5, D-49):
#   build  — installs everything and builds the Next.js app
#   tools  — build + our scripts: used by the compose "setup" and "scheduler" services (migrate, seed, scans)
#   run    — the small production image: only the standalone server (the web app)

# Stage 1: install dependencies and build.
FROM node:26-alpine AS build
# Links published images to this repo, so GitHub Container Registry grants the repo's workflow write access.
LABEL org.opencontainers.image.source=https://github.com/SumanBR321/team-data-hub
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: tools — same files as build (scripts, db/migrations, tsx); run as a normal user.
FROM build AS tools
ENV NODE_ENV=production
USER node
CMD ["npm", "run", "scan:all"]

# Stage 3: small runtime image with only the standalone server. Last stage = the default target.
FROM node:26-alpine AS run
LABEL org.opencontainers.image.source=https://github.com/SumanBR321/team-data-hub
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
