#!/bin/bash

# Helper script to run the transfer queue test

echo "=== Running Multiple Transfer Queue Test ==="
echo "Make sure the server is running in another terminal (npm start)"
echo ""

# Install dependencies if needed
if ! [ -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

# Run the test
echo "Starting tests..."
node test-transfer-queue.js

echo ""
echo "=== Test Complete ===" 