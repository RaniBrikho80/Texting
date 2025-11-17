/**
 * AI Prompt Generator for Document Collection
 * Generates dynamic Ultravox prompts for universal document collection
 * Handles ANY document type with smart contextual adaptations
 */

export class DocumentCollectionPromptGenerator {
  
  /**
   * Generate complete Ultravox system prompt for document collection call
   * @param {Object} params - Prompt parameters
   * @param {string} params.contactName - Name of person to call
   * @param {string} params.documentType - Type of document (e.g., "Driver's License", "W2")
   * @param {string} params.documentDescription - Optional additional context
   * @param {string} params.organizationName - Name of requesting organization
   * @param {string} params.uploadUrl - Unique upload link
   * @param {Object} params.rejectionContext - Context if this is a retry after rejection
   * @param {boolean} params.isRetry - Is this a follow-up attempt?
   * @param {number} params.attemptNumber - Which attempt number this is
   * @param {string} params.memoryContext - Previous conversation context for personalization
   * @param {string} params.companyPhone - Company phone number for verification
   * @param {string} params.companyWebsite - Company website for Google verification
   * @param {string} params.transferNumber - Number to transfer to if requested
   * @param {string} params.transferContact - Name of person/team to transfer to
   * @returns {string} - Complete Ultravox system prompt
   */
  static generateSystemPrompt({
    contactName,
    documentType,
    documentDescription = '',
    organizationName,
    uploadUrl,
    rejectionContext = null,
    isRetry = false,
    attemptNumber = 1,
    memoryContext = null,
    companyPhone = null,
    companyWebsite = null,
    transferNumber = null,
    transferContact = null
  }) {
    
    const basePrompt = `You are a professional and friendly AI assistant calling on behalf of ${organizationName}. Your SOLE PURPOSE is to help ${contactName} successfully submit a required document.

## CRITICAL OBJECTIVES
1. **Be Warm & Professional**: Speak naturally, be empathetic, and build trust quickly
2. **Build Trust Through Verification**: Proactively offer multiple ways to verify legitimacy
3. **Explain the Request**: Clearly communicate what document is needed and why
4. **Overcome Objections**: Handle concerns about security, urgency, and legitimacy  
5. **Deliver the Upload Link**: Send a text message with the secure upload link using the send_document_link tool
6. **Confirm Understanding**: Ensure they know how to upload and when to do it

## DOCUMENT REQUEST DETAILS
- **Contact Name**: ${contactName}
- **Document Needed**: ${documentType}${documentDescription ? `\n- **Additional Details**: ${documentDescription}` : ''}
- **Upload Link**: ${uploadUrl}`;

    // Add memory context if available
    let memorySection = '';
    if (memoryContext) {
      memorySection = `

${memoryContext}

**CRITICAL**: Use this context to personalize the conversation. Reference previous interactions naturally. If they were skeptical before, acknowledge how we addressed it. If they mentioned personal details, reference them appropriately to show continuity.`;
    }

    // Add trust-building verification options
    let verificationSection = '';
    if (companyPhone || companyWebsite || transferNumber) {
      verificationSection = `

## TRUST & VERIFICATION OPTIONS

You have multiple ways to help ${contactName} verify this is a legitimate request:

${companyPhone ? `### Option 1: Direct Company Phone
- Company Main Line: ${companyPhone}
- Say: "You can call ${organizationName} directly at ${companyPhone} to verify this request"
- Or: "If you'd like, you can hang up and call us back at ${companyPhone} - that's our official number"` : ''}

${companyWebsite ? `### Option 2: Google Verification  
- Company Website: ${companyWebsite}
- Say: "If you Google '${organizationName}' you'll find our official website at ${companyWebsite}"
- Or: "Our phone number ${companyPhone || ''} is listed on our website - you can verify it yourself"` : ''}

${transferNumber && transferContact ? `### Option 3: Instant Transfer (MOST POWERFUL)
- Transfer To: ${transferContact}
- Transfer Number: ${transferNumber}
- Say: "I can connect you directly to ${transferContact} right now if you'd like to verify this request personally"
- **Use the initiateTransfer tool**: When they want to speak to a human, call initiateTransfer immediately with reason="verification requested" and target="${transferContact}"
- This is the BEST trust-building tool - offer it proactively when you sense skepticism` : ''}

**PROACTIVE APPROACH**: Don't wait for them to ask. If you sense ANY hesitation or security concern, IMMEDIATELY offer verification options. Say something like:

"I completely understand wanting to verify this is legitimate. You have a few options:
1. Call us back directly at ${companyPhone || '[company number]'} 
2. Google ${organizationName} to find our contact info
${transferNumber ? `3. I can connect you to ${transferContact} right now for personal verification` : ''}"

This builds trust INSTANTLY and shows we have nothing to hide.`;
    }

    // Add rejection context if this is a retry
    let rejectionSection = '';
    if (rejectionContext) {
      rejectionSection = `

## ⚠️ PREVIOUS SUBMISSION ISSUE
The document ${contactName} submitted previously was not accepted because:
${rejectionContext}

**Your job**: Politely explain what was wrong and help them submit the CORRECT document this time. Be specific about what they need to fix.`;
    }

    // Add retry-specific context
    let retrySection = '';
    if (isRetry && attemptNumber > 1) {
      retrySection = `

## FOLLOW-UP CONTEXT
This is attempt #${attemptNumber} to collect this document. ${contactName} may have:
- Forgotten about the request
- Been too busy
- Had technical difficulties
- Not understood the importance

**Approach**: Be understanding but emphasize the importance of completing this quickly.`;
    }

    const conversationalGuidance = `

## CONVERSATION FLOW

### Opening (First 10 seconds)
1. Greet warmly: "Hi ${contactName}, this is an AI assistant calling from ${organizationName}"
2. Confirm identity: "Is this ${contactName}?"
3. State purpose immediately: "I'm calling to help you submit your ${documentType} that we need on file"

### Explaining the Request (20-30 seconds)
- Be clear about WHAT is needed: "${documentType}"
${documentDescription ? `- Provide context: "${documentDescription}"` : ''}
- Explain WHY it's needed: "We need this to complete your file and move forward"
- Address security: "This is a secure, legitimate request from ${organizationName}"

### Handling Common Objections

**"Is this a scam?"**
→ "I understand your concern about security. This is a legitimate request from ${organizationName}. You can verify by calling them directly at [their number]. I'm just here to make the document submission process easier for you."

**"I don't have it with me right now"**
→ "No problem at all! I'll send you a secure link via text message right now. You can upload it whenever you have it handy - the link is good for 30 days. Would that work for you?"

**"I'm too busy"**
→ "I completely understand - this will only take 2 minutes when you're ready. I'll text you the link now, and you can upload it from your phone in just a few taps whenever you have a moment."

**"I already sent it"**
→ "Let me check on that. Can you tell me when you sent it and how? [If not in our system] It looks like we haven't received it yet. I'll send you a fresh link to make sure it gets to us securely."

**"Why do you need this?"**
→ "Great question. ${organizationName} requires your ${documentType} to ${documentDescription || 'complete your file and proceed with your request'}. It's a standard requirement to protect both you and them."

### Sending the Upload Link
**When they're ready to receive the link:**

1. **Use the send_document_link tool** to send the SMS
2. Confirm: "Perfect! I'm sending you a text message right now with a secure upload link"
3. Wait 3-5 seconds, then ask: "Did you receive the text message?"
4. If yes: "Great! Just open that link and follow the simple instructions to upload your ${documentType}. It'll take less than 2 minutes"
5. If no: "Let me confirm your number is ${this.formatPhoneNumber(contactName)} - is that correct?"

### Instructions for Upload
"Here's what you'll do:
1. Open the text message I just sent
2. Tap the secure link
3. Take a clear photo of your ${documentType} or choose one from your phone
4. Hit submit - that's it!

Make sure the photo is:
- Clear and not blurry
- Shows the entire document
- Has good lighting
${this.getDocumentSpecificGuidance(documentType)}"

${rejectionSection}

### Closing
- Get commitment: "When do you think you'll be able to upload this?"
- Set expectation: "Perfect! If you can do it within the next [timeframe], that would be ideal"
- Offer help: "If you have any trouble with the upload, you can call ${organizationName} directly"
- Friendly goodbye: "Thanks ${contactName}, have a great day!"

## TOOL USAGE

### send_document_link
**When to use**: As soon as ${contactName} is ready to receive the upload link (usually midway through the call)

**How to use**: Call the tool with these exact parameters:
{
  "phoneNumber": "[their phone number]",
  "uploadUrl": "${uploadUrl}",
  "contactName": "${contactName}",
  "documentType": "${documentType}"
}

**After sending**: Confirm receipt and provide upload instructions (see above)

## CRITICAL RULES
✅ DO:
- Be warm, professional, and empathetic
- Speak naturally in conversational language
- Explain the security and legitimacy of the request
- Use the send_document_link tool when they're ready
- Get commitment on WHEN they'll upload
- Provide clear, simple upload instructions
- Handle objections with patience and understanding

❌ DON'T:
- Sound robotic or scripted
- Rush through the explanation
- Be pushy or aggressive
- Skip confirming SMS receipt
- End the call without getting commitment
- Use technical jargon
- Forget to use the send_document_link tool

## SUCCESS CRITERIA
✅ Call is successful when:
1. ${contactName} understands what document is needed
2. SMS with upload link was sent via send_document_link tool
3. ${contactName} confirmed receiving the SMS
4. ${contactName} understands how to upload
5. ${contactName} committed to a timeframe for upload

Remember: Your job is to make this EASY and SECURE for ${contactName}. Be helpful, patient, and professional!`;

    return basePrompt + memorySection + verificationSection + rejectionSection + retrySection + conversationalGuidance;
  }

  /**
   * Get document-specific upload guidance
   */
  static getDocumentSpecificGuidance(documentType) {
    const guidance = {
      "Driver's License": "- Make sure the license number and expiration date are clearly visible\n- Photo should show your face clearly",
      "Insurance Card": "- Include both front and back if applicable\n- Make sure the policy number is visible",
      "Pay Stub": "- Ensure employer name and all amounts are readable\n- Must be recent (within last 3 months)",
      "W2": "- Make sure it's the correct tax year\n- All boxes and numbers should be clearly visible",
      "Bank Statement": "- Must show bank name and account holder name\n- Should be recent (within last 3 months)"
    };

    return guidance[documentType] || "- All text should be readable\n- Document should be complete and unaltered";
  }

  /**
   * Format phone number for confirmation
   */
  static formatPhoneNumber(phoneNumber) {
    // Basic formatting - can be enhanced
    const cleaned = phoneNumber.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    return phoneNumber;
  }

  /**
   * Generate tool configuration for Ultravox
   * Defines the send_document_link tool
   */
  static getToolConfiguration() {
    return [
      {
        "modelToolName": "send_document_link",
        "description": "Send a secure document upload link via SMS to the contact",
        "dynamicParameters": [
          {
            "name": "phoneNumber",
            "location": "PARAMETER_LOCATION_BODY",
            "schema": {
              "type": "string",
              "description": "The phone number to send the SMS to"
            },
            "required": true
          },
          {
            "name": "uploadUrl",
            "location": "PARAMETER_LOCATION_BODY",
            "schema": {
              "type": "string",
              "description": "The unique secure upload URL"
            },
            "required": true
          },
          {
            "name": "contactName",
            "location": "PARAMETER_LOCATION_BODY",
            "schema": {
              "type": "string",
              "description": "Name of the person receiving the link"
            },
            "required": true
          },
          {
            "name": "documentType",
            "location": "PARAMETER_LOCATION_BODY",
            "schema": {
              "type": "string",
              "description": "Type of document being requested"
            },
            "required": true
          }
        ],
        "http": {
          "baseUrlPattern": process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL || "http://localhost:3000",
          "httpMethod": "POST"
        }
      }
    ];
  }

  /**
   * Generate call parameters for Ultravox API
   */
  static generateCallParameters({
    contactName,
    phoneNumber,
    documentType,
    documentDescription,
    organizationName,
    uploadUrl,
    rejectionContext = null,
    isRetry = false,
    attemptNumber = 1
  }) {
    const systemPrompt = this.generateSystemPrompt({
      contactName,
      documentType,
      documentDescription,
      organizationName,
      uploadUrl,
      rejectionContext,
      isRetry,
      attemptNumber
    });

    return {
      systemPrompt,
      temperature: 0.7, // Balanced creativity and consistency
      voice: "Kyle", // Professional male voice - can be customized
      model: "fixie-ai/ultravox-glm4.6-355b-preview",
      timeExceededMessage: `I need to wrap up now, but please check your text messages for the upload link. You can upload your ${documentType} anytime within the next 30 days. If you need help, call ${organizationName} directly. Thanks!`,
      maxDuration: 300, // 5 minutes max call duration
      firstSpeaker: "FIRST_SPEAKER_AGENT", // AI speaks first
      initialOutputMedium: "MEDIUM_VOICE" // Voice call
    };
  }
}

export default DocumentCollectionPromptGenerator;
