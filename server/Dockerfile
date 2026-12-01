FROM node:20-alpine

WORKDIR /app

# Install dependencies required for native Node.js modules
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm ci --omit=dev

ENV NODE_ENV=production

# Copy project files
COPY . .

# Expose application port
EXPOSE 4000

# Start application
CMD ["node", "src/index.js"]
