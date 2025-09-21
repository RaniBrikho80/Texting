import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Phone, User, Edit2, Save, X } from 'lucide-react';
import axios from '../lib/axiosConfig';

interface VIPNumber {
  id?: string;
  phone_number: string;
  name?: string;
  transfer_to?: string;
  transfer_to_name?: string;
  notes?: string;
  priority: number;
  bypass_ai: boolean;
  is_active: boolean;
}

interface VIPNumbersManagerProps {
  organizationId: string;
  receptionistConfigId: string;
}

const VIPNumbersManager: React.FC<VIPNumbersManagerProps> = ({ 
  organizationId, 
  receptionistConfigId 
}) => {
  const [vipNumbers, setVipNumbers] = useState<VIPNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newVipNumber, setNewVipNumber] = useState<VIPNumber>({
    phone_number: '',
    name: '',
    transfer_to: '',
    transfer_to_name: '',
    notes: '',
    priority: 10,
    bypass_ai: true,
    is_active: true
  });
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    fetchVipNumbers();
  }, [receptionistConfigId]);

  const fetchVipNumbers = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`/api/v1/vip-numbers/${organizationId}/${receptionistConfigId}`);
      setVipNumbers(response.data || []);
    } catch (error) {
      console.error('Error fetching VIP numbers:', error);
      setVipNumbers([]);
    } finally {
      setLoading(false);
    }
  };

  const formatPhoneNumber = (phone: string) => {
    // Remove all non-digits
    const cleaned = phone.replace(/\D/g, '');
    
    // Format as (XXX) XXX-XXXX
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    
    return phone;
  };

  const handleAdd = async () => {
    try {
      const formattedNumber = {
        ...newVipNumber,
        phone_number: formatPhoneNumber(newVipNumber.phone_number),
        transfer_to: newVipNumber.transfer_to ? formatPhoneNumber(newVipNumber.transfer_to) : undefined,
        organization_id: organizationId,
        receptionist_config_id: receptionistConfigId
      };

      const response = await axios.post('/api/v1/vip-numbers', formattedNumber);
      
      if (response.data) {
        setVipNumbers([...vipNumbers, response.data]);
        setNewVipNumber({
          phone_number: '',
          name: '',
          transfer_to: '',
          transfer_to_name: '',
          notes: '',
          priority: 10,
          bypass_ai: true,
          is_active: true
        });
        setShowAddForm(false);
      }
    } catch (error) {
      console.error('Error adding VIP number:', error);
      alert('Failed to add VIP number. Please check if this number already exists.');
    }
  };

  const handleUpdate = async (vipNumber: VIPNumber) => {
    try {
      const response = await axios.put(`/api/v1/vip-numbers/${vipNumber.id}`, {
        ...vipNumber,
        phone_number: formatPhoneNumber(vipNumber.phone_number),
        transfer_to: vipNumber.transfer_to ? formatPhoneNumber(vipNumber.transfer_to) : undefined
      });
      
      if (response.data) {
        setVipNumbers(vipNumbers.map(vn => vn.id === vipNumber.id ? response.data : vn));
        setEditingId(null);
      }
    } catch (error) {
      console.error('Error updating VIP number:', error);
      alert('Failed to update VIP number');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to remove this VIP number?')) {
      try {
        await axios.delete(`/api/v1/vip-numbers/${id}`);
        setVipNumbers(vipNumbers.filter(vn => vn.id !== id));
      } catch (error) {
        console.error('Error deleting VIP number:', error);
        alert('Failed to delete VIP number');
      }
    }
  };

  const handleToggleActive = async (vipNumber: VIPNumber) => {
    await handleUpdate({ ...vipNumber, is_active: !vipNumber.is_active });
  };

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-lg font-medium text-gray-900">VIP Phone Numbers</h3>
            <p className="mt-1 text-sm text-gray-500">
              Calls from these numbers will bypass the AI and transfer immediately to the specified destination.
            </p>
          </div>
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add VIP Number
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <div className="p-6 bg-gray-50 border-b">
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  VIP Phone Number *
                </label>
                <input
                  type="tel"
                  value={newVipNumber.phone_number}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, phone_number: e.target.value })}
                  placeholder="(555) 123-4567"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  VIP Name
                </label>
                <input
                  type="text"
                  value={newVipNumber.name}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, name: e.target.value })}
                  placeholder="John Smith"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Transfer To Number
                </label>
                <input
                  type="tel"
                  value={newVipNumber.transfer_to}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, transfer_to: e.target.value })}
                  placeholder="(555) 987-6543"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Transfer To Name
                </label>
                <input
                  type="text"
                  value={newVipNumber.transfer_to_name}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, transfer_to_name: e.target.value })}
                  placeholder="Sales Manager"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Priority (1-100)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newVipNumber.priority}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, priority: parseInt(e.target.value) })}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center mt-6">
                <input
                  type="checkbox"
                  id="bypass-ai"
                  checked={newVipNumber.bypass_ai}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, bypass_ai: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="bypass-ai" className="ml-2 block text-sm text-gray-900">
                  Bypass AI Completely
                </label>
              </div>
              <div className="flex items-center mt-6">
                <input
                  type="checkbox"
                  id="is-active"
                  checked={newVipNumber.is_active}
                  onChange={(e) => setNewVipNumber({ ...newVipNumber, is_active: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="is-active" className="ml-2 block text-sm text-gray-900">
                  Active
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Notes
              </label>
              <textarea
                value={newVipNumber.notes}
                onChange={(e) => setNewVipNumber({ ...newVipNumber, notes: e.target.value })}
                rows={2}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                placeholder="Additional notes about this VIP..."
              />
            </div>

            <div className="flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowAddForm(false);
                  setNewVipNumber({
                    phone_number: '',
                    name: '',
                    transfer_to: '',
                    transfer_to_name: '',
                    notes: '',
                    priority: 10,
                    bypass_ai: true,
                    is_active: true
                  });
                }}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAdd}
                disabled={!newVipNumber.phone_number}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Add VIP Number
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="p-6">
        {loading ? (
          <div className="text-center py-4 text-gray-500">Loading VIP numbers...</div>
        ) : vipNumbers.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Phone className="h-12 w-12 mx-auto mb-3 text-gray-400" />
            <p>No VIP numbers configured</p>
            <p className="text-sm mt-1">Add VIP numbers to bypass AI for important callers</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    VIP Contact
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Transfer To
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Priority
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {vipNumbers.map((vipNumber) => (
                  <tr key={vipNumber.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {editingId === vipNumber.id ? (
                        <div className="space-y-2">
                          <input
                            type="tel"
                            value={vipNumber.phone_number}
                            onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                              vn.id === vipNumber.id 
                                ? { ...vn, phone_number: e.target.value }
                                : vn
                            ))}
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm"
                          />
                          <input
                            type="text"
                            value={vipNumber.name || ''}
                            onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                              vn.id === vipNumber.id 
                                ? { ...vn, name: e.target.value }
                                : vn
                            ))}
                            placeholder="Name"
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm"
                          />
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center">
                            <Phone className="h-4 w-4 text-gray-400 mr-2" />
                            <span className="text-sm font-medium text-gray-900">
                              {vipNumber.phone_number}
                            </span>
                          </div>
                          {vipNumber.name && (
                            <div className="flex items-center mt-1">
                              <User className="h-4 w-4 text-gray-400 mr-2" />
                              <span className="text-sm text-gray-500">{vipNumber.name}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {editingId === vipNumber.id ? (
                        <div className="space-y-2">
                          <input
                            type="tel"
                            value={vipNumber.transfer_to || ''}
                            onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                              vn.id === vipNumber.id 
                                ? { ...vn, transfer_to: e.target.value }
                                : vn
                            ))}
                            placeholder="Transfer number"
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm"
                          />
                          <input
                            type="text"
                            value={vipNumber.transfer_to_name || ''}
                            onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                              vn.id === vipNumber.id 
                                ? { ...vn, transfer_to_name: e.target.value }
                                : vn
                            ))}
                            placeholder="Transfer name"
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm"
                          />
                        </div>
                      ) : (
                        <div className="text-sm">
                          {vipNumber.transfer_to ? (
                            <>
                              <div className="text-gray-900">{vipNumber.transfer_to}</div>
                              {vipNumber.transfer_to_name && (
                                <div className="text-gray-500">{vipNumber.transfer_to_name}</div>
                              )}
                            </>
                          ) : (
                            <span className="text-gray-400">Not specified</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {editingId === vipNumber.id ? (
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={vipNumber.priority}
                          onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                            vn.id === vipNumber.id 
                              ? { ...vn, priority: parseInt(e.target.value) }
                              : vn
                          ))}
                          className="block w-20 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm"
                        />
                      ) : (
                        <span className="text-sm text-gray-900">{vipNumber.priority}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleToggleActive(vipNumber)}
                          className={`px-2 py-1 text-xs rounded-full ${
                            vipNumber.is_active 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {vipNumber.is_active ? 'Active' : 'Inactive'}
                        </button>
                        {vipNumber.bypass_ai && (
                          <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800">
                            Bypass AI
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex space-x-2">
                        {editingId === vipNumber.id ? (
                          <>
                            <button
                              onClick={() => handleUpdate(vipNumber)}
                              className="text-green-600 hover:text-green-900"
                              title="Save"
                            >
                              <Save className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditingId(null);
                                fetchVipNumbers(); // Reset to original data
                              }}
                              className="text-gray-600 hover:text-gray-900"
                              title="Cancel"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => setEditingId(vipNumber.id || null)}
                              className="text-blue-600 hover:text-blue-900"
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(vipNumber.id!)}
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default VIPNumbersManager;