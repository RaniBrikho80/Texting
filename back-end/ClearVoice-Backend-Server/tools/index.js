// Main tools index - organizes all development tools by category
// This provides a centralized entry point for all development tools

module.exports = {
  analysis: require('./analysis'),
  debug: require('./debug'),
  setup: require('./setup')
};

// Helper function to list all available tools
module.exports.listAllTools = function() {
  const tools = {
    analysis: Object.keys(this.analysis),
    debug: Object.keys(this.debug),
    setup: Object.keys(this.setup)
  };
  
  console.log('Available Development Tools:');
  console.log('==========================');
  
  Object.keys(tools).forEach(category => {
    console.log(`\n${category.toUpperCase()}:`);
    tools[category].forEach(tool => {
      console.log(`  - ${tool}`);
    });
  });
  
  return tools;
};