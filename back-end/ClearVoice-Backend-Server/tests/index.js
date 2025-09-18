// Test files for system validation, integration testing, and functionality verification
// This directory contains all test scripts for various system components

const fs = require('fs');
const path = require('path');

// Dynamically export all test files in this directory
const tests = {};
const files = fs.readdirSync(__dirname).filter(file => 
  file.endsWith('.js') && file !== 'index.js'
);

files.forEach(file => {
  const testName = path.basename(file, '.js');
  try {
    tests[testName] = require(`./${file}`);
  } catch (error) {
    console.warn(`Warning: Could not load test ${file}:`, error.message);
  }
});

module.exports = tests;