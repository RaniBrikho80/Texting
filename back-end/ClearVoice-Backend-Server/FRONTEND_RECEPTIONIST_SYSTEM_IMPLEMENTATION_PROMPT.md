# Frontend Receptionist System Implementation Guide

## Overview
The receptionist system has been completely revamped on the backend to support AI-powered virtual receptionists with customizable voices and industry-specific prompts. This guide provides all the information needed to implement the frontend UI for managing receptionists.

## Key Features
1. **Auto-populated Default Configurations**: When creating a receptionist, default settings are automatically populated based on the organization's industry
2. **Voice Selection**: Choose from multiple AI voices (male/female options)
3. **Industry-Specific Prompts**: Default prompts tailored to different industries (mortgage, real estate, insurance, etc.)
4. **Greeting Variations**: Multiple greeting options for variety
5. **Smart Transfer Settings**: Configure how calls are transferred to agents

## API Endpoints

### 1. Create Receptionist
```javascript
POST /api/telephony/receptionists
Headers: { Authorization: 'Bearer [token]' }
Body: {
  name: "Main Receptionist",
  industry: "mortgage", // Optional - uses organization's industry if not provided
  voiceId: "voice_id", // Optional - defaults to industry-specific voice
  prompt: "Custom prompt...", // Optional - uses industry default if not provided
  greetingVariations: ["Hello!", "Hi there!"], // Optional
  transferSettings: {
    defaultAgentId: "agent_id",
    transferTimeout: 30,
    voicemailEnabled: true
  }
}

Response: {
  success: true,
  data: {
    id: "receptionist_id",
    name: "Main Receptionist",
    organizationId: "org_id",
    voiceId: "voice_id",
    voiceName: "Rachel",
    prompt: "Full prompt text...",
    greetingVariations: [...],
    transferSettings: {...},
    status: "active",
    createdAt: "2025-01-11T..."
  }
}
```

### 2. Get Available Voices
```javascript
GET /api/telephony/receptionists/voices/list
Headers: { Authorization: 'Bearer [token]' }

Response: {
  success: true,
  data: [
    {
      id: "voice_1",
      name: "Rachel",
      gender: "female",
      language: "en-US",
      description: "Professional and friendly female voice",
      preview_url: "https://..."
    },
    {
      id: "voice_2",
      name: "Drew",
      gender: "male",
      language: "en-US",
      description: "Warm and professional male voice",
      preview_url: "https://..."
    }
    // ... more voices
  ]
}
```

### 3. Get Default Prompt for Industry
```javascript
GET /api/telephony/receptionists/prompts/default?industry=mortgage
Headers: { Authorization: 'Bearer [token]' }

Response: {
  success: true,
  data: {
    industry: "mortgage",
    defaultPrompt: "You are a professional virtual receptionist for a mortgage company...",
    defaultVoiceId: "voice_1",
    greetingVariations: [
      "Thank you for calling! How may I assist you with your mortgage needs today?",
      "Hello! Welcome to our mortgage services. How can I help you?"
    ]
  }
}
```

### 4. List Organization Receptionists
```javascript
GET /api/telephony/receptionists
Headers: { Authorization: 'Bearer [token]' }

Response: {
  success: true,
  data: [
    {
      id: "receptionist_1",
      name: "Main Receptionist",
      voiceId: "voice_1",
      voiceName: "Rachel",
      status: "active",
      createdAt: "2025-01-11T..."
    }
    // ... more receptionists
  ]
}
```

### 5. Update Receptionist
```javascript
PUT /api/telephony/receptionists/:receptionistId
Headers: { Authorization: 'Bearer [token]' }
Body: {
  name: "Updated Name",
  voiceId: "new_voice_id",
  prompt: "Updated prompt...",
  status: "active" // or "inactive"
}

Response: {
  success: true,
  data: { /* updated receptionist data */ }
}
```

### 6. Delete Receptionist
```javascript
DELETE /api/telephony/receptionists/:receptionistId
Headers: { Authorization: 'Bearer [token]' }

Response: {
  success: true,
  message: "Receptionist deleted successfully"
}
```

## Frontend Implementation Components

### 1. Receptionist List Page
```jsx
// Components needed:
// - ReceptionistList: Display all receptionists with status indicators
// - CreateReceptionistButton: Opens creation modal
// - ReceptionistCard: Shows receptionist details with edit/delete actions

const ReceptionistList = () => {
  const [receptionists, setReceptionists] = useState([]);
  
  useEffect(() => {
    fetchReceptionists();
  }, []);
  
  return (
    <div className="receptionist-container">
      <div className="header">
        <h2>Virtual Receptionists</h2>
        <Button onClick={openCreateModal}>
          + Create Receptionist
        </Button>
      </div>
      
      <div className="receptionist-grid">
        {receptionists.map(receptionist => (
          <ReceptionistCard 
            key={receptionist.id}
            receptionist={receptionist}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        ))}
      </div>
    </div>
  );
};
```

### 2. Create/Edit Receptionist Modal
```jsx
const ReceptionistModal = ({ isEdit, receptionist, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    name: '',
    voiceId: '',
    prompt: '',
    greetingVariations: [''],
    useDefaultPrompt: true
  });
  
  const [voices, setVoices] = useState([]);
  const [defaultPrompt, setDefaultPrompt] = useState(null);
  const [loading, setLoading] = useState(false);
  
  useEffect(() => {
    // Fetch available voices
    fetchVoices();
    
    // Fetch default prompt for organization's industry
    if (!isEdit) {
      fetchDefaultPrompt();
    }
  }, []);
  
  const fetchDefaultPrompt = async () => {
    const response = await api.get('/telephony/receptionists/prompts/default');
    setDefaultPrompt(response.data);
    
    // Auto-populate with defaults
    setFormData(prev => ({
      ...prev,
      prompt: response.data.defaultPrompt,
      voiceId: response.data.defaultVoiceId,
      greetingVariations: response.data.greetingVariations
    }));
  };
  
  return (
    <Modal isOpen onClose={onClose}>
      <div className="modal-header">
        <h3>{isEdit ? 'Edit Receptionist' : 'Create Receptionist'}</h3>
      </div>
      
      <div className="modal-body">
        {/* Name Input */}
        <FormGroup>
          <Label>Receptionist Name</Label>
          <Input 
            value={formData.name}
            onChange={(e) => setFormData({...formData, name: e.target.value})}
            placeholder="e.g., Main Receptionist"
          />
        </FormGroup>
        
        {/* Voice Selection with Preview */}
        <FormGroup>
          <Label>Voice</Label>
          <Select 
            value={formData.voiceId}
            onChange={(e) => setFormData({...formData, voiceId: e.target.value})}
          >
            {voices.map(voice => (
              <option key={voice.id} value={voice.id}>
                {voice.name} - {voice.description}
              </option>
            ))}
          </Select>
          <Button 
            size="small" 
            onClick={() => playVoicePreview(formData.voiceId)}
          >
            🔊 Preview Voice
          </Button>
        </FormGroup>
        
        {/* Prompt Configuration */}
        <FormGroup>
          <Label>System Prompt</Label>
          
          {/* Toggle for default vs custom */}
          <RadioGroup>
            <Radio 
              checked={formData.useDefaultPrompt}
              onChange={() => setFormData({
                ...formData, 
                useDefaultPrompt: true,
                prompt: defaultPrompt?.defaultPrompt || ''
              })}
            >
              Use Industry Default Prompt
            </Radio>
            <Radio 
              checked={!formData.useDefaultPrompt}
              onChange={() => setFormData({...formData, useDefaultPrompt: false})}
            >
              Custom Prompt
            </Radio>
          </RadioGroup>
          
          <TextArea 
            value={formData.prompt}
            onChange={(e) => setFormData({...formData, prompt: e.target.value})}
            disabled={formData.useDefaultPrompt}
            rows={8}
            placeholder="Enter the system prompt for the receptionist..."
          />
        </FormGroup>
        
        {/* Greeting Variations */}
        <FormGroup>
          <Label>Greeting Variations</Label>
          <p className="help-text">
            Add multiple greetings for variety in conversations
          </p>
          {formData.greetingVariations.map((greeting, index) => (
            <div key={index} className="greeting-input">
              <Input 
                value={greeting}
                onChange={(e) => updateGreeting(index, e.target.value)}
                placeholder="Enter a greeting..."
              />
              <Button 
                onClick={() => removeGreeting(index)}
                disabled={formData.greetingVariations.length === 1}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button onClick={addGreeting}>+ Add Greeting</Button>
        </FormGroup>
      </div>
      
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button 
          variant="primary" 
          onClick={handleSave}
          disabled={loading}
        >
          {loading ? 'Saving...' : (isEdit ? 'Update' : 'Create')}
        </Button>
      </div>
    </Modal>
  );
};
```

### 3. Receptionist Card Component
```jsx
const ReceptionistCard = ({ receptionist, onEdit, onDelete }) => {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  return (
    <Card className="receptionist-card">
      <CardHeader>
        <h4>{receptionist.name}</h4>
        <StatusBadge status={receptionist.status} />
      </CardHeader>
      
      <CardBody>
        <div className="info-row">
          <span className="label">Voice:</span>
          <span>{receptionist.voiceName}</span>
        </div>
        
        <div className="info-row">
          <span className="label">Created:</span>
          <span>{formatDate(receptionist.createdAt)}</span>
        </div>
        
        <div className="info-row">
          <span className="label">Greetings:</span>
          <span>{receptionist.greetingVariations?.length || 0} variations</span>
        </div>
      </CardBody>
      
      <CardFooter>
        <Button size="small" onClick={() => onEdit(receptionist)}>
          Edit
        </Button>
        <Button 
          size="small" 
          variant="danger"
          onClick={() => setShowDeleteConfirm(true)}
        >
          Delete
        </Button>
      </CardFooter>
      
      {showDeleteConfirm && (
        <ConfirmDialog
          title="Delete Receptionist"
          message={`Are you sure you want to delete "${receptionist.name}"?`}
          onConfirm={() => {
            onDelete(receptionist.id);
            setShowDeleteConfirm(false);
          }}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </Card>
  );
};
```

## Voice Preview Implementation
```javascript
const playVoicePreview = async (voiceId) => {
  const voice = voices.find(v => v.id === voiceId);
  if (voice?.preview_url) {
    const audio = new Audio(voice.preview_url);
    audio.play();
  }
};
```

## State Management (Redux/Context)
```javascript
// receptionistSlice.js
const receptionistSlice = createSlice({
  name: 'receptionists',
  initialState: {
    list: [],
    voices: [],
    defaultPrompts: {},
    loading: false,
    error: null
  },
  reducers: {
    setReceptionists: (state, action) => {
      state.list = action.payload;
    },
    setVoices: (state, action) => {
      state.voices = action.payload;
    },
    addReceptionist: (state, action) => {
      state.list.push(action.payload);
    },
    updateReceptionist: (state, action) => {
      const index = state.list.findIndex(r => r.id === action.payload.id);
      if (index !== -1) {
        state.list[index] = action.payload;
      }
    },
    removeReceptionist: (state, action) => {
      state.list = state.list.filter(r => r.id !== action.payload);
    }
  }
});
```

## Error Handling
```javascript
const handleApiError = (error) => {
  if (error.response?.status === 403) {
    toast.error('You do not have permission to manage receptionists');
  } else if (error.response?.status === 400) {
    toast.error(error.response.data.error || 'Invalid request');
  } else {
    toast.error('An error occurred. Please try again.');
  }
};
```

## UI/UX Recommendations

### 1. Visual Indicators
- Show "Active" or "Inactive" status badges
- Use green checkmarks for default/recommended settings
- Show voice gender icons (♂️/♀️) for quick identification

### 2. Loading States
- Show skeleton loaders while fetching receptionists
- Display spinners during save operations
- Implement optimistic updates for better UX

### 3. Empty States
```jsx
const EmptyState = () => (
  <div className="empty-state">
    <Icon name="phone" size="large" />
    <h3>No Receptionists Yet</h3>
    <p>Create your first virtual receptionist to start handling calls automatically</p>
    <Button onClick={openCreateModal}>Create First Receptionist</Button>
  </div>
);
```

### 4. Tooltips and Help Text
- Add tooltips explaining what each field does
- Include examples in placeholder text
- Provide links to documentation

## Testing Checklist
- [ ] Create receptionist with default settings
- [ ] Create receptionist with custom prompt
- [ ] Edit existing receptionist
- [ ] Delete receptionist (with confirmation)
- [ ] Test voice preview functionality
- [ ] Verify permission checks (non-admin users)
- [ ] Test error handling for API failures
- [ ] Verify greeting variations add/remove
- [ ] Test with multiple receptionists
- [ ] Verify responsive design on mobile

## Available Voices (Current List)
1. **Rachel** (female) - Professional and friendly
2. **Drew** (male) - Warm and professional  
3. **Hudson** (male) - Confident and clear
4. **Adriana** (female) - Energetic and welcoming
5. **Tilda** (female) - Calm and sophisticated

## Industry-Specific Defaults

### Mortgage Companies
- Voice: Rachel (female)
- Focus: Loan inquiries, rate questions, appointment scheduling

### Real Estate
- Voice: Drew (male)
- Focus: Property showings, listing inquiries, agent connections

### Insurance
- Voice: Adriana (female)
- Focus: Policy questions, claims, quotes

### Healthcare
- Voice: Tilda (female)
- Focus: Appointments, prescription refills, emergency routing

## Backend Integration Notes
- The backend automatically populates defaults based on organization industry
- If no industry is specified, generic defaults are used
- All prompts are stored in the `default_prompts` table
- Voice configurations are in the `voices` table
- Receptionist configurations are in `receptionist_configs` table

## Security Considerations
- All endpoints require authentication
- Organization-level permissions are enforced
- Users can only manage receptionists for their own organization
- System admins have access to all organizations

## Performance Tips
- Cache voice list (rarely changes)
- Implement pagination if organization has many receptionists
- Use debouncing for prompt text changes
- Lazy load voice preview audio files

This completes the frontend implementation guide for the receptionist system. The backend is fully ready with auto-population, industry defaults, and voice selection capabilities.