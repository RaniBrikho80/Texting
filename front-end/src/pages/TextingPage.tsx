import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Zap, Settings } from 'lucide-react';
import { DripCampaignsManager } from '../components/texting/DripCampaignsManager';
import { TextingConversationsPanel } from '../components/texting/TextingConversationsPanel';

type Tab = 'campaigns' | 'conversations' | 'settings';

export function TextingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('campaigns');

  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/texting/campaigns')) {
      setActiveTab('campaigns');
    } else if (path.includes('/texting/conversations')) {
      setActiveTab('conversations');
    } else if (path.includes('/texting/settings')) {
      setActiveTab('settings');
    }
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">AI Texting</h1>
          <p className="text-gray-600">Automate and manage text message campaigns with AI</p>
        </div>

        <div className="mb-6 border-b border-gray-200">
          <nav className="flex space-x-8">
            <button
              onClick={() => navigate('/texting/campaigns')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === 'campaigns'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Zap className="w-4 h-4 inline mr-2" />
              Drip Campaigns
            </button>
            <button
              onClick={() => navigate('/texting/conversations')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === 'conversations'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <MessageSquare className="w-4 h-4 inline mr-2" />
              Conversations
            </button>
            <button
              onClick={() => navigate('/texting/settings')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === 'settings'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Settings className="w-4 h-4 inline mr-2" />
              Settings
            </button>
          </nav>
        </div>

        <div>
          {activeTab === 'campaigns' && <DripCampaignsManager />}
          {activeTab === 'conversations' && <TextingConversationsPanel />}
          {activeTab === 'settings' && (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <Settings className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">A2P Compliance Settings</h3>
              <p className="text-gray-500">A2P compliance wizard coming soon</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
