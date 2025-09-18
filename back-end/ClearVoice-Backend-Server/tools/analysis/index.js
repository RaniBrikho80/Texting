// Analysis tools for campaign data, call success metrics, and performance analysis
// This directory contains tools for analyzing campaign performance and system metrics

const fs = require('fs');
const path = require('path');

// Dynamically export all analysis tools in this directory
const tools = {};
const files = fs.readdirSync(__dirname).filter(file => 
  file.endsWith('.js') && file !== 'index.js'
);

files.forEach(file => {
  const toolName = path.basename(file, '.js');
  try {
    tools[toolName] = require(`./${file}`);
  } catch (error) {
    console.warn(`Warning: Could not load analysis tool ${file}:`, error.message);
  }
});

module.exports = tools;