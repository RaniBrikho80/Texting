import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';

config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

async function seedLendALoanData() {
    console.log('🌱 Starting Lend-A-Loan mock data seeding...\n');

    try {
        // 1. Find or create Lend-A-Loan organization
        let { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('id, name')
            .ilike('name', '%lend%loan%')
            .single();

        if (orgError || !org) {
            console.error('❌ Lend-A-Loan organization not found. Please create it first via the admin panel.');
            console.error('   Organization name should contain "Lend" and "Loan"');
            process.exit(1);
        }

        console.log(`✅ Found organization: ${org.name} (${org.id})\n`);
        const orgId = org.id;

        // 2. Get or create a phone number (DID) for texting
        let { data: dids } = await supabase
            .from('dids')
            .select('*')
            .eq('organization_id', orgId)
            .limit(1);

        const did = dids && dids.length > 0 ? dids[0] : null;
        
        if (!did) {
            console.log('⚠️  No DID found for organization. Conversations will use mock phone number.');
        } else {
            console.log(`✅ Using DID: ${did.phone_number}\n`);
        }

        //  3. Get or create voice campaign
        let { data: campaigns } = await supabase
            .from('campaigns')
            .select('*')
            .eq('organization_id', orgId)
            .limit(1);

        const voiceCampaign = campaigns && campaigns.length > 0 ? campaigns[0] : null;
        
        if (voiceCampaign) {
            console.log(`✅ Using campaign: ${voiceCampaign.name} (${voiceCampaign.id})\n`);
        } else {
            console.log('⚠️  No voice campaign found. Will create conversations without campaign link.\n');
        }

        // 4. Get A2P registration (required for drip campaigns)
        let { data: a2pReg } = await supabase
            .from('texting_a2p_registrations')
            .select('*')
            .eq('organization_id', orgId)
            .single();

        if (!a2pReg) {
            console.log('Creating mock A2P registration...');
            const { data: newA2p, error: a2pError } = await supabase
                .from('texting_a2p_registrations')
                .insert({
                    organization_id: orgId,
                    trust_hub_business_name: 'Lend-A-Loan Inc.',
                    trust_hub_ein: '12-3456789',
                    trust_hub_brand_status: 'twilio-approved',
                    campaign_use_case: 'Marketing and promotional messages for mortgage services',
                    messaging_service_sid: 'MG' + Math.random().toString(36).substring(2, 34),
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (a2pError) {
                console.log('⚠️  Could not create A2P registration:', a2pError.message);
            } else {
                a2pReg = newA2p;
                console.log(`✅ A2P Registration created\n`);
            }
        } else {
            console.log(`✅ Found A2P registration\n`);
        }

        // 5. Create drip campaign
        console.log('Creating drip campaign...');
        const { data: dripCampaign, error: dripError } = await supabase
            .from('texting_drip_campaigns')
            .insert({
                organization_id: orgId,
                name: 'New Lead Nurture Sequence',
                description: 'Welcome sequence for new mortgage leads',
                industry_persona: 'mortgage',
                entry_point: 'standalone',
                status: 'approved',
                messaging_service_sid: a2pReg?.messaging_service_sid || 'MG123',
                created_at: new Date().toISOString()
            })
            .select()
            .single();

        if (dripError) {
            console.log('⚠️  Could not create drip campaign:', dripError.message);
        } else {
            console.log(`✅ Drip campaign: ${dripCampaign.name} (${dripCampaign.id})\n`);

            // Create drip steps using correct column names
            const steps = [
                {
                    drip_campaign_id: dripCampaign.id,
                    step_order: 1,
                    message_template: "Hi {lead_name}! Thanks for your interest in refinancing. I'm here to help you save money on your mortgage. When's a good time to chat?",
                    delay_minutes: 0,
                    send_only_if_no_reply: false
                },
                {
                    drip_campaign_id: dripCampaign.id,
                    step_order: 2,
                    message_template: "Just following up! Current rates are at historic lows. We've helped homeowners save an average of $400/month. Would you like a free quote?",
                    delay_minutes: 1440,
                    send_only_if_no_reply: true
                },
                {
                    drip_campaign_id: dripCampaign.id,
                    step_order: 3,
                    message_template: "Last chance! Our special rate locks expire Friday. Reply YES to lock in your rate or STOP to unsubscribe.",
                    delay_minutes: 2880,
                    send_only_if_no_reply: true
                }
            ];

            const { error: stepsError } = await supabase
                .from('texting_drip_steps')
                .insert(steps);

            if (stepsError) {
                console.log('⚠️  Could not create drip steps:', stepsError.message);
            } else {
                console.log(`✅ Created ${steps.length} drip steps\n`);
            }
        }

        // 6. Create leads with conversations
        console.log('Creating leads and conversations...\n');

        const leadScenarios = [
            {
                name: 'Michael Rodriguez',
                phone: '+15551234001',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Michael! This is Sarah from Lend-A-Loan. I saw you called about refinancing. Current rates are at 6.5% - would you like a free quote?", created_at: new Date(Date.now() - 3600000 * 24).toISOString() },
                    { direction: 'inbound', body: "Yes I'm interested! What do you need from me?", created_at: new Date(Date.now() - 3600000 * 23).toISOString() },
                    { direction: 'outbound', body: "Great! I'll need your current loan balance and home value. Do you have those handy?", created_at: new Date(Date.now() - 3600000 * 22).toISOString() },
                    { direction: 'inbound', body: "Balance is $285k, home worth about $450k", created_at: new Date(Date.now() - 3600000 * 21).toISOString() }
                ]
            },
            {
                name: 'Jennifer Chen',
                phone: '+15551234002',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Jennifer! Thanks for your interest in refinancing. I'm here to help you save money on your mortgage. When's a good time to chat?", created_at: new Date(Date.now() - 3600000 * 12).toISOString() },
                    { direction: 'inbound', body: "Can you call me tomorrow around 2pm?", created_at: new Date(Date.now() - 3600000 * 10).toISOString() }
                ]
            },
            {
                name: 'David Thompson',
                phone: '+15551234003',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'NOT_INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi David, this is Lend-A-Loan. I left you a voicemail about lowering your mortgage payment. Are you interested in refinancing?", created_at: new Date(Date.now() - 3600000 * 8).toISOString() },
                    { direction: 'inbound', body: "Not interested, just refinanced last year", created_at: new Date(Date.now() - 3600000 * 7).toISOString() }
                ]
            },
            {
                name: 'Sarah Martinez',
                phone: '+15551234004',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'UNKNOWN',
                messages: [
                    { direction: 'outbound', body: "Hi Sarah! Current rates are at historic lows. We've helped homeowners save an average of $400/month. Would you like a free quote?", created_at: new Date(Date.now() - 3600000 * 48).toISOString() }
                ]
            },
            {
                name: 'Robert Williams',
                phone: '+15551234005',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Robert! Thanks for picking up earlier. As discussed, I can get you a quote for 6.25% on a 30-year fixed. Sound good?", created_at: new Date(Date.now() - 3600000 * 5).toISOString() },
                    { direction: 'inbound', body: "Perfect! Let's do it. What's next?", created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
                    { direction: 'outbound', body: "I'll email you the application. Should take about 10 minutes to complete. Check your inbox!", created_at: new Date(Date.now() - 3600000 * 3).toISOString() }
                ]
            },
            {
                name: 'Emily Johnson',
                phone: '+15551234006',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Emily! Thanks for your interest in refinancing. When's a good time to chat about lowering your payment?", created_at: new Date(Date.now() - 3600000 * 72).toISOString() },
                    { direction: 'inbound', body: "Tomorrow morning works", created_at: new Date(Date.now() - 3600000 * 70).toISOString() },
                    { direction: 'outbound', body: "Perfect! I'll call you at 9am. In the meantime, what's your current rate?", created_at: new Date(Date.now() - 3600000 * 69).toISOString() },
                    { direction: 'inbound', body: "I think it's 7.5%", created_at: new Date(Date.now() - 3600000 * 68).toISOString() }
                ]
            },
            {
                name: 'James Anderson',
                phone: '+15551234007',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'UNKNOWN',
                messages: [
                    { direction: 'outbound', body: "Hi James, following up on our call. Did you have a chance to think about the refinance options?", created_at: new Date(Date.now() - 3600000 * 96).toISOString() }
                ]
            },
            {
                name: 'Maria Garcia',
                phone: '+15551234008',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Maria! Last chance! Our special rate locks expire Friday. Reply YES to lock in your rate or STOP to unsubscribe.", created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
                    { direction: 'inbound', body: "YES please!", created_at: new Date(Date.now() - 3600000 * 1).toISOString() }
                ]
            },
            {
                name: 'Christopher Lee',
                phone: '+15551234009',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'NOT_INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Christopher! We spoke earlier about refinancing your home loan. Are you still interested?", created_at: new Date(Date.now() - 3600000 * 120).toISOString() },
                    { direction: 'inbound', body: "STOP", created_at: new Date(Date.now() - 3600000 * 119).toISOString() }
                ]
            },
            {
                name: 'Jessica Brown',
                phone: '+15551234010',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Jessica! Thanks for your interest. Our team can save you up to $500/month. When can we talk?", created_at: new Date(Date.now() - 3600000 * 6).toISOString() },
                    { direction: 'inbound', body: "How about Friday afternoon?", created_at: new Date(Date.now() - 3600000 * 5).toISOString() },
                    { direction: 'outbound', body: "Friday at 3pm works! I'll send you a calendar invite. Looking forward to it!", created_at: new Date(Date.now() - 3600000 * 4).toISOString() }
                ]
            },
            {
                name: 'Daniel Miller',
                phone: '+15551234011',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'UNKNOWN',
                messages: [
                    { direction: 'outbound', body: "Hi Daniel, this is Lend-A-Loan. I left a voicemail about your mortgage refinance inquiry. Let me know if you'd like to discuss!", created_at: new Date(Date.now() - 3600000 * 36).toISOString() }
                ]
            },
            {
                name: 'Amanda Wilson',
                phone: '+15551234012',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Amanda! Current rates are amazing right now. We could potentially cut $300 from your monthly payment. Interested?", created_at: new Date(Date.now() - 3600000 * 15).toISOString() },
                    { direction: 'inbound', body: "That sounds great! Tell me more", created_at: new Date(Date.now() - 3600000 * 14).toISOString() },
                    { direction: 'outbound', body: "Perfect! I'll need your current loan details. Can you share your remaining balance and current rate?", created_at: new Date(Date.now() - 3600000 * 13).toISOString() }
                ]
            },
            {
                name: 'Matthew Davis',
                phone: '+15551234013',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'NOT_INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Matthew! Following up from our voicemail. Rates have dropped - want to explore refinancing?", created_at: new Date(Date.now() - 3600000 * 144).toISOString() },
                    { direction: 'inbound', body: "No thanks, not looking to refinance", created_at: new Date(Date.now() - 3600000 * 143).toISOString() }
                ]
            },
            {
                name: 'Ashley Taylor',
                phone: '+15551234014',
                campaign: dripCampaign?.id,
                campaignType: 'drip',
                status: 'INTERESTED',
                messages: [
                    { direction: 'outbound', body: "Hi Ashley! We've helped hundreds of homeowners lower their payments this year. Ready to see your savings?", created_at: new Date(Date.now() - 3600000 * 9).toISOString() },
                    { direction: 'inbound', body: "Yes! When can someone call me?", created_at: new Date(Date.now() - 3600000 * 8).toISOString() }
                ]
            },
            {
                name: 'Kevin Moore',
                phone: '+15551234015',
                campaign: voiceCampaign?.id,
                campaignType: 'voice',
                status: 'UNKNOWN',
                messages: [
                    { direction: 'outbound', body: "Hi Kevin! This is Lend-A-Loan following up about refinancing. Are you available to chat?", created_at: new Date(Date.now() - 3600000 * 60).toISOString() }
                ]
            }
        ];

        let successCount = 0;

        for (const scenario of leadScenarios) {
            // Create lead using correct column names
            const { data: lead, error: leadError } = await supabase
                .from('leads')
                .insert({
                    organization_id: orgId,
                    full_name: scenario.name,
                    phone_number: scenario.phone,
                    created_at: new Date(Date.now() - Math.random() * 3600000 * 168).toISOString()
                })
                .select()
                .single();

            if (leadError) {
                console.log(`⚠️  Could not create lead ${scenario.name}:`, leadError.message);
                continue;
            }

            // Create conversation (using actual schema column names)
            const { data: conversation, error: convError} = await supabase
                .from('texting_conversations')
                .insert({
                    organization_id: orgId,
                    lead_contact_id: lead.id,
                    external_phone: scenario.phone,
                    campaign_id: scenario.campaign,
                    classification: scenario.status,
                    status: scenario.status === 'INTERESTED' ? 'interested' : scenario.status === 'NOT_INTERESTED' ? 'not_interested' : 'active',
                    last_message_at: scenario.messages[scenario.messages.length - 1].created_at,
                    created_at: scenario.messages[0].created_at
                })
                .select()
                .single();

            if (convError) {
                console.log(`⚠️  Could not create conversation for ${scenario.name}:`, convError.message);
                continue;
            }

            // Create messages (using actual schema column names)
            for (const msg of scenario.messages) {
                const { error: msgError } = await supabase
                    .from('texting_messages')
                    .insert({
                        conversation_id: conversation.id,
                        direction: msg.direction,
                        body: msg.body,
                        from_phone: msg.direction === 'outbound' ? (did?.phone_number || '+15551234567') : scenario.phone,
                        to_phone: msg.direction === 'outbound' ? scenario.phone : (did?.phone_number || '+15551234567'),
                        twilio_message_sid: 'SM' + Math.random().toString(36).substring(2, 34),
                        delivery_status: msg.direction === 'outbound' ? 'delivered' : 'sent',
                        created_at: msg.created_at
                    });

                if (msgError) {
                    console.log(`⚠️  Could not create message:`, msgError.message);
                }
            }

            successCount++;
            console.log(`✅ Created ${scenario.name} with ${scenario.messages.length} messages (${scenario.status})`);
        }

        console.log('\n✅ Mock data seeding complete!');
        console.log(`\n📊 Summary:`);
        console.log(`   - Organization: ${org.name}`);
        console.log(`   - Leads created: ${successCount}/${leadScenarios.length}`);
        console.log(`   - Voice campaign conversations: ${leadScenarios.filter(s => s.campaignType === 'voice').length}`);
        console.log(`   - Drip campaign conversations: ${leadScenarios.filter(s => s.campaignType === 'drip').length}`);
        console.log(`   - INTERESTED: ${leadScenarios.filter(s => s.status === 'INTERESTED').length}`);
        console.log(`   - NOT_INTERESTED: ${leadScenarios.filter(s => s.status === 'NOT_INTERESTED').length}`);
        console.log(`   - UNKNOWN: ${leadScenarios.filter(s => s.status === 'UNKNOWN').length}`);

    } catch (error) {
        console.error('❌ Error seeding data:', error.message);
        console.error(error);
        process.exit(1);
    }
}

// Run the seed function
seedLendALoanData()
    .then(() => {
        console.log('\n🎉 Done!');
        process.exit(0);
    })
    .catch((error) => {
        console.error('Fatal error:', error);
        process.exit(1);
    });
