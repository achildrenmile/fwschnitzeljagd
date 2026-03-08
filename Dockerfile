# Stage 1: Build frontend
FROM node:20-alpine AS builder

WORKDIR /app

# Install root dependencies
COPY package.json ./
RUN npm install --production=false

# Install client dependencies and build
COPY client/package.json client/
RUN cd client && npm install

COPY client/ client/
RUN cd client && npm run build

# Stage 2: Production
FROM node:20-alpine

WORKDIR /app

# Install production dependencies
COPY package.json ./
RUN npm install --production

# Copy server
COPY server/ server/

# Copy built frontend
COPY --from=builder /app/client/dist client/dist

# Create data directory
RUN mkdir -p data

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "server/index.js"]
