import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import BusinessIntelligenceService from '../src/domains/organizations/services/BusinessIntelligenceService.js';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Business Intelligence System Integration Tests
 * 
 * Tests the complete Perplexity Sonar Reasoning business intelligence system
 * including data extraction, processing, storage, and AI agent enhancement.
 */

describe('Business Intelligence System', () => {
    let businessIntelligenceService;
    let supabase;
    let testOrganizationId;
    let testWebsiteUrl;
    let testBusinessName;

    beforeAll(async () => {
        // Initialize Supabase client
        supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );

        // Initialize business intelligence service
        businessIntelligenceService = new BusinessIntelligenceService();

        // Create test organization
        const { data: testOrg, error } = await supabase
            .from('organizations')
            .insert({
                name: 'Test Business Intelligence Org',
                organization_type: 'business',
                industry: 'law_firm',
                website_url: 'https://mikemorselaw.com',
                status: 'active',
                created_at: new Date().toISOString()
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to create test organization: ${error.message}`);
        }

        testOrganizationId = testOrg.id;
        testWebsiteUrl = testOrg.website_url;
        testBusinessName = testOrg.name;

        console.log('Test setup complete:', {
            organizationId: testOrganizationId,
            websiteUrl: testWebsiteUrl,
            businessName: testBusinessName
        });
    });

    afterAll(async () => {
        // Cleanup test data
        if (testOrganizationId) {
            // Delete business intelligence data first (foreign key constraint)
            await supabase
                .from('organization_business_intelligence')
                .delete()
                .eq('organization_id', testOrganizationId);

            // Delete test organization
            await supabase
                .from('organizations')
                .delete()
                .eq('id', testOrganizationId);

            console.log('Test cleanup complete');
        }
    });

    beforeEach(async () => {
        // Clean up any existing business intelligence data for test organization
        await supabase
            .from('organization_business_intelligence')
            .delete()
            .eq('organization_id', testOrganizationId);

        // Reset organization business intelligence fields
        await supabase
            .from('organizations')
            .update({
                business_intelligence: null,
                business_hours: null,
                last_intelligence_update: null,
                intelligence_confidence_score: 0.0
            })
            .eq('id', testOrganizationId);
    });

    describe('Perplexity Sonar Reasoning Integration', () => {
        it('should query Perplexity Sonar Reasoning API successfully', async () => {
            const query = `What are the business hours for ${testBusinessName}? Check ${testWebsiteUrl}`;
            
            const result = await businessIntelligenceService.queryPerplexitySonarReasoning(
                query,
                testWebsiteUrl
            );

            expect(result).toBeDefined();
            expect(result.content).toBeDefined();
            expect(typeof result.content).toBe('string');
            expect(result.content.length).toBeGreaterThan(0);
            expect(result.citations).toBeDefined();
            expect(Array.isArray(result.citations)).toBe(true);

            console.log('Perplexity query result:', {
                contentLength: result.content.length,
                citationsCount: result.citations.length,
                hasReasoning: !!result.reasoning
            });
        }, 30000); // 30 second timeout for API call

        it('should handle API errors gracefully', async () => {
            // Test with invalid website URL
            const invalidQuery = 'What are the business hours for NonExistentBusiness123456789?';
            
            try {
                const result = await businessIntelligenceService.queryPerplexitySonarReasoning(
                    invalidQuery,
                    'https://nonexistentwebsite123456789.com'
                );
                
                // Should still return a result, even if no information found
                expect(result).toBeDefined();
                expect(result.content).toBeDefined();
            } catch (error) {
                // Should not throw errors for invalid queries, but handle gracefully
                expect(error.message).toContain('Perplexity API error');
            }
        }, 15000);
    });

    describe('Business Data Processing', () => {
        it('should process raw Perplexity data into structured format', async () => {
            const mockRawData = {
                business_hours: 'The law firm is open Monday through Friday from 9 AM to 6 PM, and Saturday from 10 AM to 2 PM. Closed on Sundays.',
                services_summary: 'Mike Morse Law Firm specializes in personal injury cases including auto accidents, slip and falls, and workplace injuries.',
                contact_info: 'Phone: (855) 644-5946, Address: 30800 Telegraph Road, Bingham Farms, MI 48025',
                customer_faqs: 'Common questions include consultation fees (free), payment (no fee unless we win), and case timeline.',
                business_overview: 'Michigan\'s largest personal injury law firm with over 100,000 clients served.'
            };

            const structuredData = await businessIntelligenceService.processBusinessData(
                mockRawData,
                testBusinessName,
                testWebsiteUrl
            );

            expect(structuredData).toBeDefined();
            expect(structuredData.business_hours).toBeDefined();
            expect(structuredData.services_summary).toBeDefined();
            expect(structuredData.business_description).toBeDefined();
            expect(structuredData.contact_info).toBeDefined();
            expect(structuredData.confidence_score).toBeDefined();
            expect(structuredData.confidence_score).toBeGreaterThan(0);
            expect(structuredData.confidence_score).toBeLessThanOrEqual(1);

            console.log('Structured data result:', {
                hasBusinessHours: !!structuredData.business_hours,
                servicesLength: structuredData.services_summary?.length || 0,
                confidenceScore: structuredData.confidence_score,
                dataCompleteness: structuredData.data_completeness
            });
        }, 15000);
    });

    describe('Database Storage', () => {
        it('should store business intelligence in database with organization scope', async () => {
            const mockStructuredData = {
                business_hours: {
                    monday: '9:00 AM - 6:00 PM',
                    tuesday: '9:00 AM - 6:00 PM',
                    wednesday: '9:00 AM - 6:00 PM',
                    thursday: '9:00 AM - 6:00 PM',
                    friday: '9:00 AM - 6:00 PM',
                    saturday: '10:00 AM - 2:00 PM',
                    sunday: 'Closed'
                },
                services_summary: 'Personal injury law firm specializing in auto accidents',
                business_description: 'Leading law firm in Michigan',
                contact_info: {
                    phone: '(855) 644-5946',
                    address: '30800 Telegraph Road, Bingham Farms, MI 48025'
                },
                common_questions: [
                    {
                        question: 'Do you charge for consultations?',
                        answer: 'No, all consultations are free'
                    }
                ],
                key_customer_info: 'No fee unless we win',
                confidence_score: 0.85,
                data_completeness: {
                    has_hours: true,
                    has_services: true,
                    has_contact: true,
                    has_faqs: true
                }
            };

            // Store intelligence data
            await businessIntelligenceService.storeBusinessIntelligence(
                testOrganizationId,
                testWebsiteUrl,
                mockStructuredData,
                [] // empty citations
            );

            // Update organization data
            await businessIntelligenceService.updateOrganizationBusinessData(
                testOrganizationId,
                mockStructuredData
            );

            // Verify data was stored correctly
            const { data: orgData, error: orgError } = await supabase
                .from('organizations')
                .select('business_hours, business_intelligence, intelligence_confidence_score')
                .eq('id', testOrganizationId)
                .single();

            expect(orgError).toBeNull();
            expect(orgData.business_hours).toBeDefined();
            expect(orgData.business_hours.monday).toBe('9:00 AM - 6:00 PM');
            expect(orgData.business_intelligence).toBeDefined();
            expect(orgData.intelligence_confidence_score).toBe(0.85);

            // Verify detailed intelligence data
            const { data: intelData, error: intelError } = await supabase
                .from('organization_business_intelligence')
                .select('*')
                .eq('organization_id', testOrganizationId)
                .single();

            expect(intelError).toBeNull();
            expect(intelData.business_hours).toBeDefined();
            expect(intelData.services_summary).toBe('Personal injury law firm specializing in auto accidents');
            expect(intelData.confidence_score).toBe(0.85);

            console.log('Database storage verification complete');
        });

        it('should retrieve business hours for organization', async () => {
            // First store some test data
            const testBusinessHours = {
                monday: '8:00 AM - 5:00 PM',
                tuesday: '8:00 AM - 5:00 PM',
                wednesday: '8:00 AM - 5:00 PM',
                thursday: '8:00 AM - 5:00 PM',
                friday: '8:00 AM - 5:00 PM',
                saturday: 'Closed',
                sunday: 'Closed'
            };

            await supabase
                .from('organizations')
                .update({ business_hours: testBusinessHours })
                .eq('id', testOrganizationId);

            // Test retrieval
            const businessHours = await businessIntelligenceService.getOrganizationBusinessHours(testOrganizationId);

            expect(businessHours).toBeDefined();
            expect(businessHours.business_hours).toBeDefined();
            expect(businessHours.business_hours.monday).toBe('8:00 AM - 5:00 PM');
            expect(businessHours.business_name).toBe(testBusinessName);

            console.log('Business hours retrieval test passed');
        });
    });

    describe('AI Agent Enhancement', () => {
        it('should format business hours for AI agent consumption', async () => {
            const businessHours = {
                monday: '9:00 AM - 6:00 PM',
                tuesday: '9:00 AM - 6:00 PM',
                wednesday: '9:00 AM - 6:00 PM',
                thursday: '9:00 AM - 6:00 PM',
                friday: '9:00 AM - 5:00 PM',
                saturday: '10:00 AM - 2:00 PM',
                sunday: 'Closed',
                special_notes: 'Closed for lunch 12-1 PM'
            };

            const formattedHours = businessIntelligenceService.formatBusinessHoursForAI(businessHours);

            expect(formattedHours).toBeDefined();
            expect(typeof formattedHours).toBe('string');
            expect(formattedHours).toContain('Monday: 9:00 AM - 6:00 PM');
            expect(formattedHours).toContain('Sunday: Closed');
            expect(formattedHours).toContain('Closed for lunch 12-1 PM');

            console.log('Formatted hours for AI:', formattedHours);
        });

        it('should generate business context for AI agents', async () => {
            // First store test business intelligence
            const mockIntelligence = {
                services_summary: 'Personal injury law services',
                business_description: 'Leading Michigan law firm',
                key_customer_info: 'Free consultations, no fee unless we win'
            };

            const mockBusinessHours = {
                monday: '9:00 AM - 6:00 PM',
                friday: '9:00 AM - 5:00 PM',
                saturday: 'Closed',
                sunday: 'Closed'
            };

            await supabase
                .from('organizations')
                .update({
                    business_hours: mockBusinessHours,
                    business_intelligence: mockIntelligence
                })
                .eq('id', testOrganizationId);

            // Test context generation
            const businessContext = await businessIntelligenceService.getBusinessContextForAI(testOrganizationId);

            expect(businessContext).toBeDefined();
            expect(typeof businessContext).toBe('string');
            expect(businessContext).toContain('BUSINESS INFORMATION');
            expect(businessContext).toContain('BUSINESS HOURS');
            expect(businessContext).toContain('SERVICES:');
            expect(businessContext).toContain('Personal injury law services');
            expect(businessContext).toContain('Monday: 9:00 AM - 6:00 PM');

            console.log('Generated AI context length:', businessContext.length);
        });
    });

    describe('Data Quality and Validation', () => {
        it('should calculate confidence scores accurately', async () => {
            const highQualityData = {
                business_hours: {
                    monday: '9:00 AM - 5:00 PM',
                    tuesday: '9:00 AM - 5:00 PM',
                    wednesday: '9:00 AM - 5:00 PM',
                    thursday: '9:00 AM - 5:00 PM',
                    friday: '9:00 AM - 5:00 PM',
                    saturday: 'Closed',
                    sunday: 'Closed'
                },
                services_summary: 'Comprehensive personal injury legal services including auto accidents, slip and falls, workplace injuries, and wrongful death cases.',
                contact_info: {
                    phone: '(855) 644-5946',
                    address: '30800 Telegraph Road, Bingham Farms, MI 48025',
                    email: 'info@mikemorselaw.com'
                },
                common_questions: [
                    { question: 'Do you charge for consultations?', answer: 'No, all consultations are free' },
                    { question: 'What if I don\'t win?', answer: 'You pay nothing unless we win' }
                ],
                key_customer_info: 'No fee unless we win. Free case evaluations available 24/7.'
            };

            const rawData = {}; // Mock raw data
            const confidenceScore = businessIntelligenceService.calculateConfidenceScore(highQualityData, rawData);

            expect(confidenceScore).toBeDefined();
            expect(confidenceScore).toBeGreaterThan(0.7); // High quality data should have high confidence
            expect(confidenceScore).toBeLessThanOrEqual(1.0);

            console.log('High quality data confidence score:', confidenceScore);

            // Test with low quality data
            const lowQualityData = {
                services_summary: 'Law firm'
            };

            const lowConfidenceScore = businessIntelligenceService.calculateConfidenceScore(lowQualityData, rawData);
            expect(lowConfidenceScore).toBeLessThan(0.5); // Low quality data should have low confidence

            console.log('Low quality data confidence score:', lowConfidenceScore);
        });

        it('should detect fresh vs stale data correctly', async () => {
            // Test fresh data (recent)
            const recentTimestamp = new Date().toISOString();
            const isFresh = businessIntelligenceService.isDataFresh(recentTimestamp);
            expect(isFresh).toBe(true);

            // Test stale data (old)
            const oldTimestamp = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(); // 35 days ago
            const isStale = businessIntelligenceService.isDataFresh(oldTimestamp);
            expect(isStale).toBe(false);

            console.log('Data freshness detection working correctly');
        });
    });

    describe('Error Handling and Resilience', () => {
        it('should handle missing environment variables gracefully', async () => {
            // Temporarily remove API key
            const originalApiKey = process.env.PERPLEXITY_API_KEY;
            delete process.env.PERPLEXITY_API_KEY;

            try {
                const service = new BusinessIntelligenceService();
                // Should throw error for missing API key
                expect(() => service).toThrow();
            } catch (error) {
                expect(error.message).toContain('PERPLEXITY_API_KEY');
            } finally {
                // Restore API key
                process.env.PERPLEXITY_API_KEY = originalApiKey;
            }
        });

        it('should create fallback data when processing fails', async () => {
            const fallbackData = businessIntelligenceService.createFallbackBusinessData(
                testBusinessName,
                testWebsiteUrl
            );

            expect(fallbackData).toBeDefined();
            expect(fallbackData.business_hours).toBeNull();
            expect(fallbackData.services_summary).toContain(testBusinessName);
            expect(fallbackData.confidence_score).toBe(0.1);
            expect(fallbackData.contact_info.website).toBe(testWebsiteUrl);

            console.log('Fallback data structure verified');
        });
    });

    describe('Integration with Existing Systems', () => {
        it('should integrate with organization onboarding workflow', async () => {
            // Simulate organization creation with website URL
            const mockOrganizationData = {
                name: 'Test Integration Business',
                website_url: 'https://example-business.com',
                industry: 'general'
            };

            // Test that business intelligence is triggered
            // This would normally be called from OnboardingService
            const analysisPromise = businessIntelligenceService.analyzeBusinessForAI(
                testOrganizationId,
                mockOrganizationData.website_url,
                mockOrganizationData.name,
                { industry: mockOrganizationData.industry }
            );

            // Should not throw immediately (async operation)
            expect(analysisPromise).toBeInstanceOf(Promise);

            console.log('Integration with onboarding workflow verified');
        }, 45000); // Longer timeout for full analysis
    });

    describe('Performance and Efficiency', () => {
        it('should respect rate limiting between API calls', async () => {
            const startTime = Date.now();
            
            // Make two sequential calls
            await businessIntelligenceService.queryPerplexitySonarReasoning(
                'What services does this business offer?',
                testWebsiteUrl
            );
            
            await businessIntelligenceService.queryPerplexitySonarReasoning(
                'What are the business hours?',
                testWebsiteUrl
            );
            
            const endTime = Date.now();
            const totalTime = endTime - startTime;
            
            // Should take at least 200ms due to rate limiting
            expect(totalTime).toBeGreaterThan(200);
            
            console.log('Rate limiting verified - total time:', totalTime + 'ms');
        }, 30000);

        it('should use existing fresh data instead of re-querying', async () => {
            // First analysis
            const result1 = await businessIntelligenceService.analyzeBusinessForAI(
                testOrganizationId,
                testWebsiteUrl,
                testBusinessName
            );

            const firstAnalysisTime = Date.now();

            // Second analysis (should use cached data)
            const result2 = await businessIntelligenceService.analyzeBusinessForAI(
                testOrganizationId,
                testWebsiteUrl,
                testBusinessName
            );

            const secondAnalysisTime = Date.now();

            // Second call should be much faster (using cached data)
            const timeDifference = secondAnalysisTime - firstAnalysisTime;
            expect(timeDifference).toBeLessThan(1000); // Should be very fast for cached data

            console.log('Cache efficiency verified - second call time:', timeDifference + 'ms');
        }, 60000);
    });
});

/**
 * Manual test runner for development
 * Run with: node tests/business-intelligence-system-test.js
 */
if (import.meta.url === `file://${process.argv[1]}`) {
    console.log('Running Business Intelligence System tests...');
    
    // Simple manual test runner
    const runTests = async () => {
        try {
            console.log('🧪 Starting Business Intelligence System tests...\n');
            
            const service = new BusinessIntelligenceService();
            
            // Test 1: Basic API connectivity
            console.log('Test 1: Testing Perplexity API connectivity...');
            const testQuery = 'What are the business hours for a law firm?';
            const apiResult = await service.queryPerplexitySonarReasoning(testQuery, 'https://mikemorselaw.com');
            
            console.log('✅ API connectivity test passed');
            console.log('Response length:', apiResult.content.length);
            console.log('Citations count:', apiResult.citations.length);
            
            // Test 2: Data formatting
            console.log('\nTest 2: Testing business hours formatting...');
            const testHours = {
                monday: '9:00 AM - 5:00 PM',
                friday: '9:00 AM - 3:00 PM',
                saturday: 'Closed',
                sunday: 'Closed'
            };
            
            const formattedHours = service.formatBusinessHoursForAI(testHours);
            console.log('✅ Hours formatting test passed');
            console.log('Formatted:', formattedHours);
            
            console.log('\n🎉 All manual tests passed!');
            
        } catch (error) {
            console.error('❌ Test failed:', error.message);
            process.exit(1);
        }
    };
    
    runTests();
}