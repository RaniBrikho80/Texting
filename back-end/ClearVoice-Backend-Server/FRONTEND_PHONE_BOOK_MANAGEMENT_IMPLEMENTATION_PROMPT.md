# Frontend Phone Book Management Implementation Prompt

## Overview
Implement a comprehensive phone book management component that appears when clicking the "Manage Routes" button in the Call Route Management section during receptionist creation. This component will allow users to manually create, manage, and configure phone book entries for their AI receptionist, with optional CSV import functionality.

## Component Integration Point
**Location**: Receptionist Creation Flow → Call Route Management → "Manage Routes" Button
**Trigger**: When user clicks "Manage Routes" button (as shown in the provided screenshot)
**Display**: Modal or slide-out panel component

## Backend API Endpoints Available

The following API routes have been created in `src/domains/telephony/routes/phone-book-routes.js`:

```javascript
// Category Management
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/categories
POST   /api/v1/telephony/receptionists/:receptionistId/phone-book/categories
PUT    /api/v1/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId
DELETE /api/v1/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId

// Entry Management
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/entries
POST   /api/v1/telephony/receptionists/:receptionistId/phone-book/entries
PUT    /api/v1/telephony/receptionists/:receptionistId/phone-book/entries/:entryId
DELETE /api/v1/telephony/receptionists/:receptionistId/phone-book/entries/:entryId

// Bulk Operations
POST   /api/v1/telephony/receptionists/:receptionistId/phone-book/import
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/export
POST   /api/v1/telephony/receptionists/:receptionistId/phone-book/validate-import

// Search & Lookup
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/search?q={query}
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/emergency-contacts
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/department-contacts/:department

// Analytics
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/analytics
GET    /api/v1/telephony/receptionists/:receptionistId/phone-book/popular-entries
```

## Component Structure

### Main Component: `PhoneBookManager.jsx`
```jsx
// Location: src/components/receptionist/PhoneBookManager.jsx
// Props: { receptionistId, isOpen, onClose, organizationId }

const PhoneBookManager = ({ receptionistId, isOpen, onClose, organizationId }) => {
  // Component implementation focused on manual entry management
}
```

### Sub-Components Required:
1. **`PhoneBookEntryList.jsx`** - Display and manage entries (PRIMARY)
2. **`PhoneBookEntryForm.jsx`** - Add/Edit individual entries (PRIMARY)
3. **`PhoneBookCategoryManager.jsx`** - Category CRUD operations (PRIMARY)
4. **`PhoneBookSearch.jsx`** - Search and filter functionality (PRIMARY)
5. **`PhoneBookCSVImport.jsx`** - CSV import functionality (SECONDARY)
6. **`PhoneBookAnalytics.jsx`** - Usage statistics and popular contacts (SECONDARY)

## Primary Features (Manual Entry Management)

### 1. Manual Entry Creation & Management
**Component**: `PhoneBookEntryForm.jsx` (PRIMARY FOCUS)

**Features**:
- Prominent "Add New Contact" button
- Clean, intuitive form interface
- Real-time validation feedback
- Auto-save functionality
- Quick duplicate detection
- Form field suggestions and auto-complete

**Form Fields**:
- **Name*** (required, text input with validation)
- **Phone Number*** (required, formatted input with country code support)
- **Category*** (dropdown with color indicators)
- **Department** (text input with autocomplete from existing departments)
- **Email** (optional, with validation)
- **Extension** (optional, numeric input)
- **Availability Schedule** (optional, time picker grid)
- **Notes** (textarea, max 1000 chars, with character counter)

**Form UX Enhancements**:
- Smart phone number formatting as user types
- Email validation with suggestions for common domains
- Category color preview in dropdown
- Department autocomplete from existing entries
- Form progress indicator for required fields
- Save draft functionality

### 2. Entry List Management
**Component**: `PhoneBookEntryList.jsx` (PRIMARY FOCUS)

**Features**:
- Clean, modern table/card view with toggle option
- Inline editing for quick updates
- Sort by name, department, category, or date added
- Filter by category, department, or category status
- Multi-select for bulk operations
- Quick action buttons (Edit, Delete, Duplicate)

**Table/Card Display**:
- **Card View**: Photo placeholder, name, phone, department, category badge
- **Table View**: Compact rows with all essential information
- **List Controls**: View toggle, sort dropdown, filter chips
- **Quick Actions**: Edit icon, delete icon, duplicate icon
- **Status Indicators**: Category badge, recent activity indicator

### 3. Category Management System
**Component**: `PhoneBookCategoryManager.jsx` (PRIMARY FOCUS)

**Features**:
- Create custom categories with color coding
- Edit existing categories (name, color, description)
- View category usage statistics
- Organize entries by category
- Quick category assignment during entry creation

**Default Categories to Create**:
- **Staff** (Blue) - Internal employees
- **External** (Green) - External partners/clients
- **Departments** (Purple) - Department main lines
- **Vendors** (Orange) - Service providers
- **Personal** (Gray) - Personal contacts

**Category Interface**:
- Grid view of categories with color coding
- Add category button prominently displayed
- Edit category inline or in modal
- Category usage count display
- Color picker with preset options

### 4. Search & Filter System
**Component**: `PhoneBookSearch.jsx` (PRIMARY FOCUS)

**Features**:
- Prominent search bar at top of entry list
- Real-time search as user types
- Advanced filter dropdown with multiple criteria
- Recent searches quick access
- Search result highlighting
- Filter by multiple criteria simultaneously

**Search Interface**:
- Search input with search icon and clear button
- Filter dropdown with checkboxes for categories
- Department filter dropdown
- Clear all filters button
- Active filter chips display

## Secondary Features (Import & Analytics)

### 5. CSV Import System
**Component**: `PhoneBookCSVImport.jsx` (SECONDARY FEATURE)

**Features**:
- Simple file upload button (not drag-and-drop)
- CSV template download link
- Import preview before confirmation
- Validation error reporting
- Progress indicator during import
- Import history log

**CSV Import Interface**:
- Located in separate tab or collapsible section
- "Import from CSV" button
- "Download Template" link
- File selector (standard HTML input)
- Preview table showing first 5 rows
- Import confirmation dialog

**CSV Format Expected**:
```csv
name,phone_number,department,category,email,notes,extension
John Smith,+1234567890,Sales,Staff,john@company.com,Sales Manager,101
Reception,+1234567891,Front Desk,Staff,reception@company.com,,100
```

### 6. Analytics Dashboard
**Component**: `PhoneBookAnalytics.jsx` (SECONDARY FEATURE)

**Features**:
- Basic usage statistics
- Most contacted entries
- Category distribution
- Simple charts and graphs
- Export analytics data

## UI/UX Design Guidelines

### 1. Modal Layout (Focused on Manual Entry)
```jsx
<Modal size="5xl" isOpen={isOpen} onClose={onClose}>
  <ModalHeader>
    <div className="flex justify-between items-center">
      <div>
        <h2>Phone Book Management</h2>
        <p>Manage contacts for {receptionistName}</p>
      </div>
      <Button 
        variant="primary" 
        onClick={() => setShowAddForm(true)}
        className="bg-blue-600 hover:bg-blue-700"
      >
        + Add New Contact
      </Button>
    </div>
  </ModalHeader>
  
  <ModalBody>
    <div className="space-y-6">
      {/* Search and Filters - Always Visible */}
      <PhoneBookSearch />
      
      {/* Main Content Area */}
      {showAddForm ? (
        <PhoneBookEntryForm onSave={handleSave} onCancel={() => setShowAddForm(false)} />
      ) : (
        <PhoneBookEntryList />
      )}
      
      {/* Secondary Features in Collapsible Sections */}
      <Accordion>
        <AccordionItem title="Categories" icon={FolderIcon}>
          <PhoneBookCategoryManager />
        </AccordionItem>
        <AccordionItem title="Import from CSV" icon={UploadIcon}>
          <PhoneBookCSVImport />
        </AccordionItem>
        <AccordionItem title="Usage Analytics" icon={ChartIcon}>
          <PhoneBookAnalytics />
        </AccordionItem>
      </Accordion>
    </div>
  </ModalBody>
  
  <ModalFooter>
    <div className="flex justify-between">
      <span className="text-sm text-gray-500">
        {totalEntries} contacts • {categoriesCount} categories
      </span>
      <div>
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={handleSave}>Save Changes</Button>
      </div>
    </div>
  </ModalFooter>
</Modal>
```

### 2. Entry Form Design (Primary Focus)
```jsx
<div className="bg-white rounded-lg border p-6">
  <h3 className="text-lg font-semibold mb-4">
    {isEditing ? 'Edit Contact' : 'Add New Contact'}
  </h3>
  
  <div className="grid grid-cols-2 gap-4">
    <div className="col-span-2">
      <label className="block text-sm font-medium mb-1">
        Contact Name *
      </label>
      <input 
        type="text" 
        className="w-full border rounded-lg px-3 py-2"
        placeholder="Enter full name"
      />
    </div>
    
    <div>
      <label className="block text-sm font-medium mb-1">
        Phone Number *
      </label>
      <input 
        type="tel" 
        className="w-full border rounded-lg px-3 py-2"
        placeholder="+1 (555) 123-4567"
      />
    </div>
    
    <div>
      <label className="block text-sm font-medium mb-1">
        Category *
      </label>
      <select className="w-full border rounded-lg px-3 py-2">
        <option>Select category...</option>
        <option>👥 Staff</option>
        <option>🌐 External</option>
        <option>🏢 Departments</option>
      </select>
    </div>
    
    {/* Additional form fields... */}
  </div>
  
  <div className="flex justify-end space-x-3 mt-6">
    <Button variant="outline" onClick={onCancel}>Cancel</Button>
    <Button variant="primary" onClick={onSave}>
      {isEditing ? 'Update Contact' : 'Add Contact'}
    </Button>
  </div>
</div>
```

### 3. Entry List Design
```jsx
<div className="space-y-4">
  {/* View Controls */}
  <div className="flex justify-between items-center">
    <div className="flex space-x-2">
      <Button 
        size="sm" 
        variant={viewMode === 'table' ? 'primary' : 'outline'}
        onClick={() => setViewMode('table')}
      >
        Table View
      </Button>
      <Button 
        size="sm" 
        variant={viewMode === 'cards' ? 'primary' : 'outline'}
        onClick={() => setViewMode('cards')}
      >
        Card View
      </Button>
    </div>
    
    <div className="flex items-center space-x-2">
      <span className="text-sm text-gray-500">{filteredEntries.length} contacts</span>
      <select className="border rounded px-2 py-1 text-sm">
        <option>Sort by Name</option>
        <option>Sort by Department</option>
        <option>Sort by Date Added</option>
      </select>
    </div>
  </div>
  
  {/* Entry List */}
  {viewMode === 'table' ? (
    <EntryTable entries={entries} onEdit={handleEdit} onDelete={handleDelete} />
  ) : (
    <EntryCards entries={entries} onEdit={handleEdit} onDelete={handleDelete} />
  )}
</div>
```

## State Management

### 1. Primary State Structure
```jsx
const [state, setState] = useState({
  // Core entry management
  entries: [],
  categories: [],
  selectedEntry: null,
  showAddForm: false,
  editingEntry: null,
  
  // UI state
  loading: false,
  viewMode: 'table', // 'table' or 'cards'
  searchQuery: '',
  selectedCategory: null,
  selectedEntries: [],
  
  // Secondary features
  showImport: false,
  showAnalytics: false,
  importProgress: 0,
  
  // Pagination
  pagination: {
    page: 1,
    limit: 20,
    total: 0
  }
});
```

### 2. API Integration Hooks
```jsx
// Primary hooks for manual entry management
const usePhoneBookEntries = (receptionistId, filters, pagination) => {
  // Fetch and manage entries with CRUD operations
};

const usePhoneBookCategories = (receptionistId) => {
  // Fetch and manage categories
};

// Secondary hooks for additional features
const usePhoneBookImport = (receptionistId) => {
  // Handle CSV import (secondary feature)
};

const usePhoneBookAnalytics = (receptionistId, dateRange) => {
  // Fetch analytics data (secondary feature)
};
```

## Implementation Priority

### Phase 1: Core Manual Entry Management (PRIMARY)
1. Create main `PhoneBookManager.jsx` component
2. Implement `PhoneBookEntryForm.jsx` with full validation
3. Create `PhoneBookEntryList.jsx` with table/card views
4. Add `PhoneBookSearch.jsx` with real-time filtering
5. Implement `PhoneBookCategoryManager.jsx`

### Phase 2: Enhanced UX Features
1. Add inline editing capabilities
2. Implement bulk selection and operations
3. Add form auto-save and draft functionality
4. Enhance search with advanced filters

### Phase 3: Secondary Features
1. Add `PhoneBookCSVImport.jsx` (simple file upload)
2. Create `PhoneBookAnalytics.jsx` with basic charts
3. Add export functionality
4. Implement import history

## Key UX Principles

### 1. Manual Entry First
- Prominent "Add New Contact" button always visible
- Form is clean, intuitive, and validates in real-time
- Quick access to edit existing entries
- Minimal clicks to create a new contact

### 2. Progressive Disclosure
- Core functionality (manual entry) is immediately visible
- Secondary features (import, analytics) are in collapsible sections
- Advanced options are hidden behind "Advanced" sections

### 3. Immediate Feedback
- Real-time validation on form fields
- Instant search results as user types
- Visual confirmation of successful operations
- Clear error messages with guidance

### 4. Efficient Workflow
- Quick keyboard shortcuts for common actions
- Inline editing for minor changes
- Bulk operations for efficiency
- Smart defaults and suggestions

This approach prioritizes manual entry creation while maintaining CSV import as a useful but secondary feature, creating a more intuitive and user-friendly phone book management experience.

## Integration with Receptionist Creation Flow

### 1. Receptionist Creation Request Format
When creating a receptionist, include optional `phoneBookData` in the request:

```javascript
// POST /api/v1/telephony/receptionists
{
  organizationId: "uuid",
  agentName: "Reception Assistant",
  businessName: "My Company",
  voiceId: "voice-uuid",
  // ... other receptionist fields
  
  // NEW: Optional phone book data
  phoneBookData: {
    entries: [
      {
        name: "John Smith",
        phone_number: "+1234567890", 
        department: "Sales",
        category: "Staff",
        email: "john@company.com",
        notes: "Sales Manager",
        extension: "101"
      },
      {
        name: "Main Reception", 
        phone_number: "+1234567891",
        department: "Front Desk",
        category: "Staff", 
        extension: "100"
      }
    ]
  }
}
```

### 2. Frontend Integration in Receptionist Creation
**Add to your receptionist creation component:**

```jsx
// In ReceptionistCreationFlow.jsx or similar
const [phoneBookData, setPhoneBookData] = useState(null);
const [showPhoneBookModal, setShowPhoneBookModal] = useState(false);

// In the Call Route Management section
<div className="call-route-management">
  <h3>Call Route Management</h3>
  <p>Configure advanced routing rules and destinations</p>
  
  {/* Phone Book Management Section */}
  <div className="phone-book-section mt-4 p-4 border rounded-lg bg-gray-50">
    <div className="flex justify-between items-center">
      <div>
        <h4 className="font-medium text-gray-900">Phone Book</h4>
        <p className="text-sm text-gray-600">
          Configure contacts for call routing and transfers
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => setShowPhoneBookModal(true)}
        className="flex items-center space-x-2"
      >
        <PhoneIcon className="w-4 h-4" />
        <span>Manage Routes</span>
      </Button>
    </div>
    
    {/* Show phone book summary */}
    {phoneBookData && (
      <div className="mt-3 flex items-center space-x-4 text-sm text-gray-600">
        <span>{phoneBookData.totalEntries || 0} contacts</span>
        <span>{phoneBookData.totalCategories || 0} categories</span>
        <Button 
          size="sm" 
          variant="ghost"
          onClick={() => setShowPhoneBookModal(true)}
        >
          Edit
        </Button>
      </div>
    )}
  </div>
</div>

{/* Phone Book Modal */}
<PhoneBookModal
  isOpen={showPhoneBookModal}
  onClose={() => setShowPhoneBookModal(false)}
  organizationId={organizationId}
  onSave={(data) => {
    setPhoneBookData(data);
    setShowPhoneBookModal(false);
  }}
  mode="creation" // Special mode for creation flow
  initialData={phoneBookData} // Pass existing data for editing
/>
```

### 3. Phone Book Modal for Creation Mode
**Modify PhoneBookModal to handle creation mode:**

```jsx
const PhoneBookModal = ({ 
  isOpen, 
  onClose, 
  organizationId,
  onSave,
  mode = "creation", // "creation" or "edit"
  initialData = null
}) => {
  // In creation mode, manage data locally instead of API calls
  const [localEntries, setLocalEntries] = useState(initialData?.entries || []);
  const [localCategories, setLocalCategories] = useState([
    { id: 'temp-staff', name: 'Staff', color: '#3B82F6' },
    { id: 'temp-external', name: 'External', color: '#10B981' },
    { id: 'temp-departments', name: 'Departments', color: '#8B5CF6' },
    { id: 'temp-vendors', name: 'Vendors', color: '#F59E0B' },
    { id: 'temp-personal', name: 'Personal', color: '#6B7280' }
  ]);

  const handleSave = () => {
    // Format data for receptionist creation
    const phoneBookData = {
      entries: localEntries.map(entry => ({
        name: entry.name,
        phone_number: entry.phone_number,
        department: entry.department,
        category: localCategories.find(c => c.id === entry.category_id)?.name,
        email: entry.email,
        notes: entry.notes,
        extension: entry.extension
      })),
      totalEntries: localEntries.length,
      totalCategories: localCategories.length
    };
    
    onSave(phoneBookData);
  };
  
  // Rest of component logic...
};
```

### 4. Final Receptionist Creation
**When submitting the receptionist creation form:**

```jsx
const handleCreateReceptionist = async () => {
  try {
    const receptionistData = {
      organizationId,
      agentName,
      businessName,
      voiceId,
      timezone,
      businessHours,
      phoneNumber,
      // ... other fields
      
      // Include phone book data if configured
      phoneBookData: phoneBookData
    };

    const response = await fetch('/api/v1/telephony/receptionists', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${getAuthToken()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(receptionistData)
    });

    const result = await response.json();
    
    if (result.success) {
      // Phone book entries were automatically created
      console.log('Receptionist created with phone book:', result.phoneBook);
      
      // Show success message with phone book summary
      if (result.phoneBook?.success) {
        showNotification(`Receptionist created with ${result.phoneBook.totalEntries} contacts`);
      }
    }
  } catch (error) {
    console.error('Error creating receptionist:', error);
  }
};
```

### 5. Backend Integration Complete ✅
The backend now supports phone book creation during receptionist setup:

**Receptionist Creation Endpoint Updated:**
- [`src/domains/telephony/routes/receptionist-routes.js`](src/domains/telephony/routes/receptionist-routes.js:143) - Accepts `phoneBookData` parameter
- [`src/domains/telephony/services/ReceptionistService.js`](src/domains/telephony/services/ReceptionistService.js:165) - Processes phone book data
- [`src/domains/telephony/services/ReceptionistService.js`](src/domains/telephony/services/ReceptionistService.js:1037) - Creates phone book entries and categories

**Backend Response Format:**
```javascript
{
  success: true,
  agent: { /* agent data */ },
  config: { /* receptionist config */ },
  prompt: "generated prompt text",
  phoneBook: {
    success: true,
    categories: [{ /* created categories */ }],
    entries: [{ /* created entries */ }],
    errors: [], // Any entry creation errors
    totalEntries: 5,
    totalCategories: 5
  }
}
```

## Key Integration Points

✅ **Backend Support Added** - Receptionist creation now accepts phone book data
✅ **Default Categories Created** - Automatically creates Staff, External, Departments, Vendors, Personal categories
✅ **Entry Processing** - Maps category names to IDs and creates entries
✅ **Error Handling** - Phone book creation errors don't fail receptionist creation
✅ **Response Format** - Returns phone book creation results in receptionist response

The phone book system is now fully integrated with the receptionist creation flow!