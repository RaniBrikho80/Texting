import OpenAI from 'openai';
import Papa from 'papaparse';
import xlsx from 'xlsx';

// Using OpenRouter API with OpenAI client library - fully compatible!
// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
  defaultHeaders: {
    'HTTP-Referer': process.env.APP_BASE_URL || 'https://lojiq.ai',
    'X-Title': 'lojiq AI Lead Parser'
  }
});

class AILeadParsingService {
  constructor() {
    this.supportedMimeTypes = new Set([
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/tab-separated-values',
      'text/plain'
    ]);
  }

  async parseLeadList(fileBuffer, fileName, mimeType) {
    console.log(`[AILeadParsingService] Starting AI parsing for file: ${fileName}, type: ${mimeType}`);
    
    let rawRowCount = 0;
    let validLeadCount = 0;
    let invalidLeadCount = 0;
    let fallbackUsed = false;
    let aiConfidence = 'unknown';
    let warnings = [];
    
    try {
      // Step 1: Extract raw text/data from file
      const rawData = await this.extractFileData(fileBuffer, fileName, mimeType);
      rawRowCount = rawData.length;
      
      if (rawRowCount === 0) {
        warnings.push('No data rows found in file (empty or header-only)');
        return this.createParseResult([], rawRowCount, 0, 0, fileName, true, 'low', warnings);
      }
      
      if (rawRowCount > 50000) {
        warnings.push(`Large file detected (${rawRowCount} rows). Processing may take longer.`);
      }
      
      // Step 2: Use AI to intelligently parse and structure the data
      const { parsedLeads, metadata } = await this.aiParseLeadsWithMetadata(rawData, fileName);
      
      validLeadCount = parsedLeads.length;
      invalidLeadCount = rawRowCount - validLeadCount;
      fallbackUsed = metadata.fallbackUsed || false;
      aiConfidence = metadata.confidence || 'medium';
      
      if (metadata.warnings) {
        warnings.push(...metadata.warnings);
      }
      
      console.log(`[AILeadParsingService] Successfully parsed ${validLeadCount}/${rawRowCount} leads from ${fileName}`);
      
      return this.createParseResult(parsedLeads, rawRowCount, validLeadCount, invalidLeadCount, fileName, fallbackUsed, aiConfidence, warnings);
      
    } catch (error) {
      console.error(`[AILeadParsingService] Error parsing file ${fileName}:`, error);
      
      // Return structured error response
      return {
        success: false,
        error: `Failed to parse lead list: ${error.message}`,
        leads: [],
        metadata: {
          fileName,
          rawRowCount,
          validLeadCount: 0,
          invalidLeadCount: rawRowCount,
          fallbackUsed: true,
          confidence: 'none',
          warnings: [...warnings, error.message],
          parsedAt: new Date().toISOString()
        }
      };
    }
  }

  createParseResult(leads, rawRowCount, validLeadCount, invalidLeadCount, fileName, fallbackUsed, confidence, warnings) {
    return {
      success: true,
      leads,
      metadata: {
        fileName,
        totalCount: leads.length,
        rawRowCount,
        validLeadCount,
        invalidLeadCount,
        fallbackUsed,
        confidence,
        warnings,
        parsedAt: new Date().toISOString(),
        processingMethod: fallbackUsed ? 'heuristic_fallback' : 'ai_schema_mapping'
      }
    };
  }

  async extractFileData(fileBuffer, fileName, mimeType) {
    const fileExtension = fileName.toLowerCase().split('.').pop();
    
    switch (fileExtension) {
      case 'csv':
        return this.parseCsv(fileBuffer.toString('utf8'));
      
      case 'xlsx':
      case 'xls':
        return this.parseExcel(fileBuffer);
      
      case 'tsv':
        return this.parseTsv(fileBuffer.toString('utf8'));
      
      case 'txt':
        return this.parseText(fileBuffer.toString('utf8'));
      
      default:
        // Try to parse as CSV if uncertain
        try {
          return this.parseCsv(fileBuffer.toString('utf8'));
        } catch {
          throw new Error(`Unsupported file format: ${fileExtension}`);
        }
    }
  }

  parseCsv(csvText) {
    const result = Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim()
    });
    
    if (result.errors.length > 0) {
      console.warn('[AILeadParsingService] CSV parsing warnings:', result.errors);
    }
    
    return result.data;
  }

  parseExcel(buffer) {
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    
    return xlsx.utils.sheet_to_json(worksheet, {
      raw: false,
      defval: ''
    });
  }

  parseTsv(tsvText) {
    const result = Papa.parse(tsvText, {
      header: true,
      delimiter: '\t',
      skipEmptyLines: true,
      transformHeader: (header) => header.trim()
    });
    
    return result.data;
  }

  parseText(textContent) {
    // For plain text, try to detect structure
    const lines = textContent.split('\n').filter(line => line.trim());
    
    // Try CSV parsing first
    try {
      return this.parseCsv(textContent);
    } catch {
      // If CSV fails, treat each line as a potential lead
      return lines.map((line, index) => ({
        raw_line: line.trim(),
        line_number: index + 1
      }));
    }
  }

  async aiParseLeadsWithMetadata(rawData, fileName) {
    if (!rawData || rawData.length === 0) {
      throw new Error('No data found in file');
    }

    // Scalable approach: Use AI only for schema inference from a small sample
    const sampleSize = Math.min(15, rawData.length); // Max 15 rows for schema inference
    const sampleData = rawData.slice(0, sampleSize);
    
    console.log(`[AILeadParsingService] Using AI to analyze schema from ${sampleSize} sample rows out of ${rawData.length} total rows`);
    
    const prompt = `Analyze this lead list sample and create a mapping schema. Return ONLY a JSON object with column mapping rules.

Sample data from "${fileName}":
${JSON.stringify(sampleData, null, 2)}

MAPPING RULES:
1. Each source column can only map to ONE target field (no duplicates)
2. If only a full name column exists (like "Name"), map it to firstName and set lastName to null
3. Prefer separate firstName/lastName columns when both exist
4. Use exact column names as they appear in the data

Identify which columns contain:
- firstName (first name variations)
- lastName (last name variations) 
- phoneNumber (phone/tel variations)
- emailAddress (email variations)
- companyName (company/business variations)
- address (address/location variations)

Return a JSON mapping object like this:
{
  "columnMappings": {
    "firstName": "detected_column_name_or_null",
    "lastName": "detected_column_name_or_null",
    "phoneNumber": "detected_column_name_or_null", 
    "emailAddress": "detected_column_name_or_null",
    "companyName": "detected_column_name_or_null",
    "address": "detected_column_name_or_null"
  },
  "confidence": "high|medium|low",
  "notes": "brief factual note about data structure only if needed"
}`;

    try {
      const response = await openai.chat.completions.create({
        model: "anthropic/claude-sonnet-4-5-20250514", // Using Claude Sonnet 4.5 via OpenRouter
        messages: [
          {
            role: "system",
            content: "You are a data schema expert. Analyze column structures and return only valid JSON mapping objects. No explanations."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        response_format: { type: "json_object" },
        max_tokens: 1000 // Much smaller since we're only getting schema
      });

      const aiResponse = response.choices[0].message.content;
      console.log('[AILeadParsingService] AI schema mapping response received');
      
      let mappingResult;
      try {
        mappingResult = JSON.parse(aiResponse);
      } catch (parseError) {
        console.error('[AILeadParsingService] Schema JSON parse error:', parseError);
        throw new Error('AI returned invalid schema JSON format');
      }

      // Apply the AI-determined mapping to the full dataset locally
      const mappedLeads = this.applyColumnMappingToDataset(rawData, mappingResult.columnMappings);
      const validatedLeads = this.validateAndCleanLeads(mappedLeads);
      
      console.log(`[AILeadParsingService] Applied AI schema mapping to ${rawData.length} rows, got ${validatedLeads.length} valid leads`);
      
      // Only show AI notes as warnings when confidence is low or fallback was used
      const shouldShowNotes = (mappingResult.confidence === 'low') || 
                              (mappingResult.confidence === 'medium' && mappingResult.notes && 
                               mappingResult.notes.includes('required'));
      
      return {
        parsedLeads: validatedLeads,
        metadata: {
          fallbackUsed: false,
          confidence: mappingResult.confidence || 'medium',
          warnings: shouldShowNotes && mappingResult.notes ? [mappingResult.notes] : [],
          columnMappings: mappingResult.columnMappings,
          processingMethod: 'ai_schema_mapping'
        }
      };

    } catch (error) {
      console.error('[AILeadParsingService] AI schema inference error:', error);
      
      // Fallback: try to extract basic info using simple heuristics
      console.log('[AILeadParsingService] Attempting fallback parsing...');
      const fallbackLeads = this.fallbackParsing(rawData);
      
      return {
        parsedLeads: fallbackLeads,
        metadata: {
          fallbackUsed: true,
          confidence: 'low',
          warnings: [`AI parsing failed: ${error.message}`, 'Using heuristic fallback parsing'],
          processingMethod: 'heuristic_fallback'
        }
      };
    }
  }

  /**
   * Split a full name into first and last name components
   * Handles various formats like "Last, First", "First Last", "First Middle Last", etc.
   */
  splitFullName(fullName) {
    if (!fullName || typeof fullName !== 'string') {
      return { firstName: '', lastName: '' };
    }
    
    const trimmed = fullName.trim();
    
    // Handle "Last, First" format
    if (trimmed.includes(',')) {
      const parts = trimmed.split(',').map(part => part.trim());
      return {
        firstName: parts[1] || '',
        lastName: parts[0] || ''
      };
    }
    
    // Handle space-separated names
    const nameParts = trimmed.split(/\s+/).filter(part => part.length > 0);
    
    if (nameParts.length === 0) {
      return { firstName: '', lastName: '' };
    } else if (nameParts.length === 1) {
      // Single name - assign to firstName
      return { firstName: nameParts[0], lastName: '' };
    } else if (nameParts.length === 2) {
      // First Last
      return { firstName: nameParts[0], lastName: nameParts[1] };
    } else {
      // First Middle... Last
      return { 
        firstName: nameParts[0], 
        lastName: nameParts[nameParts.length - 1] 
      };
    }
  }

  applyColumnMappingToDataset(rawData, columnMappings) {
    console.log('[AILeadParsingService] Applying column mappings:', columnMappings);
    
    // Detect collision: if firstName and lastName map to the same source column
    const nameCollision = columnMappings.firstName && 
                         columnMappings.lastName && 
                         columnMappings.firstName === columnMappings.lastName;
    
    if (nameCollision) {
      console.log('[AILeadParsingService] Detected name collision - same source for firstName and lastName, will split full name');
    }
    
    return rawData.map((row, index) => {
      const mappedRow = {};
      
      // Handle name collision case
      if (nameCollision) {
        const fullNameSource = columnMappings.firstName;
        const fullNameValue = row[fullNameSource] || '';
        const { firstName, lastName } = this.splitFullName(fullNameValue);
        
        mappedRow.firstName = firstName;
        mappedRow.lastName = lastName;
        
        // Apply all other mappings except firstName and lastName
        Object.keys(columnMappings).forEach(targetField => {
          if (targetField !== 'firstName' && targetField !== 'lastName') {
            const sourceColumn = columnMappings[targetField];
            if (sourceColumn && row[sourceColumn] !== undefined) {
              mappedRow[targetField] = row[sourceColumn];
            } else {
              mappedRow[targetField] = '';
            }
          }
        });
      } else {
        // Normal mapping - no collision
        Object.keys(columnMappings).forEach(targetField => {
          const sourceColumn = columnMappings[targetField];
          if (sourceColumn && row[sourceColumn] !== undefined) {
            mappedRow[targetField] = row[sourceColumn];
          } else {
            mappedRow[targetField] = '';
          }
        });
      }
      
      // Include original row data as notes for fallback
      mappedRow.originalData = JSON.stringify(row);
      
      return mappedRow;
    });
  }

  validateAndCleanLeads(leads) {
    if (!Array.isArray(leads)) {
      throw new Error('Expected array of leads');
    }

    return leads.map((lead, index) => {
      // Ensure all required fields exist
      const cleaned = {
        firstName: this.cleanString(lead.firstName || lead.first_name || lead.fname || ''),
        lastName: this.cleanString(lead.lastName || lead.last_name || lead.lname || ''),
        phoneNumber: this.cleanPhoneNumber(lead.phoneNumber || lead.phone || lead.tel || lead.telephone || ''),
        emailAddress: this.cleanEmail(lead.emailAddress || lead.email || lead.mail || ''),
        companyName: this.cleanString(lead.companyName || lead.company || lead.business || ''),
        address: this.cleanString(lead.address || lead.location || lead.addr || ''),
        notes: this.cleanString(lead.notes || lead.comments || lead.additional || '')
      };

      // Ensure at least name or phone exists
      if (!cleaned.firstName && !cleaned.lastName && !cleaned.phoneNumber) {
        console.warn(`[AILeadParsingService] Lead ${index + 1} has no name or phone, skipping`);
        return null;
      }

      return cleaned;
    }).filter(lead => lead !== null);
  }

  fallbackParsing(rawData) {
    // Simple heuristic-based parsing as fallback
    return rawData.map((row, index) => {
      const keys = Object.keys(row);
      
      return {
        firstName: this.extractByPattern(row, ['first', 'fname', 'f_name']) || '',
        lastName: this.extractByPattern(row, ['last', 'lname', 'l_name', 'surname']) || '',
        phoneNumber: this.cleanPhoneNumber(this.extractByPattern(row, ['phone', 'tel', 'telephone', 'mobile', 'cell']) || ''),
        emailAddress: this.cleanEmail(this.extractByPattern(row, ['email', 'mail', 'e_mail']) || ''),
        companyName: this.extractByPattern(row, ['company', 'business', 'org', 'organization']) || '',
        address: this.extractByPattern(row, ['address', 'addr', 'location', 'street']) || '',
        notes: `Original data: ${JSON.stringify(row)}`
      };
    }).filter(lead => lead.firstName || lead.lastName || lead.phoneNumber);
  }

  extractByPattern(row, patterns) {
    for (const pattern of patterns) {
      for (const key of Object.keys(row)) {
        if (key.toLowerCase().includes(pattern)) {
          return row[key];
        }
      }
    }
    return null;
  }

  cleanString(str) {
    if (!str) return '';
    return str.toString().trim();
  }

  cleanPhoneNumber(phone) {
    if (!phone) return '';
    
    // Remove all non-digit characters except + for international
    const cleaned = phone.toString().replace(/[^\d+]/g, '');
    
    // Basic US phone number formatting
    if (cleaned.length === 10) {
      return `+1${cleaned}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+${cleaned}`;
    }
    
    return cleaned;
  }

  cleanEmail(email) {
    if (!email) return '';
    
    const cleaned = email.toString().toLowerCase().trim();
    
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(cleaned) ? cleaned : '';
  }

  isFileSupported(mimeType) {
    return this.supportedMimeTypes.has(mimeType);
  }
}

export default AILeadParsingService;