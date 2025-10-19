import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { CloudIcon, CheckCircleIcon, XCircleIcon, Cog6ToothIcon, DocumentTextIcon } from '@heroicons/react/24/outline';

interface Organization {
  id: string;
  name: string;
  salesforce_connected?: boolean;
}

interface AIAgent {
  agent_id: number;
  name: string;
  job_description: string;
}

interface FieldMapping {
  intakeField: string;
  salesforceField: string;
}

interface IntegrationConfig {
  id?: string;
  ai_agent_id: number;
  salesforce_object_type: string;
  field_mappings: Record<string, string>;
  is_active: boolean;
}

export default function SalesforceConfigMaster() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [sfStatus, setSfStatus] = useState<any>(null);
  const [agents, setAgents] = useState<AIAgent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<number | null>(null);
  const [objectType, setObjectType] = useState<string>('Lead');
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([
    { intakeField: 'full_name', salesforceField: 'LastName' },
  ]);
  const [loading, setLoading] = useState(false);

  // Load organizations
  useEffect(() => {
    fetchOrganizations();
  }, []);

  // Load Salesforce status when org is selected
  useEffect(() => {
    if (selectedOrg) {
      fetchSalesforceStatus();
      fetchAgents();
    }
  }, [selectedOrg]);

  const fetchOrganizations = async () => {
    try {
      const response = await fetch('/api/v1/admin/master-organizations', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        }
      });
      const data = await response.json();
      setOrganizations(data.data || []);
    } catch (error) {
      console.error('[SalesforceConfigMaster] Error fetching organizations:', error);
    }
  };

  const fetchSalesforceStatus = async () => {
    try {
      const response = await fetch(`/api/v1/salesforce/admin/status?organizationId=${selectedOrg}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'X-Organization-ID': selectedOrg,
          'Content-Type': 'application/json'
        }
      });
      const data = await response.json();
      setSfStatus(data);
    } catch (error) {
      console.error('[SalesforceConfigMaster] Error fetching Salesforce status:', error);
      setSfStatus({ connected: false });
    }
  };

  const fetchAgents = async () => {
    try {
      const response = await fetch(`/api/v1/agents?organization_id=${selectedOrg}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'X-Organization-ID': selectedOrg
        }
      });
      const data = await response.json();
      setAgents(data.data || []);
    } catch (error) {
      console.error('[SalesforceConfigMaster] Error fetching agents:', error);
    }
  };

  const addFieldMapping = () => {
    setFieldMappings([...fieldMappings, { intakeField: '', salesforceField: '' }]);
  };

  const removeFieldMapping = (index: number) => {
    setFieldMappings(fieldMappings.filter((_, i) => i !== index));
  };

  const updateFieldMapping = (index: number, field: 'intakeField' | 'salesforceField', value: string) => {
    const updated = [...fieldMappings];
    updated[index][field] = value;
    setFieldMappings(updated);
  };

  const saveConfiguration = async () => {
    if (!selectedAgent) {
      alert('Please select an AI agent');
      return;
    }

    setLoading(true);
    try {
      const mappingsObject = fieldMappings.reduce((acc, mapping) => {
        if (mapping.intakeField && mapping.salesforceField) {
          acc[mapping.intakeField] = mapping.salesforceField;
        }
        return acc;
      }, {} as Record<string, string>);

      const response = await fetch('/api/v1/salesforce/admin/integrations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'X-Organization-ID': selectedOrg,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organizationId: selectedOrg,
          receptionistId: selectedAgent.toString(),
          salesforceObject: objectType,
          fieldMappings: mappingsObject,
          isEnabled: true
        })
      });

      if (response.ok) {
        alert('Configuration saved successfully!');
      } else {
        const error = await response.json();
        alert(`Error: ${error.error || 'Failed to save configuration'}`);
      }
    } catch (error) {
      console.error('[SalesforceConfigMaster] Error saving configuration:', error);
      alert('Error saving configuration');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-8">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-4xl font-bold text-white mb-2">Salesforce Integration - Master Admin</h1>
          <p className="text-purple-200">Configure Salesforce field mappings for any organization</p>
        </motion.div>

        {/* Organization Selector */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-6 border border-white/20"
        >
          <label className="block text-white font-semibold mb-3">Select Organization</label>
          <select
            value={selectedOrg}
            onChange={(e) => setSelectedOrg(e.target.value)}
            className="w-full px-4 py-3 bg-slate-800 text-white rounded-lg border border-purple-500/30 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
          >
            <option value="">-- Select Organization --</option>
            {organizations.map(org => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        </motion.div>

        {selectedOrg && (
          <>
            {/* Salesforce Connection Status */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-6 border border-white/20"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-semibold text-white flex items-center gap-2">
                  <CloudIcon className="w-6 h-6 text-purple-400" />
                  Salesforce Connection
                </h2>
                {sfStatus?.connected ? (
                  <div className="flex items-center gap-2 text-green-400">
                    <CheckCircleIcon className="w-6 h-6" />
                    <span>Connected</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-red-400">
                    <XCircleIcon className="w-6 h-6" />
                    <span>Not Connected</span>
                  </div>
                )}
              </div>

              {sfStatus?.connected && sfStatus?.instanceUrl && (
                <div className="text-purple-200">
                  <p><strong>Instance:</strong> {sfStatus.instanceUrl}</p>
                  {sfStatus.lastSync && (
                    <p className="text-sm text-purple-300 mt-1">
                      Last synced: {new Date(sfStatus.lastSync).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {!sfStatus?.connected && (
                <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                  <p className="text-yellow-200 text-sm">
                    This organization needs to connect their Salesforce account before you can configure field mappings.
                    They can do this in their Organization Admin Panel → Integrations tab.
                  </p>
                </div>
              )}
            </motion.div>

            {sfStatus?.connected && (
              <>
                {/* AI Agent Selector */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-6 border border-white/20"
                >
                  <h2 className="text-2xl font-semibold text-white mb-4 flex items-center gap-2">
                    <Cog6ToothIcon className="w-6 h-6 text-purple-400" />
                    Configure AI Agent Integration
                  </h2>

                  <label className="block text-white font-semibold mb-3">Select AI Agent / Receptionist</label>
                  <select
                    value={selectedAgent || ''}
                    onChange={(e) => setSelectedAgent(Number(e.target.value))}
                    className="w-full px-4 py-3 bg-slate-800 text-white rounded-lg border border-purple-500/30 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all mb-6"
                  >
                    <option value="">-- Select AI Agent --</option>
                    {agents.map(agent => (
                      <option key={agent.agent_id} value={agent.agent_id}>
                        {agent.name} - {agent.job_description}
                      </option>
                    ))}
                  </select>

                  {selectedAgent && (
                    <>
                      <label className="block text-white font-semibold mb-3">Salesforce Object Type</label>
                      <select
                        value={objectType}
                        onChange={(e) => setObjectType(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-800 text-white rounded-lg border border-purple-500/30 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                      >
                        <option value="Lead">Lead</option>
                        <option value="Account">Account (Person)</option>
                        <option value="Intake__c">Intake (Custom Object)</option>
                      </select>

                      <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                        <p className="text-blue-200 text-sm">
                          <strong>Mike Morse Law Firm Setup:</strong> Use "Intake__c" for full intakes, "Lead" for partial intakes that need follow-up.
                        </p>
                      </div>
                    </>
                  )}
                </motion.div>

                {selectedAgent && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-6 border border-white/20"
                  >
                    <h2 className="text-2xl font-semibold text-white mb-4 flex items-center gap-2">
                      <DocumentTextIcon className="w-6 h-6 text-purple-400" />
                      Field Mappings
                    </h2>

                    <div className="space-y-4">
                      {fieldMappings.map((mapping, index) => (
                        <div key={index} className="flex gap-4 items-center">
                          <div className="flex-1">
                            <label className="block text-purple-200 text-sm mb-2">Intake Field (from AI)</label>
                            <input
                              type="text"
                              value={mapping.intakeField}
                              onChange={(e) => updateFieldMapping(index, 'intakeField', e.target.value)}
                              placeholder="e.g., full_name"
                              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-purple-500/30 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                            />
                          </div>

                          <div className="text-purple-400 text-2xl pt-6">→</div>

                          <div className="flex-1">
                            <label className="block text-purple-200 text-sm mb-2">Salesforce Field</label>
                            <input
                              type="text"
                              value={mapping.salesforceField}
                              onChange={(e) => updateFieldMapping(index, 'salesforceField', e.target.value)}
                              placeholder="e.g., LastName"
                              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-purple-500/30 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                            />
                          </div>

                          <button
                            onClick={() => removeFieldMapping(index)}
                            className="mt-6 px-4 py-2 bg-red-500/20 text-red-300 rounded-lg hover:bg-red-500/30 transition-all"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={addFieldMapping}
                      className="mt-6 px-6 py-3 bg-purple-500/20 text-purple-300 rounded-lg hover:bg-purple-500/30 transition-all border border-purple-500/30"
                    >
                      + Add Field Mapping
                    </button>

                    <div className="mt-8 flex justify-end gap-4">
                      <button
                        onClick={saveConfiguration}
                        disabled={loading}
                        className="px-8 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg font-semibold hover:from-purple-600 hover:to-pink-600 transition-all disabled:opacity-50"
                      >
                        {loading ? 'Saving...' : 'Save Configuration'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </>
            )}
          </>
        )}

        {!selectedOrg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-center py-16"
          >
            <CloudIcon className="w-20 h-20 text-purple-400/50 mx-auto mb-4" />
            <p className="text-purple-200 text-lg">Select an organization to configure Salesforce integration</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
