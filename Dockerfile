# UNMUTE — voice-first examination & learning platform
# Single-stage image: keeps devDependencies so `drizzle-kit` is available at
# container start for the schema push (no migration files are shipped).
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# 1. Dependencies (with devDependencies, so drizzle-kit is present at runtime)
COPY package.json package-lock.json ./
RUN npm ci

# 2. Application source
COPY . .

# 3. Build. A placeholder .env satisfies the DB import guard at build time;
#    the real DATABASE_URL is supplied by docker-compose at runtime and always
#    takes precedence over values in .env files. No API key is required.
RUN printf 'DATABASE_URL=postgresql://build:build@localhost:5432/unmute\n' > .env \
  && npm run build \
  && rm .env

EXPOSE 3000

# Startup: schema push -> idempotent demo seed -> start server
CMD ["sh", "docker/entrypoint.sh"]
