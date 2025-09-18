// Debug tools for troubleshooting system issues, performance problems, and errors
// This directory contains tools for debugging campaign issues, call problems, and system diagnostics

const fs = require('fs');
const path = require('path');

// Dynamically export all debug tools in this directory
const tools = {};
const files = fs.readdirSync(__dirname).filter(file => 
  file.endsWith('.js') && file !== 'index.js'
);

files.forEach(file => {
  const toolName = path.basename(file, '.js');
  try {
    tools[toolName] = require(`./${file}`);
  } catch (error) {
    console.warn(`Warning: Could not load debug tool ${file}:`, error.message);
  }
});

module.exports = tools;