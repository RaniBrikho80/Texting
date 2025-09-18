# Use Node 20 as the base image
FROM node:20-alpine

# Install pnpm
RUN npm install -g pnpm

# Set working directory
WORKDIR /app

# Copy package files and lockfile
COPY package.json pnpm-lock.yaml ./

# Install dependencies using pnpm
RUN pnpm install

# Copy application code
COPY . .

# Expose the port the app runs on
EXPOSE 6000

# Start the application with pnpm
CMD ["pnpm", "start"]