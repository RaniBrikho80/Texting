import React, { useState } from 'react';
import { Key, Save, Eye, EyeOff, CheckCircle } from 'lucide-react';

interface APIKeys {
  twilioAccountSid: string;
  twilioAuthToken: string;
  telnyx: string;
  stripeSecret: string;
  openRouter: string;
  supabase: string;
}

export function Settings() {
  const [apiKeys, setApiKeys] = useState<APIKeys>({
    twilioAccountSid: '',
    twilioAuthToken: '',
    telnyx: '',
    stripeSecret: '',
    openRouter: '',
    supabase: ''
  });

  const [showKeys, setShowKeys] = useState<{ [key: string]: boolean }>({});
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    // Stub - doesn't actually persist
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const toggleKeyVisibility = (keyName: string) => {
    setShowKeys(prev => ({
      ...prev,
      [keyName]: !prev[keyName]
    }));
  };

  const maskKey = (key: string) => {
    if (!key) return '';
    if (key.length <= 8) return '••••••••';
    return key.substring(0, 4) + '••••••••' + key.substring(key.length - 4);
  };

  const apiKeyFields = [
    { key: 'twilioAccountSid', label: 'Twilio Account SID', placeholder: 'AC...' },
    { key: 'twilioAuthToken', label: 'Twilio Auth Token', placeholder: 'Enter your Twilio auth token' },
    { key: 'telnyx', label: 'Telnyx API Key', placeholder: 'Enter your Telnyx API key' },
    { key: 'stripeSecret', label: 'Stripe Secret Key', placeholder: 'sk_...' },
    { key: 'openRouter', label: 'OpenRouter API Key', placeholder: 'Enter your OpenRouter key' },
    { key: 'supabase', label: 'Supabase Service Key', placeholder: 'Enter your Supabase service key' }
  ];

  return (
    <div className="h-full p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-theme-primary">Settings</h1>
          <p className="text-theme-secondary">Manage API keys and integrations</p>
        </div>

        {/* Success Toast */}
        {saved && (
          <div className="fixed top-4 right-4 bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-2 z-50">
            <CheckCircle className="w-5 h-5" />
            Settings saved successfully!
          </div>
        )}

        {/* API Keys Section */}
        <div className="surface-card rounded-lg border border-theme shadow-md shadow-purple-500/20">
          <div className="p-6 border-b border-theme">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center">
                <Key className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-theme-primary">API Keys & Integrations</h2>
                <p className="text-theme-secondary">Configure your service integrations</p>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {apiKeyFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-theme-secondary mb-2">
                    {field.label}
                  </label>
                  <div className="relative">
                    <input
                      type={showKeys[field.key] ? 'text' : 'password'}
                      value={apiKeys[field.key as keyof APIKeys]}
                      onChange={(e) => setApiKeys(prev => ({
                        ...prev,
                        [field.key]: e.target.value
                      }))}
                      placeholder={field.placeholder}
                      className="w-full px-3 py-2 pr-10 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary"
                    />
                    <button
                      type="button"
                      onClick={() => toggleKeyVisibility(field.key)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-tertiary hover:text-theme-primary"
                    >
                      {showKeys[field.key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  
                  {apiKeys[field.key as keyof APIKeys] && !showKeys[field.key] && (
                    <p className="text-xs text-theme-tertiary mt-1 font-mono">
                      {maskKey(apiKeys[field.key as keyof APIKeys])}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Save Button */}
            <div className="mt-8 flex justify-end">
              <button
                onClick={handleSave}
                className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors shadow-md shadow-purple-500/20"
              >
                <Save className="w-4 h-4" />
                Save Settings
              </button>
            </div>
          </div>
        </div>

        {/* Integration Status */}
        <div className="mt-8 surface-card rounded-lg border border-theme shadow-md shadow-purple-500/20">
          <div className="p-6 border-b border-theme">
            <h2 className="text-xl font-semibold text-theme-primary">Integration Status</h2>
            <p className="text-theme-secondary">Current status of your integrations</p>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { name: 'Twilio', status: 'connected', color: 'green' },
                { name: 'Telnyx', status: 'disconnected', color: 'red' },
                { name: 'Stripe', status: 'connected', color: 'green' },
                { name: 'OpenRouter', status: 'connected', color: 'green' },
                { name: 'Supabase', status: 'connected', color: 'green' },
                { name: 'Webhooks', status: 'pending', color: 'yellow' }
              ].map((integration) => (
                <div key={integration.name} className="flex items-center gap-3 p-4 border border-theme rounded-lg">
                  <div className={`w-3 h-3 rounded-full ${
                    integration.color === 'green' ? 'bg-green-500' :
                    integration.color === 'red' ? 'bg-red-500' :
                    'bg-yellow-500'
                  }`} />
                  <div className="flex-1">
                    <div className="font-medium text-theme-primary">{integration.name}</div>
                    <div className={`text-sm capitalize ${
                      integration.color === 'green' ? 'text-green-600' :
                      integration.color === 'red' ? 'text-red-600' :
                      'text-yellow-600'
                    }`}>
                      {integration.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Documentation */}
        <div className="mt-8 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/30 dark:to-indigo-900/30 rounded-lg border border-purple-200 dark:border-purple-400/30 p-6">
          <h3 className="font-semibold text-theme-primary mb-2">Need Help?</h3>
          <p className="text-theme-secondary mb-4">
            Check out our documentation for detailed setup instructions and API references.
          </p>
          <button className="text-purple-700 hover:text-purple-800 font-medium">
            View Documentation →
          </button>
        </div>
      </div>
    </div>
  );
}