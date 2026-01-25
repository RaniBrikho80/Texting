import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { 
  UserCircle, 
  Bell, 
  Globe, 
  Link as LinkIcon, 
  Shield,
  Camera,
  Mail,
  Phone,
  Clock,
  Lock,
  Save,
  Check,
  Eye,
  EyeOff,
  Calendar,
  MessageSquare,
  PhoneCall,
  Voicemail,
  AlertCircle,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

interface UserProfileData {
  id: string;
  email: string;
  full_name: string | null;
  phone_number: string | null;
  timezone: string;
  profile_picture_url: string | null;
}

interface NotificationPreferences {
  campaign_notifications: boolean;
  lead_alerts: boolean;
  call_transfer_notifications: boolean;
  voicemail_alerts: boolean;
  sms_reply_notifications: boolean;
  system_alerts: boolean;
  delivery_method: 'email' | 'sms' | 'both';
}

interface CommunicationPreferences {
  language: string;
  date_format: string;
  time_format: '12h' | '24h';
  default_caller_id: string | null;
}

type TabType = 'account' | 'notifications' | 'communication' | 'integrations' | 'security';

export default function UserProfile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>('account');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Account Information State
  const [profileData, setProfileData] = useState<UserProfileData>({
    id: user?.id || '',
    email: user?.email || '',
    full_name: null,
    phone_number: null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    profile_picture_url: null
  });
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [profilePicturePreview, setProfilePicturePreview] = useState<string | null>(null);

  // Password Change State
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false
  });

  // Notification Preferences State
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    campaign_notifications: true,
    lead_alerts: true,
    call_transfer_notifications: true,
    voicemail_alerts: true,
    sms_reply_notifications: true,
    system_alerts: true,
    delivery_method: 'both'
  });

  // Communication Preferences State
  const [communicationPrefs, setCommunicationPrefs] = useState<CommunicationPreferences>({
    language: 'en',
    date_format: 'MM/DD/YYYY',
    time_format: '12h',
    default_caller_id: null
  });

  // Load user profile data
  useEffect(() => {
    loadUserProfile();
  }, [user]);

  const loadUserProfile = async () => {
    if (!user) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');

      // Fetch profile data
      const profileResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/user/profile`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (profileResponse.ok) {
        const data = await profileResponse.json();
        setProfileData(prev => ({
          ...prev,
          ...data
        }));
        if (data.profile_picture_url) {
          setProfilePicturePreview(data.profile_picture_url);
        }
      }

      // Fetch notification preferences
      const notifResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/notifications/preferences/preferences`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (notifResponse.ok) {
        const data = await notifResponse.json();
        // Map API response to our local state format
        const prefsFromApi: Partial<NotificationPreferences> = {
          delivery_method: data.global_delivery_method || 'both'
        };
        // Map notification types to our boolean flags
        if (data.notification_types) {
          data.notification_types.forEach((nt: { type: string; enabled: boolean }) => {
            if (nt.type === 'campaign_notifications') prefsFromApi.campaign_notifications = nt.enabled;
            if (nt.type === 'lead_alerts') prefsFromApi.lead_alerts = nt.enabled;
            if (nt.type === 'call_transfer_notifications') prefsFromApi.call_transfer_notifications = nt.enabled;
            if (nt.type === 'voicemail_alerts') prefsFromApi.voicemail_alerts = nt.enabled;
            if (nt.type === 'sms_reply_notifications') prefsFromApi.sms_reply_notifications = nt.enabled;
            if (nt.type === 'system_alerts') prefsFromApi.system_alerts = nt.enabled;
          });
        }
        setNotificationPrefs(prev => ({
          ...prev,
          ...prefsFromApi
        }));
      }

      // Fetch communication preferences
      const commResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/user/communication-preferences`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (commResponse.ok) {
        const data = await commResponse.json();
        setCommunicationPrefs(prev => ({
          ...prev,
          ...data
        }));
      }

    } catch (error) {
      console.error('Error loading profile:', error);
      showMessage('error', 'Failed to load profile data');
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 5000);
  };

  const handleProfilePictureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setProfilePictureFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePicturePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const uploadProfilePicture = async (): Promise<string | null> => {
    if (!profilePictureFile || !user) return null;

    try {
      const fileExt = profilePictureFile.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error } = await supabase.storage
        .from('profile_pictures')
        .upload(filePath, profilePictureFile, {
          cacheControl: '3600',
          upsert: true
        });

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from('profile_pictures')
        .getPublicUrl(filePath);

      return publicUrlData.publicUrl;
    } catch (error) {
      console.error('Error uploading profile picture:', error);
      showMessage('error', 'Failed to upload profile picture');
      return null;
    }
  };

  const goBackToDashboard = () => {
    navigate('/dashboard');
  };

  const saveAccountInfo = async () => {
    try {
      setSaving(true);
      
      let profilePictureUrl = profileData.profile_picture_url;
      if (profilePictureFile) {
        profilePictureUrl = await uploadProfilePicture();
      }

      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/user/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          full_name: profileData.full_name,
          phone_number: profileData.phone_number,
          timezone: profileData.timezone,
          profile_picture_url: profilePictureUrl
        })
      });

      if (response.ok) {
        showMessage('success', 'Profile updated successfully');
        setProfilePictureFile(null);
        loadUserProfile();
      } else {
        throw new Error('Failed to update profile');
      }
    } catch (error) {
      console.error('Error saving profile:', error);
      showMessage('error', 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      showMessage('error', 'New passwords do not match');
      return;
    }

    if (passwordData.newPassword.length < 8) {
      showMessage('error', 'Password must be at least 8 characters');
      return;
    }

    try {
      setSaving(true);
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/user/change-password`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword
        })
      });

      if (response.ok) {
        showMessage('success', 'Password changed successfully');
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setShowPasswordChange(false);
      } else {
        const error = await response.json();
        throw new Error(error.error || 'Failed to change password');
      }
    } catch (error: any) {
      console.error('Error changing password:', error);
      showMessage('error', error.message || 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  const saveNotificationPreferences = async () => {
    try {
      setSaving(true);
      const token = localStorage.getItem('jwt_token');
      
      // Convert our local state to API format
      const apiPayload = {
        global_delivery_method: notificationPrefs.delivery_method,
        sms_phone_number: profileData.phone_number,
        notification_types: [
          { type: 'campaign_notifications', enabled: notificationPrefs.campaign_notifications },
          { type: 'lead_alerts', enabled: notificationPrefs.lead_alerts },
          { type: 'call_transfer_notifications', enabled: notificationPrefs.call_transfer_notifications },
          { type: 'voicemail_alerts', enabled: notificationPrefs.voicemail_alerts },
          { type: 'sms_reply_notifications', enabled: notificationPrefs.sms_reply_notifications },
          { type: 'system_alerts', enabled: notificationPrefs.system_alerts },
          { type: 'balance_alerts', enabled: true },
          { type: 'potential_deal_alerts', enabled: notificationPrefs.lead_alerts }
        ]
      };
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/notifications/preferences/preferences`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(apiPayload)
      });

      if (response.ok) {
        showMessage('success', 'Notification preferences updated');
      } else {
        throw new Error('Failed to update preferences');
      }
    } catch (error) {
      console.error('Error saving notification preferences:', error);
      showMessage('error', 'Failed to save notification preferences');
    } finally {
      setSaving(false);
    }
  };

  const saveCommunicationPreferences = async () => {
    try {
      setSaving(true);
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/user/communication-preferences`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(communicationPrefs)
      });

      if (response.ok) {
        showMessage('success', 'Communication preferences updated');
      } else {
        throw new Error('Failed to update preferences');
      }
    } catch (error) {
      console.error('Error saving communication preferences:', error);
      showMessage('error', 'Failed to save communication preferences');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'account' as TabType, label: 'Account Information', icon: UserCircle },
    { id: 'notifications' as TabType, label: 'Notifications', icon: Bell },
    { id: 'communication' as TabType, label: 'Communication', icon: Globe },
    { id: 'integrations' as TabType, label: 'Integrations', icon: LinkIcon },
    { id: 'security' as TabType, label: 'Security & Privacy', icon: Shield }
  ];

  // Get available timezones (fallback for older TypeScript versions)
  const getTimezones = () => {
    try {
      if (typeof (Intl as any).supportedValuesOf === 'function') {
        return (Intl as any).supportedValuesOf('timeZone');
      }
    } catch (e) {
      // Fallback timezones
    }
    return [
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/Los_Angeles',
      'America/Phoenix',
      'America/Anchorage',
      'Pacific/Honolulu',
      'Europe/London',
      'Europe/Paris',
      'Asia/Tokyo',
      'Australia/Sydney'
    ];
  };

  const timezones = getTimezones();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center admin-surface">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-theme-secondary">Loading profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8 admin-surface">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-theme-primary mb-2">User Profile</h1>
          <p className="text-theme-secondary">Manage your personal account settings and preferences</p>
        </motion.div>

        {/* Success/Error Message */}
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`mb-6 p-4 rounded-xl border ${
              message.type === 'success'
                ? 'bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400'
                : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
            }`}
          >
            <div className="flex items-center gap-3">
              {message.type === 'success' ? <Check className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              <span>{message.text}</span>
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar Tabs */}
          <div className="lg:col-span-1">
            <div className="admin-card backdrop-blur-xl rounded-2xl admin-border border p-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 mb-1 ${
                      isActive
                        ? 'bg-blue-500/20 text-blue-500 dark:text-blue-400 border border-blue-500/30'
                        : 'text-theme-secondary hover:bg-slate-200/50 dark:hover:bg-slate-700/50 hover:text-theme-primary'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-medium">{tab.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Content Area */}
          <div className="lg:col-span-3">
            <div className="admin-card backdrop-blur-xl rounded-2xl admin-border border p-6">
              {/* Account Information Tab */}
              {activeTab === 'account' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold text-theme-primary mb-6">Account Information</h2>

                  {/* Profile Picture */}
                  <div className="flex flex-col items-center mb-8">
                    <div className="relative">
                      <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700/50 border-4 border-slate-300 dark:border-slate-600/50">
                        {profilePicturePreview ? (
                          <img src={profilePicturePreview} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <UserCircle className="w-20 h-20 text-theme-secondary" />
                          </div>
                        )}
                      </div>
                      <label className="absolute bottom-0 right-0 p-2 bg-blue-500 rounded-full cursor-pointer hover:bg-blue-600 transition-colors">
                        <Camera className="w-5 h-5 text-white" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleProfilePictureChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <p className="text-sm text-theme-secondary mt-2">Click the camera icon to change your picture</p>
                  </div>

                  {/* Form Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Mail className="w-4 h-4 inline mr-2" />
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={profileData.email}
                        disabled
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-tertiary cursor-not-allowed"
                      />
                      <p className="text-xs text-theme-tertiary mt-1">Email cannot be changed</p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <UserCircle className="w-4 h-4 inline mr-2" />
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={profileData.full_name || ''}
                        onChange={(e) => setProfileData({ ...profileData, full_name: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                        placeholder="Enter your full name"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Phone className="w-4 h-4 inline mr-2" />
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={profileData.phone_number || ''}
                        onChange={(e) => setProfileData({ ...profileData, phone_number: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                        placeholder="+1 (555) 123-4567"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Clock className="w-4 h-4 inline mr-2" />
                        Timezone
                      </label>
                      <select
                        value={profileData.timezone}
                        onChange={(e) => setProfileData({ ...profileData, timezone: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                      >
                        {timezones.map((tz: string) => (
                          <option key={tz} value={tz}>{tz}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Password Change Section */}
                  <div className="admin-border border-t pt-6 mt-6">
                    <button
                      onClick={() => setShowPasswordChange(!showPasswordChange)}
                      className="flex items-center gap-2 text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                    >
                      <Lock className="w-5 h-5" />
                      <span className="font-medium">Change Password</span>
                    </button>

                    {showPasswordChange && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-4 space-y-4"
                      >
                        <div>
                          <label className="block text-sm font-medium text-theme-secondary mb-2">Current Password</label>
                          <div className="relative">
                            <input
                              type={showPasswords.current ? 'text' : 'password'}
                              value={passwordData.currentPassword}
                              onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                              className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all pr-12"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPasswords({ ...showPasswords, current: !showPasswords.current })}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-tertiary hover:text-theme-secondary"
                            >
                              {showPasswords.current ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-theme-secondary mb-2">New Password</label>
                          <div className="relative">
                            <input
                              type={showPasswords.new ? 'text' : 'password'}
                              value={passwordData.newPassword}
                              onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                              className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all pr-12"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPasswords({ ...showPasswords, new: !showPasswords.new })}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-tertiary hover:text-theme-secondary"
                            >
                              {showPasswords.new ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-theme-secondary mb-2">Confirm New Password</label>
                          <div className="relative">
                            <input
                              type={showPasswords.confirm ? 'text' : 'password'}
                              value={passwordData.confirmPassword}
                              onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                              className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all pr-12"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPasswords({ ...showPasswords, confirm: !showPasswords.confirm })}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-tertiary hover:text-theme-secondary"
                            >
                              {showPasswords.confirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        </div>

                        <button
                          onClick={changePassword}
                          disabled={saving}
                          className="px-6 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {saving ? 'Changing Password...' : 'Change Password'}
                        </button>
                      </motion.div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-end gap-3 pt-6 admin-border border-t">
                    <button
                      onClick={goBackToDashboard}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-slate-200 dark:bg-slate-700/50 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ArrowLeft className="w-5 h-5" />
                      Go Back
                    </button>
                    <button
                      onClick={saveAccountInfo}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save className="w-5 h-5" />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Notification Preferences Tab */}
              {activeTab === 'notifications' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold text-theme-primary mb-6">Notification Preferences</h2>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <PhoneCall className="w-5 h-5 text-blue-400" />
                        <div>
                          <p className="font-medium text-theme-primary">Campaign Notifications</p>
                          <p className="text-sm text-theme-secondary">Get notified when campaigns complete, pause, or have issues</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.campaign_notifications}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, campaign_notifications: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <UserCircle className="w-5 h-5 text-green-400" />
                        <div>
                          <p className="font-medium text-theme-primary">Lead Alerts</p>
                          <p className="text-sm text-theme-secondary">Notifications for new leads and high-priority prospects</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.lead_alerts}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, lead_alerts: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <PhoneCall className="w-5 h-5 text-purple-400" />
                        <div>
                          <p className="font-medium text-theme-primary">Call Transfer Notifications</p>
                          <p className="text-sm text-theme-secondary">Alerts when calls are transferred to you</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.call_transfer_notifications}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, call_transfer_notifications: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <Voicemail className="w-5 h-5 text-orange-400" />
                        <div>
                          <p className="font-medium text-theme-primary">Voicemail Alerts</p>
                          <p className="text-sm text-theme-secondary">Get notified about new voicemails</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.voicemail_alerts}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, voicemail_alerts: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <MessageSquare className="w-5 h-5 text-cyan-400" />
                        <div>
                          <p className="font-medium text-theme-primary">SMS Reply Notifications</p>
                          <p className="text-sm text-theme-secondary">Alerts when leads respond to text messages</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.sms_reply_notifications}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, sms_reply_notifications: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-red-400" />
                        <div>
                          <p className="font-medium text-theme-primary">System Alerts</p>
                          <p className="text-sm text-theme-secondary">Platform updates and maintenance notifications</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs.system_alerts}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, system_alerts: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[-2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>
                  </div>

                  {/* Delivery Method */}
                  <div className="admin-border border-t pt-6 mt-6">
                    <h3 className="text-lg font-semibold text-theme-primary mb-4">Delivery Method</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {['email', 'sms', 'both'].map((method) => (
                        <button
                          key={method}
                          onClick={() => setNotificationPrefs({ ...notificationPrefs, delivery_method: method as any })}
                          className={`p-4 rounded-xl border-2 transition-all ${
                            notificationPrefs.delivery_method === method
                              ? 'border-blue-500 bg-blue-500/20 text-blue-500 dark:text-blue-400'
                              : 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/30 text-theme-secondary hover:border-slate-400 dark:hover:border-slate-500'
                          }`}
                        >
                          <p className="font-medium capitalize">{method}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-end gap-3 pt-6 admin-border border-t">
                    <button
                      onClick={goBackToDashboard}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-slate-200 dark:bg-slate-700/50 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ArrowLeft className="w-5 h-5" />
                      Go Back
                    </button>
                    <button
                      onClick={saveNotificationPreferences}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save className="w-5 h-5" />
                      {saving ? 'Saving...' : 'Save Preferences'}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Communication Preferences Tab */}
              {activeTab === 'communication' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold text-theme-primary mb-6">Communication Preferences</h2>

                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Globe className="w-4 h-4 inline mr-2" />
                        Language
                      </label>
                      <select
                        value={communicationPrefs.language}
                        onChange={(e) => setCommunicationPrefs({ ...communicationPrefs, language: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                      >
                        <option value="en">English</option>
                        <option value="es">Spanish</option>
                        <option value="fr">French</option>
                        <option value="de">German</option>
                        <option value="pt">Portuguese</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Calendar className="w-4 h-4 inline mr-2" />
                        Date Format
                      </label>
                      <select
                        value={communicationPrefs.date_format}
                        onChange={(e) => setCommunicationPrefs({ ...communicationPrefs, date_format: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                      >
                        <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                        <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                        <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Clock className="w-4 h-4 inline mr-2" />
                        Time Format
                      </label>
                      <div className="grid grid-cols-2 gap-4">
                        <button
                          onClick={() => setCommunicationPrefs({ ...communicationPrefs, time_format: '12h' })}
                          className={`p-4 rounded-xl border-2 transition-all ${
                            communicationPrefs.time_format === '12h'
                              ? 'border-blue-500 bg-blue-500/20 text-blue-500 dark:text-blue-400'
                              : 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/30 text-theme-secondary hover:border-slate-400 dark:hover:border-slate-500'
                          }`}
                        >
                          12-hour (3:00 PM)
                        </button>
                        <button
                          onClick={() => setCommunicationPrefs({ ...communicationPrefs, time_format: '24h' })}
                          className={`p-4 rounded-xl border-2 transition-all ${
                            communicationPrefs.time_format === '24h'
                              ? 'border-blue-500 bg-blue-500/20 text-blue-500 dark:text-blue-400'
                              : 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/30 text-theme-secondary hover:border-slate-400 dark:hover:border-slate-500'
                          }`}
                        >
                          24-hour (15:00)
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-secondary mb-2">
                        <Phone className="w-4 h-4 inline mr-2" />
                        Default Caller ID
                      </label>
                      <input
                        type="tel"
                        value={communicationPrefs.default_caller_id || ''}
                        onChange={(e) => setCommunicationPrefs({ ...communicationPrefs, default_caller_id: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-600/50 rounded-xl text-theme-primary focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                        placeholder="Select your default caller ID"
                      />
                      <p className="text-xs text-theme-tertiary mt-1">This phone number will be used as the default for outbound campaigns</p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-end gap-3 pt-6 admin-border border-t">
                    <button
                      onClick={goBackToDashboard}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-slate-200 dark:bg-slate-700/50 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ArrowLeft className="w-5 h-5" />
                      Go Back
                    </button>
                    <button
                      onClick={saveCommunicationPreferences}
                      disabled={saving}
                      className="flex items-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save className="w-5 h-5" />
                      {saving ? 'Saving...' : 'Save Preferences'}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Integrations Tab */}
              {activeTab === 'integrations' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold text-theme-primary mb-6">Connected Integrations</h2>

                  <div className="space-y-4">
                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl admin-border border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="p-3 bg-blue-500/20 rounded-xl">
                            <Calendar className="w-6 h-6 text-blue-400" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-theme-primary">Google Calendar</h3>
                            <p className="text-sm text-theme-secondary">Sync your scheduling and appointments</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 bg-green-500/20 text-green-600 dark:text-green-400 text-sm rounded-full">Connected</span>
                          <button className="px-4 py-2 bg-slate-200 dark:bg-slate-700/50 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-lg transition-colors">
                            Manage
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl admin-border border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="p-3 bg-purple-500/20 rounded-xl">
                            <Calendar className="w-6 h-6 text-purple-400" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-theme-primary">Microsoft Outlook</h3>
                            <p className="text-sm text-theme-secondary">Integrate with Outlook calendar</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 bg-slate-200 dark:bg-slate-600/50 text-theme-secondary text-sm rounded-full">Not Connected</span>
                          <button className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors">
                            Connect
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl admin-border border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="p-3 bg-orange-500/20 rounded-xl">
                            <LinkIcon className="w-6 h-6 text-orange-400" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-theme-primary">Salesforce CRM</h3>
                            <p className="text-sm text-theme-secondary">Sync leads and opportunities</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 bg-green-500/20 text-green-600 dark:text-green-400 text-sm rounded-full">Connected</span>
                          <button className="px-4 py-2 bg-slate-200 dark:bg-slate-700/50 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-lg transition-colors">
                            Manage
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 p-6 bg-blue-500/10 border border-blue-500/30 rounded-xl">
                    <div className="flex gap-3">
                      <AlertCircle className="w-5 h-5 text-blue-500 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-blue-600 dark:text-blue-400 font-medium mb-1">Organization-Level Integrations</p>
                        <p className="text-sm text-theme-secondary">
                          These integrations are managed at the organization level. Contact your organization administrator to modify these settings.
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Security & Privacy Tab */}
              {activeTab === 'security' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold text-theme-primary mb-6">Security & Privacy</h2>

                  <div className="space-y-6">
                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-theme-primary mb-1">Two-Factor Authentication (2FA)</h3>
                          <p className="text-sm text-theme-secondary">Add an extra layer of security to your account</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" className="sr-only peer" />
                          <div className="w-11 h-6 bg-slate-300 dark:bg-slate-600 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                        </label>
                      </div>
                      <button className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 text-sm transition-colors">
                        Configure 2FA →
                      </button>
                    </div>

                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <h3 className="font-semibold text-theme-primary mb-4">Active Sessions</h3>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 bg-slate-200 dark:bg-slate-700/30 rounded-lg">
                          <div>
                            <p className="text-theme-primary font-medium">Current Device</p>
                            <p className="text-sm text-theme-secondary">Chrome on Windows • Last active: Just now</p>
                          </div>
                          <span className="px-3 py-1 bg-green-500/20 text-green-600 dark:text-green-400 text-sm rounded-full">Active</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-100 dark:bg-slate-800/30 rounded-xl">
                      <h3 className="font-semibold text-theme-primary mb-4">Recent Login Activity</h3>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between p-3 bg-slate-200 dark:bg-slate-700/30 rounded-lg">
                          <p className="text-theme-secondary">Login from Chrome</p>
                          <p className="text-sm text-theme-tertiary">2 hours ago</p>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-slate-200 dark:bg-slate-700/30 rounded-lg">
                          <p className="text-theme-secondary">Login from Mobile</p>
                          <p className="text-sm text-theme-tertiary">Yesterday at 3:42 PM</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
