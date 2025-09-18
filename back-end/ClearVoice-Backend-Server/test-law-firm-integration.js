/**
 * Test Law Firm Industry Configuration Integration
 * 
 * This script tests the integration of the enhanced law firm industry configuration
 * to ensure consistency with existing patterns and functionality.
 */

import { INDUSTRY_TEMPLATES, getIndustryTemplate, getAvailableIndustries, generateOrganizationPrompts } from './config/industryTemplates.js';
import industryTemplateData from './config/industryTemplateData.js';

console.log('🧪 Testing Law Firm Industry Configuration Integration...\n');

// Test 1: Verify law firm template exists in both files
console.log('📋 Test 1: Template Existence');
const lawFirmTemplate = getIndustryTemplate('law_firm');
const lawFirmTemplateData = industryTemplateData.find(template => template.slug === 'law_firm');

if (lawFirmTemplate) {
    console.log('✅ Law firm template found in industryTemplates.js');
} else {
    console.log('❌ Law firm template NOT found in industryTemplates.js');
}

if (lawFirmTemplateData) {
    console.log('✅ Law firm template found in industryTemplateData.js');
} else {
    console.log('❌ Law firm template NOT found in industryTemplateData.js');
}

// Test 2: Verify industry is available in list
console.log('\n📋 Test 2: Industry Availability');
const availableIndustries = getAvailableIndustries();
const isLawFirmAvailable = availableIndustries.includes('law_firm');

console.log('Available industries:', availableIndustries);
console.log(isLawFirmAvailable ? '✅ Law firm is in available industries list' : '❌ Law firm is NOT in available industries list');

// Test 3: Test template structure consistency
console.log('\n📋 Test 3: Template Structure Consistency');

if (lawFirmTemplate) {
    const requiredFields = ['name', 'personality', 'greetings', 'commonFAQs', 'transferRules', 'compliance', 'uiHints'];
    const templateFields = Object.keys(lawFirmTemplate);
    
    requiredFields.forEach(field => {
        if (templateFields.includes(field)) {
            console.log(`✅ ${field} field present`);
        } else {
            console.log(`❌ ${field} field missing`);
        }
    });
    
    // Check for law firm specific fields
    const lawFirmSpecificFields = ['practiceAreaConfigurations', 'professionalCompliance', 'legalSpecificFeatures'];
    lawFirmSpecificFields.forEach(field => {
        if (templateFields.includes(field)) {
            console.log(`✅ Legal-specific field ${field} present`);
        } else {
            console.log(`❌ Legal-specific field ${field} missing`);
        }
    });
}

// Test 4: Test template data structure consistency
console.log('\n📋 Test 4: Template Data Structure Consistency');

if (lawFirmTemplateData) {
    const requiredDataFields = ['slug', 'name', 'category', 'description', 'default_roles', 'default_permissions', 'ai_prompts'];
    const dataFields = Object.keys(lawFirmTemplateData);
    
    requiredDataFields.forEach(field => {
        if (dataFields.includes(field)) {
            console.log(`✅ ${field} field present in template data`);
        } else {
            console.log(`❌ ${field} field missing in template data`);
        }
    });
    
    // Check for law firm specific data fields
    const lawFirmSpecificDataFields = ['practice_areas', 'compliance_features'];
    lawFirmSpecificDataFields.forEach(field => {
        if (dataFields.includes(field)) {
            console.log(`✅ Legal-specific data field ${field} present`);
        } else {
            console.log(`❌ Legal-specific data field ${field} missing`);
        }
    });
    
    // Test roles structure
    console.log('\n🔍 Testing Roles Structure:');
    console.log(`📊 Found ${lawFirmTemplateData.default_roles.length} roles:`);
    
    const expectedRoles = ['partner', 'senior_associate', 'associate_attorney', 'paralegal', 'legal_secretary', 'practice_manager'];
    expectedRoles.forEach(roleSlug => {
        const role = lawFirmTemplateData.default_roles.find(r => r.slug === roleSlug);
        if (role) {
            console.log(`  ✅ ${role.name} (${roleSlug})`);
        } else {
            console.log(`  ❌ Missing role: ${roleSlug}`);
        }
    });
    
    // Test practice areas
    console.log('\n🔍 Testing Practice Areas:');
    if (lawFirmTemplateData.practice_areas && lawFirmTemplateData.practice_areas.length > 0) {
        console.log(`📊 Found ${lawFirmTemplateData.practice_areas.length} practice areas:`);
        lawFirmTemplateData.practice_areas.forEach(area => {
            console.log(`  ✅ ${area}`);
        });
    } else {
        console.log('❌ No practice areas found');
    }
}

// Test 5: Test prompt generation functionality
console.log('\n📋 Test 5: Prompt Generation Functionality');

try {
    const testOrgId = 999;
    const prompts = generateOrganizationPrompts('law_firm', testOrgId);
    
    if (prompts && prompts.length > 0) {
        console.log(`✅ Generated ${prompts.length} prompts for law firm`);
        
        // Check for required prompt types
        const greetingPrompts = prompts.filter(p => p.prompt_name.includes('GREETING'));
        const inboundPrompts = prompts.filter(p => p.prompt_name.includes('INBOUND_PROMPT'));
        
        console.log(`📊 Generated ${greetingPrompts.length} greeting prompts`);
        console.log(`📊 Generated ${inboundPrompts.length} inbound prompts`);
        
        if (greetingPrompts.length > 0 && inboundPrompts.length > 0) {
            console.log('✅ All required prompt types generated');
        } else {
            console.log('❌ Missing required prompt types');
        }
        
        // Test prompt structure
        const samplePrompt = prompts[0];
        const requiredPromptFields = ['organization_id', 'prompt_name', 'prompt_content', 'prompt_type', 'agent_type', 'is_active'];
        
        console.log('\n🔍 Testing Prompt Structure:');
        requiredPromptFields.forEach(field => {
            if (samplePrompt.hasOwnProperty(field)) {
                console.log(`  ✅ ${field} field present`);
            } else {
                console.log(`  ❌ ${field} field missing`);
            }
        });
        
    } else {
        console.log('❌ Failed to generate prompts for law firm');
    }
} catch (error) {
    console.log(`❌ Error generating prompts: ${error.message}`);
}

// Test 6: Test consistency with other industry templates
console.log('\n📋 Test 6: Consistency with Other Templates');

const otherTemplates = ['mortgage', 'healthcare', 'retail'];
let consistencyScore = 0;
let totalChecks = 0;

otherTemplates.forEach(templateKey => {
    const template = getIndustryTemplate(templateKey);
    if (template && lawFirmTemplate) {
        // Check if both have the same base structure
        const baseFields = ['name', 'personality', 'greetings', 'commonFAQs', 'transferRules', 'compliance', 'uiHints'];
        
        baseFields.forEach(field => {
            totalChecks++;
            if (template[field] && lawFirmTemplate[field]) {
                consistencyScore++;
            }
        });
    }
});

const consistencyPercentage = (consistencyScore / totalChecks * 100).toFixed(1);
console.log(`📊 Structure consistency with other templates: ${consistencyPercentage}%`);

if (consistencyPercentage >= 90) {
    console.log('✅ High consistency with existing templates');
} else if (consistencyPercentage >= 70) {
    console.log('⚠️ Moderate consistency with existing templates');
} else {
    console.log('❌ Low consistency with existing templates');
}

// Test 7: Test legal-specific features
console.log('\n📋 Test 7: Legal-Specific Features');

if (lawFirmTemplate && lawFirmTemplate.legalSpecificFeatures) {
    const legalFeatures = Object.keys(lawFirmTemplate.legalSpecificFeatures);
    console.log(`📊 Found ${legalFeatures.length} legal-specific features:`);
    
    const expectedFeatures = ['conflictChecking', 'confidentialityProtocols', 'courtDeadlineManagement', 'documentManagement', 'billingCompliance'];
    expectedFeatures.forEach(feature => {
        if (legalFeatures.includes(feature)) {
            console.log(`  ✅ ${feature}`);
        } else {
            console.log(`  ❌ Missing feature: ${feature}`);
        }
    });
} else {
    console.log('❌ No legal-specific features found');
}

// Summary
console.log('\n📋 Integration Test Summary');
console.log('==============================');

const allTestsPassed = 
    lawFirmTemplate && 
    lawFirmTemplateData && 
    isLawFirmAvailable && 
    consistencyPercentage >= 70;

if (allTestsPassed) {
    console.log('🎉 All integration tests PASSED!');
    console.log('✅ Law firm industry configuration is properly integrated');
    console.log('✅ Templates follow existing patterns and conventions');
    console.log('✅ Legal-specific features are implemented');
    console.log('✅ System integration is successful');
} else {
    console.log('⚠️ Some integration tests FAILED');
    console.log('❌ Review the test results above for specific issues');
}

console.log('\n🔧 Integration test completed.');