// Setup tools for system configuration, initialization, and deployment
// This directory contains tools for setting up services, creating configurations, and fixing system issues

const fs = require('fs');
const path = require('path');

// Dynamically export all setup tools in this directory
const tools = {};
const files = fs.readdirSync(__dirname).filter(file => 
  file.endsWith('.js') && file !== 'index.js'
);

files.forEach(file => {
  const toolName = path.basename(file, '.js');
  try {
    tools[toolName] = require(`./${file}`);
  } catch (error) {
    console.warn(`Warning: Could not load setup tool ${file}:`, error.message);
  }
});

module.exports = tools;