# Time-of-Day Routing System - Complete Implementation Plan

## Executive Summary

This document provides the complete implementation roadmap for the sophisticated time-based routing system for ClearVoice AI receptionists. The system is designed to be the most flexible and powerful time-based routing solution in the industry while maintaining simplicity for basic use cases.

## System Overview

### Key Features
- **Organization & Receptionist Scoped**: Every configuration is isolated per organization and receptionist
- **Flexible Time Periods**: Support unlimited schedules with complex time ranges including overnight periods
- **8 Action Types**: AI receptionist, direct transfer, voicemail, custom messages, ring forwarding, queue/hold, and conditional logic
- **Priority-Based Conflict Resolution**: Handle overlapping schedules with clear priority system
- **Exception Date Handling**: Holiday and special date overrides with recurring patterns
- **Schedule Templates**: Pre-built patterns for common business scenarios
- **Real-time Performance**: Sub-50ms routing decisions with intelligent caching
- **Complete Integration**: Seamless integration with existing voicemail, transfer, and AI systems

### Architecture Diagram

```mermaid
graph TB
    A[Incoming Call] --> B[Organization Detection]
    B --> C[Receptionist Config Lookup]
    C --> D[TimeBasedRoutingService]
    
    D --> E{Exception Date?}
    E -->|Yes| F[Exception Action]
    E -->|No| G{Schedule Match?}
    
    G -->|Yes| H[Schedule Action]
    G -->|No| I[Default Action]
    
    F --> J[ActionExecutionService]
    H --> J
    I --> J
    
    J --> K{Action Type}
    K -->|ai_receptionist| L[Ultravox Integration]
    K -->|direct_transfer| M[Transfer Service]
    K -->|voicemail| N[Voicemail Service]
    K -->|message_*| O[TwiML Message]
    K -->|ring_forward| P[Multi-Number Ring]
    K -->|queue_hold| Q[Hold Queue]
    K -->|conditional| R[Conditional Logic]
    
    L --> S[TwiML Response]
    M --> S
    N --> S
    O --> S
    P --> S
    Q --> S
    R --> S
```

## Implementation Roadmap

### Sprint 1: Foundation (Week 1)
**Goal**: Database schema and core routing engine

#### Tasks:
1. **Database Migration** (`034_create_time_based_routing_system.sql`)
   - Create 5 new tables with proper organization scoping
   - Add performance indexes and RLS policies  
   - Insert system schedule templates
   - Create high-performance routing function

2. **TimeBasedRoutingService** (Core Engine)
   - Implement main routing decision logic
   - Add caching layer for performance
   - Integrate with existing database structure
   - Add comprehensive error handling

3. **Database Functions**
   - `get_routing_action()` - High-performance routing decisions
   - `convert_to_business_time()` - Timezone conversion
   - `validate_schedule_conflicts()` - Conflict detection
   - `migrate_existing_business_hours()` - Data migration

#### Deliverables:
- ✅ Database schema fully deployed
- ✅ Core routing service functional
- ✅ Basic routing decisions working
- ✅ Performance benchmarks met (< 50ms decisions)

### Sprint 2: Validation & Actions (Week 2)
**Goal**: Schedule validation and action execution

#### Tasks:
1. **ScheduleValidationService**
   - Implement conflict detection logic
   - Add action configuration validation
   - Create recommendation engine
   - Add validation scoring system

2. **ActionExecutionService**
   - Implement TwiML generation for all 8 action types
   - Integrate with existing VoicemailService
   - Integrate with existing transfer system
   - Add fallback handling for failed actions

3. **Advanced Features**
   - Conditional logic evaluation
   - Ring forwarding strategies
   - Custom message handling
   - Queue/hold management

#### Deliverables:
- ✅ All action types generate correct TwiML
- ✅ Schedule validation prevents conflicts
- ✅ Integration with existing services works
- ✅ Error handling and fallbacks functional

### Sprint 3: API & Integration (Week 3)
**Goal**: Complete API and existing system integration

#### Tasks:
1. **API Routes** (`time-based-routing-routes.js`)
   - Schedule CRUD operations
   - Validation endpoints
   - Preview/testing endpoints
   - Template management endpoints

2. **Receptionist Service Enhancement**
   - Modify `createReceptionist()` to setup default schedules
   - Modify `updateReceptionist()` to handle schedule updates
   - Add schedule management methods
   - Preserve backward compatibility

3. **Incoming Call Integration**
   - Enhance `/incoming` webhook with routing logic
   - Add routing decision caching
   - Integrate with ActionExecutionService
   - Add comprehensive logging

#### Deliverables:
- ✅ Complete REST API for schedule management
- ✅ Receptionist creation includes schedule setup
- ✅ Incoming calls use time-based routing
- ✅ Backward compatibility maintained

### Sprint 4: Templates & Analytics (Week 4)
**Goal**: Schedule templates and analytics/monitoring

#### Tasks:
1. **Schedule Templates**
   - Implement template application logic
   - Create industry-specific templates
   - Add template usage analytics
   - Enable custom template creation

2. **Analytics & Monitoring**
   - Implement routing analytics service
   - Add performance monitoring
   - Create schedule effectiveness reports
   - Add routing insights dashboard

3. **Exception Management**
   - Holiday calendar integration
   - Recurring exception handling
   - Bulk exception imports
   - Exception override logic

#### Deliverables:
- ✅ Complete template system functional
- ✅ Analytics and reporting available
- ✅ Holiday/exception system working
- ✅ Performance monitoring active

### Sprint 5: Testing & Optimization (Week 5)
**Goal**: Comprehensive testing and performance optimization

#### Tasks:
1. **Testing Framework**
   - Unit tests for all services
   - Integration tests for full workflows
   - Performance tests for concurrent usage
   - Edge case and error scenario tests

2. **Performance Optimization**
   - Cache tuning and optimization
   - Database query optimization
   - Concurrent load testing
   - Memory usage optimization

3. **Documentation & Training**
   - Complete API documentation
   - Frontend integration guides
   - Troubleshooting guides
   - Performance tuning guides

#### Deliverables:
- ✅ 95%+ test coverage achieved
- ✅ Performance benchmarks exceeded
- ✅ Complete documentation available
- ✅ System ready for production

## Detailed Implementation Specifications

### 1. Enhanced Receptionist Creation Flow

```javascript
// Enhanced ReceptionistService.createReceptionist method
async createReceptionist(data) {
    const transaction = await this.supabase.transaction();
    
    try {
        // ... existing creation logic ...
        
        // 4. Setup default time-based routing schedule
        const hasBusinessHours = data.businessHours && Object.keys(data.businessHours).length > 0;
        
        if (hasBusinessHours) {
            // Convert existing business hours to new schedule format
            const scheduleData = this.convertBusinessHoursToScheduleData(data);
            await this.createDefaultScheduleFromBusinessHours(
                organizationId, config.id, scheduleData, 'system'
            );
        } else {
            // Create basic business hours template
            await this.createBasicBusinessHoursSchedule(
                organizationId, config.id, data.timezone, data.afterHoursAction
            );
        }
        
        await transaction.commit();
        
        return {
            success: true,
            agent,
            config,
            prompt: finalPrompt,
            scheduleCreated: true
        };
        
    } catch (error) {
        await transaction.rollback();
        throw error;
    }
}

convertBusinessHoursToScheduleData(data) {
    const { businessHours, timezone, afterHoursAction } = data;
    const periods = [];
    
    // Convert each day to time periods
    Object.entries(businessHours).forEach(([day, config]) => {
        if (config.isOpen && config.open && config.close) {
            periods.push({
                days_of_week: [this.dayNameToNumber(day)],
                start_time: `${config.open}:00`,
                end_time: `${config.close}:00`,
                timezone: timezone || 'America/New_York',
                action_type: 'ai_receptionist',
                action_config: {
                    prompt_variation: 'business_hours',
                    transfer_enabled: true,
                    voicemail_enabled: true
                },
                fallback_action_type: afterHoursAction || 'voicemail',
                fallback_action_config: {}
            });
        }
    });
    
    return {
        name: 'Business Hours',
        description: 'Migrated from legacy business hours configuration',
        priority: 5,
        periods
    };
}
```

### 2. Enhanced Incoming Call Handler

```javascript
// Enhanced /incoming route with time-based routing
router.post('/incoming', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        const calledNumber = req.body.To;
        const callerId = req.body.From;
        const twilioCallSid = req.body.CallSid;
        
        // ... existing organization_id determination logic ...
        
        // Look up receptionist configuration
        const { data: receptionistConfig } = await supabase
            .from('receptionist_configs')
            .select(`
                id, organization_id, receptionist_name, business_name,
                voice_id, timezone, emergency_keywords, emergency_transfer_number,
                phone_numbers!inner(phone_number)
            `)
            .eq('organization_id', organization_id)
            .eq('phone_numbers.phone_number', calledNumber)
            .single();
            
        if (!receptionistConfig) {
            logWarn('IncomingCall', 'No receptionist config found for number', {
                calledNumber, organization_id
            });
            return await handleFallbackRouting(req, res);
        }
        
        // NEW: Get time-based routing decision
        const routingDecision = await timeBasedRoutingService.determineRoutingAction(
            organization_id,
            receptionistConfig.id,
            {
                callerNumber: callerId,
                calledNumber: calledNumber,
                callSid: twilioCallSid,
                ultravoxCallId: null, // Will be set later if AI receptionist action
                timestamp: new Date()
            }
        );
        
        logInfo('IncomingCall', 'Time-based routing decision made', {
            organization_id,
            receptionistConfigId: receptionistConfig.id,
            actionType: routingDecision.actionType,
            source: routingDecision.source,
            priority: routingDecision.priority
        });
        
        // Execute the routing decision
        const twimlResponse = await actionExecutionService.executeAction(
            routingDecision,
            {
                callerId,
                calledNumber,
                twilioCallSid,
                receptionistConfig
            },
            organization_id
        );
        
        res.type('text/xml').send(twimlResponse);
        
    } catch (error) {
        logError('IncomingCall', 'Error in time-based routing', {
            error: error.message,
            calledNumber: req.body.To,
            callerId: req.body.From
        });
        
        // Safe fallback to existing AI receptionist logic
        return await handleExistingAIReceptionistLogic(req, res);
    }
});
```

### 3. Frontend Integration Specifications

#### Schedule Builder Component
```jsx
// components/ScheduleBuilder.jsx
import React, { useState, useEffect } from 'react';

const ScheduleBuilder = ({ 
    organizationId, 
    receptionistId, 
    onSchedulesChange,
    existingSchedules = []
}) => {
    const [schedules, setSchedules] = useState(existingSchedules);
    const [templates, setTemplates] = useState([]);
    const [conflicts, setConflicts] = useState([]);
    const [previewMode, setPreviewMode] = useState(false);
    
    // Load available templates
    useEffect(() => {
        loadScheduleTemplates();
    }, [organizationId]);
    
    // Validate schedules when they change
    useEffect(() => {
        validateSchedules();
    }, [schedules]);
    
    const loadScheduleTemplates = async () => {
        try {
            const response = await fetch(
                `/api/v1/telephony/schedule-templates?organizationId=${organizationId}`
            );
            const data = await response.json();
            setTemplates(data.templates);
        } catch (error) {
            console.error('Failed to load schedule templates:', error);
        }
    };
    
    const validateSchedules = async () => {
        if (schedules.length === 0) return;
        
        try {
            const response = await fetch(
                `/api/v1/telephony/receptionists/${receptionistId}/schedules/validate?organizationId=${organizationId}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ schedules })
                }
            );
            const data = await response.json();
            setConflicts(data.validation.conflicts || []);
        } catch (error) {
            console.error('Schedule validation failed:', error);
        }
    };
    
    const addScheduleFromTemplate = async (templateId) => {
        try {
            const template = templates.find(t => t.id === templateId);
            if (!template) return;
            
            const newSchedule = {
                id: `temp-${Date.now()}`,
                name: template.template_name,
                type: 'template',
                priority: 5,
                periods: template.default_periods,
                isNew: true
            };
            
            setSchedules([...schedules, newSchedule]);
            onSchedulesChange([...schedules, newSchedule]);
        } catch (error) {
            console.error('Failed to add schedule from template:', error);
        }
    };
    
    const previewSchedule = async (testDateTime) => {
        try {
            const response = await fetch(
                `/api/v1/telephony/receptionists/${receptionistId}/schedules/preview?organizationId=${organizationId}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        testDateTime,
                        callerNumber: '+15551234567'
                    })
                }
            );
            const data = await response.json();
            return data.preview;
        } catch (error) {
            console.error('Schedule preview failed:', error);
            return null;
        }
    };
    
    return (
        <div className="schedule-builder">
            <div className="builder-header">
                <h3>Time-Based Routing Schedules</h3>
                <div className="builder-actions">
                    <TemplateSelector 
                        templates={templates} 
                        onSelect={addScheduleFromTemplate} 
                    />
                    <button 
                        onClick={() => setPreviewMode(!previewMode)}
                        className="btn-secondary"
                    >
                        {previewMode ? 'Edit Mode' : 'Preview Mode'}
                    </button>
                </div>
            </div>
            
            {conflicts.length > 0 && (
                <ConflictAlert conflicts={conflicts} />
            )}
            
            {previewMode ? (
                <SchedulePreview 
                    organizationId={organizationId}
                    receptionistId={receptionistId}
                    onPreview={previewSchedule}
                />
            ) : (
                <ScheduleEditor 
                    schedules={schedules}
                    onSchedulesChange={(newSchedules) => {
                        setSchedules(newSchedules);
                        onSchedulesChange(newSchedules);
                    }}
                />
            )}
        </div>
    );
};
```

#### Receptionist Form Integration
```jsx
// Enhanced ReceptionistForm.jsx
const ReceptionistForm = ({ organizationId, existingReceptionist = null }) => {
    const [formData, setFormData] = useState({
        agentName: '',
        businessName: '',
        voiceId: '',
        timezone: 'America/New_York',
        phoneNumber: '',
        // ... existing fields ...
        
        // NEW: Time-based routing configuration
        useAdvancedScheduling: false,
        schedules: [
            // Default business hours schedule
            {
                name: 'Business Hours',
                priority: 5,
                periods: [{
                    days_of_week: [1,2,3,4,5],
                    start_time: '09:00:00',
                    end_time: '17:00:00',
                    action_type: 'ai_receptionist',
                    action_config: {
                        prompt_variation: 'business_hours',
                        transfer_enabled: true,
                        voicemail_enabled: true
                    }
                }]
            }
        ]
    });
    
    const handleSubmit = async (e) => {
        e.preventDefault();
        
        try {
            // Create receptionist with schedule data
            const response = await fetch('/api/v1/telephony/receptionists/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    // Convert legacy businessHours if not using advanced scheduling
                    businessHours: formData.useAdvancedScheduling ? undefined : convertSchedulesToBusinessHours(formData.schedules),
                    // Include schedule data for advanced scheduling
                    scheduleConfiguration: formData.useAdvancedScheduling ? formData.schedules : undefined
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                onReceptionistCreated(result);
            } else {
                setError(result.error);
            }
        } catch (error) {
            setError('Failed to create receptionist');
        }
    };
    
    return (
        <form onSubmit={handleSubmit}>
            {/* ... existing form fields ... */}
            
            {/* NEW: Advanced Scheduling Section */}
            <div className="form-section">
                <h4>Time-Based Routing</h4>
                
                <label className="checkbox-label">
                    <input 
                        type="checkbox"
                        checked={formData.useAdvancedScheduling}
                        onChange={(e) => setFormData({
                            ...formData,
                            useAdvancedScheduling: e.target.checked
                        })}
                    />
                    Use Advanced Time-Based Routing
                </label>
                
                {formData.useAdvancedScheduling ? (
                    <ScheduleBuilder 
                        organizationId={organizationId}
                        receptionistId={existingReceptionist?.id}
                        existingSchedules={formData.schedules}
                        onSchedulesChange={(schedules) => setFormData({
                            ...formData,
                            schedules
                        })}
                    />
                ) : (
                    <SimpleBusinessHours 
                        businessHours={formData.businessHours}
                        afterHoursAction={formData.afterHoursAction}
                        onChange={(hours, action) => setFormData({
                            ...formData,
                            businessHours: hours,
                            afterHoursAction: action
                        })}
                    />
                )}
            </div>
            
            