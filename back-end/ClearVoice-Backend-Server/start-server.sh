#!/bin/bash

# Helper script to start the server with the enhanced transfer queue system

echo "=== Starting Server with Enhanced Transfer Queue System ==="
echo ""

# Install dependencies if needed
if ! [ -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

# Start the server
echo "Starting server..."
node index.js

echo ""
echo "=== Server stopped ===" 