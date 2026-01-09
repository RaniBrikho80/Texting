// ai-scheduler-routes.js
// Automated Follow-up Scheduler API for Mortgage Businesses
// Endpoints: /ai5/ai-scheduler
// DB: Supabase/Postgres (ai_scheduler table)
// AI: GPT-based prediction & insights

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import CalendarIntegrationService from '../services/CalendarIntegrationService.js';

const router = express.Router();

// --- Supabase Setup ---
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// --- OpenAI Setup ---
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// Prefer OpenRouter if key is present, else fallback to OpenAI
let openai = null;

if (OPENROUTER_API_KEY) {
  openai = new OpenAI({
    apiKey: OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    // Optionally, set default headers for OpenRouter
    defaultHeaders: { 'HTTP-Referer': 'https://yourdomain.com', 'X-Title': 'Zoom Mortgage Backend' }
  });
} else if (OPENAI_API_KEY) {
  openai = new OpenAI({ apiKey: OPENAI_API_KEY });
} else {
  console.warn('[AI Scheduler Routes] Neither OPENROUTER_API_KEY nor OPENAI_API_KEY is configured. AI scheduling features will be disabled in development mode.');
}

// --- Helper: AI Success Prediction ---
async function getAISuccessPrediction(lead, scheduled_utc, purpose) {
  // TODO: Replace with real prompt and data
  const prompt = `
You are an AI for a mortgage business. Given the following lead and call info, predict the likelihood (0-100) that the scheduled call will be successful. Consider lead profile, call timing, and purpose.

Lead: ${JSON.stringify(lead)}
Scheduled UTC: ${scheduled_utc}
Purpose: ${purpose}

Respond with only a number between 0 and 100.
  `;
  const res = await openai.completions.create({
    model: 'gpt-3.5-turbo-instruct',
    prompt,
    max_tokens: 4,
    temperature: 0.2,
  });
  const num = parseInt(res.choices[0].text.trim(), 10);
  return isNaN(num) ? 50 : Math.max(0, Math.min(100, num));
}

// --- Helper: AI Conversation Insights ---
async function getAIConversationInsights(lead, purpose) {
  // TODO: Replace with real prompt and data
  const prompt = `
You are an expert mortgage AI assistant. Given the lead's profile and the purpose of the call, generate a JSON object with:
- recommended_topics: array of strings
- suggested_questions: array of strings
- response_tips: array of strings

Lead: ${JSON.stringify(lead)}
Purpose: ${purpose}

Respond ONLY with a valid JSON object.
  `;
  const res = await openai.completions.create({
    model: 'gpt-3.5-turbo-instruct',
    prompt,
    max_tokens: 256,
    temperature: 0.4,
  });
  try {
    return JSON.parse(res.choices[0].text.trim());
  } catch {
    return {
      recommended_topics: [],
      suggested_questions: [],
      response_tips: [],
    };
  }
}

// --- Helper: Refine Call Purpose with LLM ---
async function refineCallPurposeLLM(originalPurpose) {
  if (!originalPurpose) {
    console.warn('refineCallPurposeLLM called with empty purpose.');
    return originalPurpose; // Return original if empty
  }

  // Use a more capable model if available via OpenRouter, otherwise fallback
  const model = OPENROUTER_API_KEY ? 'anthropic/claude-sonnet-4-5-20250514' : 'gpt-3.5-turbo'; // Using Claude Sonnet 4.5
  console.log(`Using model ${model} for purpose refinement.`);

  const systemMessage = 'You are an AI assistant helping a mortgage company schedule follow-up calls. Your task is to refine the user-provided "Purpose of Call" into a concise, clear, and actionable instruction for the AI Voice Agent who will make the call. The refined purpose should guide the AI voice agent on the specific goal for that particular call, while still aligning with its overall persona (skilled, professional Mortgage Advisor). Keep it brief (1-2 sentences). Focus on the core objective. Respond ONLY with the refined purpose text.';
  const userMessage = `Refine this purpose for AI Agent Sofia:\n\nOriginal Purpose: "${originalPurpose}"\n\nRefined Purpose:`;


  try {
    // Using chat completions endpoint
    const completion = await openai.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: systemMessage },
        { role: 'user', content: userMessage }
      ],
      max_tokens: 100,
      temperature: 0.3,
      n: 1,
    });

    // Log the raw response for debugging
    // console.log("LLM Raw Response:", completion);

    const refinedPurpose = completion.choices[0]?.message?.content?.trim();

    if (refinedPurpose) {
      console.log(`Refined purpose: "${refinedPurpose}" (from model: ${model})`);
      // Basic cleanup: remove potential quotes if the model wrapped the output
      return refinedPurpose.replace(/^["']|["']$/g, '');
    } else {
      console.warn('LLM refinement returned empty result. Using original purpose.');
      return originalPurpose;
    }
  } catch (error) {
    console.error(`Error refining call purpose with LLM (${model}):`, error?.response?.data || error?.message || error);
    // Fallback to original purpose in case of error
    return originalPurpose;
  }
}


// --- POST /ai5/ai-scheduler ---
// Schedule a new follow-up call (AI prediction/insights generated)
router.post('/', authenticateToken, (req, res, next) => {
  // Bypass permission check for master_admin
  if (req.user?.system_role === 'master_admin') {
    return next();
  }
  return requirePermission('ai_scheduler:create')(req, res, next);
}, async (req, res) => {
  try {
    const {
      lead_name,
      lead_phone,
      lead_email,
      notes,
      scheduled_utc,
      timezone,
      purpose_of_call,
      organization_id,
      check_calendar_conflicts = true // New parameter to enable/disable calendar conflict checking
    } = req.body;

    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Enhanced: Check for calendar conflicts before scheduling
    let calendarValidation = { valid: true, conflicts: [], suggestedTimes: [], message: 'Calendar conflict checking disabled' };
    if (check_calendar_conflicts) {
      // Default 30-minute duration for AI calls if not specified
      const durationMinutes = req.body.duration_minutes || 30;
      calendarValidation = await CalendarIntegrationService.validateAIScheduleWithCalendar(
        organization_id, 
        scheduled_utc, 
        lead_name,
        durationMinutes
      );

      // If there are conflicts, return conflict information with suggested times
      if (!calendarValidation.valid) {
        return res.status(409).json({
          error: 'Scheduling conflict detected',
          conflicts: calendarValidation.conflicts,
          suggestedTimes: calendarValidation.suggestedTimes,
          message: calendarValidation.message,
          conflictDetails: {
            originalTime: scheduled_utc,
            leadName: lead_name,
            conflictCount: calendarValidation.conflicts.length
          }
        });
      }
    }

    // Compose lead object for AI
    const lead = { lead_name, lead_phone, lead_email, notes };

    // AI fields
    const ai_success_prediction = await getAISuccessPrediction(
      lead,
      scheduled_utc,
      purpose_of_call
    );
    const ai_conversation_insights = await getAIConversationInsights(
      lead,
      purpose_of_call
    );

    // --- Refine Purpose ---
    const refined_purpose_of_call = await refineCallPurposeLLM(purpose_of_call);
    // --- End Refine Purpose ---

    // Insert into DB
    const { data, error } = await supabase
      .from('ai_scheduler')
      .insert([
        {
          lead_name,
          lead_phone,
          lead_email,
          notes,
          scheduled_utc,
          timezone,
          purpose_of_call,
          refined_purpose_of_call, // Add refined purpose
          ai_success_prediction,
          ai_conversation_insights,
          status: 'scheduled', // Ensure initial status is 'scheduled'
          organization_id
        },
      ])
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });

    // Enhanced: Optionally sync to external calendars after successful AI schedule creation
    const sync_to_external_calendars = req.body.sync_to_external_calendars || false;
    if (sync_to_external_calendars) {
      // Non-blocking calendar sync - don't wait for it
      CalendarIntegrationService.syncAICallToExternalCalendars(data)
        .then(syncResult => {
          console.log(`[AI_SCHEDULER] Calendar sync result for call ${data.scheduler_id}:`, syncResult);
        })
        .catch(syncError => {
          console.error(`[AI_SCHEDULER] Calendar sync error for call ${data.scheduler_id}:`, syncError);
        });
    }

    // Include calendar validation info in response
    const response = {
      ...data,
      calendarValidation: {
        checked: check_calendar_conflicts,
        valid: calendarValidation.valid,
        conflicts: calendarValidation.conflicts,
        message: calendarValidation.message
      }
    };

    if (sync_to_external_calendars) {
      response.calendarSync = {
        initiated: true,
        message: 'Calendar sync initiated in background'
      };
    }

    res.status(201).json(response);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GET /ai5/ai-scheduler ---
// List scheduled follow-up calls (for dashboard)
router.get('/', authenticateToken, (req, res, next) => {
  // Bypass permission check for master_admin
  if (req.user?.system_role === 'master_admin') {
    return next();
  }
  return requirePermission('ai_scheduler:view')(req, res, next);
}, async (req, res) => {
  try {
    const { organization_id } = req.query;
    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }
    const { data, error } = await supabase
      .from('ai_scheduler')
      .select('*')
      .eq('organization_id', organization_id)
      .order('scheduled_utc', { ascending: true });

    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GET /ai5/ai-scheduler/:id ---
// Retrieve detailed scheduled call data (with AI insights)
router.get('/:id', authenticateToken, requirePermission('ai_scheduler:view'), async (req, res) => {
  try {
    const { id } = req.params;
    const { organization_id } = req.query;
    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }
    const { data, error } = await supabase
      .from('ai_scheduler')
      .select('*')
      .eq('scheduler_id', id)
      .eq('organization_id', organization_id)
      .single();

    if (error) return res.status(404).json({ error: 'Not found' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PUT /ai5/ai-scheduler/:id ---
// Update scheduled follow-up (recalculate AI fields if timing changed)
router.put('/:id', authenticateToken, requirePermission('ai_scheduler:update'), async (req, res) => {
  try {
    const { id } = req.params;
    const updateFields = req.body;
    const { organization_id } = req.body;

    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Fetch current record
    const { data: current, error: fetchError } = await supabase
      .from('ai_scheduler')
      .select('*')
      .eq('scheduler_id', id)
      .eq('organization_id', organization_id)
      .single();

    if (fetchError || !current)
      return res.status(404).json({ error: 'Not found' });

    // If scheduled_utc, lead, or purpose changed, recalc AI fields
    let ai_success_prediction = current.ai_success_prediction;
    let ai_conversation_insights = current.ai_conversation_insights;
    const leadChanged =
      updateFields.lead_name ||
      updateFields.lead_phone ||
      updateFields.lead_email ||
      updateFields.notes;
    const timingChanged = updateFields.scheduled_utc;
    const purposeChanged = updateFields.purpose_of_call;

    if (leadChanged || timingChanged || purposeChanged) {
      const lead = {
        lead_name: updateFields.lead_name || current.lead_name,
        lead_phone: updateFields.lead_phone || current.lead_phone,
        lead_email: updateFields.lead_email || current.lead_email,
        notes: updateFields.notes || current.notes,
      };
      const scheduled_utc =
        updateFields.scheduled_utc || current.scheduled_utc;
      const purpose =
        updateFields.purpose_of_call || current.purpose_of_call;

      ai_success_prediction = await getAISuccessPrediction(
        lead,
        scheduled_utc,
        purpose
      );
      ai_conversation_insights = await getAIConversationInsights(
        lead,
        purpose
      );
      updateFields.ai_success_prediction = ai_success_prediction;
      updateFields.ai_conversation_insights = ai_conversation_insights;
    }

    // --- Refine Purpose if changed ---
    if (purposeChanged) {
        const newRefinedPurpose = await refineCallPurposeLLM(updateFields.purpose_of_call);
        updateFields.refined_purpose_of_call = newRefinedPurpose;
    }
    // --- End Refine Purpose ---


    // Update DB
    const { data, error } = await supabase
      .from('ai_scheduler')
      .update(updateFields)
      .eq('scheduler_id', id)
      .eq('organization_id', organization_id)
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- DELETE /ai5/ai-scheduler/:id ---
// Remove scheduled follow-up
router.delete('/:id', authenticateToken, requirePermission('ai_scheduler:delete'), async (req, res) => {
  try {
    const { id } = req.params;
    const { organization_id } = req.body;
    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }
    const { error } = await supabase
      .from('ai_scheduler')
      .delete()
      .eq('scheduler_id', id)
      .eq('organization_id', organization_id);

    if (error) return res.status(400).json({ error: error.message });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

/*
API Documentation (for Frontend):

POST   /ai5/ai-scheduler
  - Body: { lead_name, lead_phone, lead_email?, notes?, scheduled_utc, timezone, purpose_of_call }
  - Returns: Scheduled call object (with ai_success_prediction, ai_conversation_insights)

GET    /ai5/ai-scheduler
  - Returns: Array of scheduled calls (with prediction/insights)

GET    /ai5/ai-scheduler/:id
  - Returns: Detailed scheduled call (with AI insights)

PUT    /ai5/ai-scheduler/:id
  - Body: Any updatable fields (lead_name, scheduled_utc, etc)
  - Returns: Updated scheduled call (AI fields recalculated if relevant)

DELETE /ai5/ai-scheduler/:id
  - Removes scheduled call

AI Features:
- ai_success_prediction: 0-100, GPT-based probability of call success
- ai_conversation_insights: JSON, GPT-generated tailored advice for the call

*/
