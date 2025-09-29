const { createClient } = require('@supabase/supabase-js');

class IndustryTemplateService {
  constructor() {
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        }
      }
    );
  }

  async getTemplatesByIndustry(industry) {
    console.log('[IndustryTemplateService] Getting templates for industry:', industry);
    
    try {
      const { data, error } = await this.supabase
        .from('industry_templates')
        .select('*')
        .eq('industry', industry)
        .eq('is_active', true)
        .order('template_name');

      if (error) {
        console.error('[IndustryTemplateService] Error fetching templates:', error);
        throw new Error(`Failed to fetch industry templates: ${error.message}`);
      }

      console.log(`[IndustryTemplateService] Found ${data?.length || 0} templates for ${industry}`);
      return data || [];
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  async getAllIndustries() {
    console.log('[IndustryTemplateService] Getting all available industries');
    
    try {
      const { data, error } = await this.supabase
        .from('industry_templates')
        .select('industry')
        .eq('is_active', true)
        .group('industry');

      if (error) {
        console.error('[IndustryTemplateService] Error fetching industries:', error);
        throw new Error(`Failed to fetch industries: ${error.message}`);
      }

      const industries = [...new Set(data?.map(item => item.industry) || [])];
      console.log(`[IndustryTemplateService] Found ${industries.length} industries:`, industries);
      return industries;
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  async getTemplateById(templateId) {
    console.log('[IndustryTemplateService] Getting template by ID:', templateId);
    
    try {
      const { data, error } = await this.supabase
        .from('industry_templates')
        .select('*')
        .eq('id', templateId)
        .eq('is_active', true)
        .single();

      if (error) {
        console.error('[IndustryTemplateService] Error fetching template:', error);
        throw new Error(`Failed to fetch template: ${error.message}`);
      }

      console.log('[IndustryTemplateService] Found template:', data?.template_name);
      return data;
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  async createTemplate(templateData) {
    console.log('[IndustryTemplateService] Creating new template:', templateData.template_name);
    
    try {
      const { data, error } = await this.supabase
        .from('industry_templates')
        .insert([{
          industry: templateData.industry,
          template_name: templateData.template_name,
          description: templateData.description,
          recommended_fields: templateData.recommended_fields || [],
          sample_deals: templateData.sample_deals || [],
          call_structure_tips: templateData.call_structure_tips || [],
          is_active: true
        }])
        .select()
        .single();

      if (error) {
        console.error('[IndustryTemplateService] Error creating template:', error);
        throw new Error(`Failed to create template: ${error.message}`);
      }

      console.log('[IndustryTemplateService] Template created successfully:', data.id);
      return data;
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  async updateTemplate(templateId, templateData) {
    console.log('[IndustryTemplateService] Updating template:', templateId);
    
    try {
      const updateData = {
        ...templateData,
        updated_at: new Date().toISOString()
      };
      
      const { data, error } = await this.supabase
        .from('industry_templates')
        .update(updateData)
        .eq('id', templateId)
        .select()
        .single();

      if (error) {
        console.error('[IndustryTemplateService] Error updating template:', error);
        throw new Error(`Failed to update template: ${error.message}`);
      }

      console.log('[IndustryTemplateService] Template updated successfully');
      return data;
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  async deactivateTemplate(templateId) {
    console.log('[IndustryTemplateService] Deactivating template:', templateId);
    
    try {
      const { data, error } = await this.supabase
        .from('industry_templates')
        .update({ 
          is_active: false, 
          updated_at: new Date().toISOString() 
        })
        .eq('id', templateId)
        .select()
        .single();

      if (error) {
        console.error('[IndustryTemplateService] Error deactivating template:', error);
        throw new Error(`Failed to deactivate template: ${error.message}`);
      }

      console.log('[IndustryTemplateService] Template deactivated successfully');
      return data;
    } catch (error) {
      console.error('[IndustryTemplateService] Service error:', error);
      throw error;
    }
  }

  // Helper method to get field recommendations for dynamic form building
  generateFormFields(industry, templateId = null) {
    console.log('[IndustryTemplateService] Generating form fields for industry:', industry);
    
    // Base fields that every campaign needs
    const baseFields = [
      {
        field: 'campaign_name',
        label: 'Campaign Name',
        type: 'text',
        required: true,
        placeholder: 'Enter a descriptive name for your campaign'
      },
      {
        field: 'campaign_description',
        label: 'Campaign Description',
        type: 'textarea',
        required: false,
        placeholder: 'Describe the goals and approach for this campaign'
      },
      {
        field: 'target_audience',
        label: 'Target Audience',
        type: 'textarea',
        required: true,
        placeholder: 'Describe who you want to reach with this campaign'
      }
    ];

    // Industry-specific fields will be loaded from templates
    // This is a fallback structure if no template is found
    const industryDefaults = {
      marijuana_dispensary: [
        {
          field: 'deal_type',
          label: 'Deal Type',
          type: 'select',
          options: ['BOGO', 'Percentage Off', 'Dollar Amount Off', 'New Customer Special'],
          required: true
        },
        {
          field: 'product_category',
          label: 'Product Category',
          type: 'select',
          options: ['Flower', 'Edibles', 'Concentrates', 'Vapes', 'Accessories'],
          required: false
        }
      ],
      mortgage: [
        {
          field: 'loan_type',
          label: 'Loan Type',
          type: 'select',
          options: ['Purchase', 'Refinance', 'Cash-Out Refinance', 'HELOC'],
          required: true
        },
        {
          field: 'rate_offer',
          label: 'Special Rate Offer',
          type: 'text',
          placeholder: 'e.g., 6.5% APR',
          required: false
        }
      ],
      law_firm: [
        {
          field: 'practice_area',
          label: 'Practice Area',
          type: 'select',
          options: ['Personal Injury', 'Family Law', 'Criminal Defense', 'Estate Planning', 'Business Law'],
          required: true
        },
        {
          field: 'consultation_offer',
          label: 'Consultation Offer',
          type: 'select',
          options: ['Free Consultation', 'Discounted Rate', 'No Win No Fee'],
          required: true
        }
      ]
    };

    const industryFields = industryDefaults[industry] || [];
    
    return {
      baseFields,
      industryFields,
      allFields: [...baseFields, ...industryFields]
    };
  }
}

module.exports = IndustryTemplateService;