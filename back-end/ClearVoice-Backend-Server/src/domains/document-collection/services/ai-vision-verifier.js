import https from 'https';
import { createClient } from '@supabase/supabase-js';
import DocumentStorageService from './storage-service.js';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/**
 * AI Vision Document Verification Service
 * Uses GPT-4 Vision to verify uploaded documents
 */
export class AIVisionVerifier {
  
  /**
   * Verify a submitted document using AI Vision
   * @param {Object} params - Verification parameters
   * @param {string} params.submissionId - Document submission ID
   * @param {string} params.requestId - Document request ID
   * @param {string} params.documentType - Expected document type
   * @param {string} params.filePath - Path to file in Supabase Storage
   * @returns {Promise<Object>} Verification result
   */
  static async verifyDocument({ submissionId, requestId, documentType, filePath }) {
    try {
      console.log('[AIVision] Starting verification:', {
        submissionId,
        documentType,
        filePath
      });

      // Get signed URL for the image
      const signedUrl = await DocumentStorageService.getSignedUrl(filePath);
      
      // Get template for document type if exists
      const { data: template } = await supabaseServiceRole
        .from('document_templates')
        .select('verification_prompt, required_fields, quality_requirements')
        .eq('name', documentType)
        .eq('is_system_template', true)
        .single();

      // Generate verification prompt
      const verificationPrompt = this.generateVerificationPrompt(documentType, template);

      // Call GPT-4 Vision API
      const visionResult = await this.callVisionAPI(signedUrl, verificationPrompt);

      console.log('[AIVision] Vision analysis complete:', {
        submissionId,
        status: visionResult.status,
        confidence: visionResult.confidence
      });

      // Update document submission with results
      await supabaseServiceRole
        .from('document_submissions')
        .update({
          ai_verification_status: visionResult.status,
          ai_confidence_score: visionResult.confidence,
          ai_feedback: visionResult.feedback,
          ai_extracted_data: visionResult.extractedData || {},
          ai_quality_issues: visionResult.qualityIssues || []
        })
        .eq('id', submissionId);

      // Update request status based on verification
      const newRequestStatus = visionResult.status === 'verified' ? 'verified' : 'ai_rejected';
      
      await supabaseServiceRole
        .from('document_requests')
        .update({
          status: newRequestStatus,
          ...(visionResult.status === 'verified' && { completed_at: new Date().toISOString() })
        })
        .eq('id', requestId);

      // Log activity
      await supabaseServiceRole
        .from('document_collection_activity_log')
        .insert({
          request_id: requestId,
          activity_type: 'ai_verified',
          activity_description: `AI Vision ${visionResult.status}: ${visionResult.feedback}`,
          performed_by_type: 'ai_agent',
          metadata: {
            submission_id: submissionId,
            confidence: visionResult.confidence,
            status: visionResult.status
          }
        });

      return visionResult;

    } catch (error) {
      console.error('[AIVision] Verification error:', error);
      
      // Update submission as needs review on error
      await supabaseServiceRole
        .from('document_submissions')
        .update({
          ai_verification_status: 'needs_review',
          ai_feedback: `Verification error: ${error.message}`
        })
        .eq('id', submissionId);

      throw error;
    }
  }

  /**
   * Generate verification prompt based on document type
   */
  static generateVerificationPrompt(documentType, template) {
    const basePrompt = template?.verification_prompt || 
      `Verify this is a valid ${documentType}. Check for quality, completeness, and authenticity.`;

    const requiredFields = template?.required_fields || [];
    const qualityReqs = template?.quality_requirements || {};

    return `You are an expert document verification AI. Analyze this image and determine if it is a valid ${documentType}.

**VERIFICATION CRITERIA:**

1. **Document Type Match**: Is this actually a ${documentType}?
2. **Image Quality**: Check for:
   - Clear, not blurry or pixelated
   - Good lighting (not too dark or overexposed)
   - Complete document visible (no cut-off edges)
   - Readable text throughout
3. **Required Fields** (must be visible and readable):
${requiredFields.map(field => `   - ${field}`).join('\n') || '   - All standard document fields'}
4. **Authenticity Indicators**:
   - No obvious signs of tampering or editing
   - Consistent fonts and formatting
   - Realistic appearance

**RETURN JSON FORMAT:**
{
  "status": "verified" | "rejected" | "needs_review",
  "confidence": <0-100>,
  "feedback": "<1-2 sentence explanation>",
  "extractedData": {
    // Key information extracted from document
  },
  "qualityIssues": ["<issue1>", "<issue2>"],
  "missingFields": ["<field1>", "<field2>"],
  "authenticityScore": <0-100>
}

**DECISION RULES:**
- status="verified": Document is correct type, good quality, all required fields visible, confidence >70
- status="rejected": Wrong document type, poor quality, missing critical fields, or signs of tampering
- status="needs_review": Uncertain cases, borderline quality, or unusual situations

Be strict but fair. Protect against fraud while not being overly harsh on minor quality issues.`;
  }

  /**
   * Call OpenRouter GPT-4 Vision API
   */
  static async callVisionAPI(imageUrl, prompt) {
    if (!OPENROUTER_API_KEY) {
      throw new Error('OPENROUTER_API_KEY not configured');
    }

    const body = JSON.stringify({
      model: "anthropic/claude-sonnet-4-5-20250514",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl,
                detail: "high" // Request high detail analysis
              }
            }
          ]
        }
      ],
      max_tokens: 1000,
      temperature: 0.1 // Low temperature for consistent, factual responses
    });

    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'openrouter.ai',
        port: 443,
        path: '/api/v1/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'HTTP-Referer': 'https://lojiq.ai',
          'X-Title': 'lojiq Document Verification',
          'Content-Length': Buffer.byteLength(body)
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        
        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const response = JSON.parse(data);
            
            if (response.error) {
              reject(new Error(`OpenRouter API error: ${response.error.message}`));
              return;
            }

            const content = response.choices?.[0]?.message?.content;
            if (!content) {
              reject(new Error('No content in OpenRouter response'));
              return;
            }

            // Parse JSON response from AI
            let analysis;
            try {
              // Try to extract JSON from markdown code blocks if present
              const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/) || 
                               content.match(/```\n([\s\S]*?)\n```/);
              const jsonStr = jsonMatch ? jsonMatch[1] : content;
              analysis = JSON.parse(jsonStr);
            } catch (parseError) {
              // Fallback: try to parse the entire content
              analysis = JSON.parse(content);
            }

            // Validate response structure
            if (!analysis.status || !analysis.feedback) {
              reject(new Error('Invalid verification response structure'));
              return;
            }

            // Normalize status values
            if (!['verified', 'rejected', 'needs_review'].includes(analysis.status)) {
              analysis.status = 'needs_review';
            }

            // Ensure confidence is within valid range
            analysis.confidence = Math.max(0, Math.min(100, analysis.confidence || 50));

            resolve(analysis);

          } catch (error) {
            reject(new Error(`Failed to parse vision API response: ${error.message}\nResponse: ${data}`));
          }
        });
      });

      req.on('error', (error) => {
        reject(new Error(`Vision API request failed: ${error.message}`));
      });

      req.write(body);
      req.end();
    });
  }

  /**
   * Manually trigger verification for a submission
   * Useful for re-verification or batch processing
   */
  static async triggerVerification(submissionId) {
    try {
      // Fetch submission and request details
      const { data: submission, error: submissionError } = await supabaseServiceRole
        .from('document_submissions')
        .select('*, document_requests(*)')
        .eq('id', submissionId)
        .single();

      if (submissionError || !submission) {
        throw new Error('Submission not found');
      }

      // file_url now contains the storage path directly (not a public URL)
      const filePath = submission.file_url;

      // Run verification
      return await this.verifyDocument({
        submissionId: submission.id,
        requestId: submission.request_id,
        documentType: submission.document_requests.document_type,
        filePath
      });

    } catch (error) {
      console.error('[AIVision] Trigger verification error:', error);
      throw error;
    }
  }
}

export default AIVisionVerifier;
