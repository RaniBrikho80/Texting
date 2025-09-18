# Frontend User Creation Button Implementation

## Issue
The "Create User" button in the master admin user creation form is not functional. When clicked, nothing happens. The form displays correctly with all fields populated, but the button needs to be connected to the backend API.

## Required Implementation

### 1. API Endpoint to Use
**Endpoint**: `POST /api/v1/users/create-with-organization`

**Request Headers**:
```javascript
{
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${authToken}` // Master admin token
}
```

**Request Body**:
```javascript
{
  "email": "user@example.com",
  "username": "username",
  "password": "userpassword",
  "full_name": "First Last",
  "system_role": "agent",
  "organization_id": "uuid-of-selected-organization",
  "role_id": "uuid-of-selected-role"
}
```

**Success Response** (200):
```javascript
{
  "success": true,
  "message": "User created successfully",
  "data": {
    "user": {
      "id": "user-uuid",
      "email": "user@example.com",
      "username": "username",
      "firstName": "First",
      "lastName": "Last"
    },
    "membership": {
      "id": "membership-uuid",
      "organizationId": "org-uuid",
      "roleId": "role-uuid",
      "roleName": "Organization Admin"
    }
  }
}
```

**Error Response** (400/500):
```javascript
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error message"
}
```

### 2. Form Validation Required

Before making the API call, validate:

1. **Email**: Must be valid email format and not empty
2. **Username**: Must be at least 3 characters, no spaces, alphanumeric + underscores only
3. **Password**: Must be at least 8 characters
4. **First Name**: Required, not empty
5. **Last Name**: Required, not empty
6. **Full Name**: Combine first and last name
7. **Organization**: Must be selected (not empty)
8. **Role**: Must be selected (not empty)
9. **System Role**: Should be set to "agent" for regular users

### 3. Button Implementation Steps

1. **Add onClick Handler**: Connect the "Create User" button to a function that:
   - Validates all form fields
   - Shows loading state on button
   - Makes API call
   - Handles success/error responses

2. **Loading State**: 
   - Disable button during API call
   - Show loading spinner or change button text to "Creating..."

3. **Success Handling**:
   - Show success message/toast
   - Clear the form
   - Close the modal/dialog
   - Refresh the user list if applicable

4. **Error Handling**:
   - Display error message to user
   - Keep form open with data intact
   - Re-enable the button

### 4. Example Implementation Structure

```javascript
const handleCreateUser = async () => {
  // 1. Validate form
  if (!validateForm()) {
    return;
  }

  // 2. Set loading state
  setIsLoading(true);

  try {
    // 3. Prepare request data
    const userData = {
      email: formData.email,
      username: formData.username,
      password: formData.password,
      full_name: `${formData.firstName} ${formData.lastName}`,
      system_role: "agent", // Default system role for regular users
      organization_id: formData.selectedOrganization,
      role_id: formData.selectedRole
    };

    // 4. Make API call
    const response = await fetch('/api/v1/users/create-with-organization', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(userData)
    });

    const result = await response.json();

    if (result.success) {
      // 5. Handle success
      showSuccessMessage('User created successfully');
      clearForm();
      closeModal();
      refreshUserList();
    } else {
      // 6. Handle API error
      showErrorMessage(result.message || 'Failed to create user');
    }
  } catch (error) {
    // 7. Handle network error
    showErrorMessage('Network error. Please try again.');
    console.error('User creation error:', error);
  } finally {
    // 8. Reset loading state
    setIsLoading(false);
  }
};
```

### 5. Form Data Collection

Ensure you're collecting data from all form fields:
- Email input field
- Username input field
- Password input field
- First Name input field
- Last Name input field
- Organization dropdown (get the selected organization ID)
- Role dropdown (get the selected role ID)

**Important**: Combine first and last name into `full_name` field for the API request.

### 6. Authentication Token

Make sure you have access to the master admin authentication token for the API call. This should be stored in your authentication context/state.

### 7. User Feedback

Implement proper user feedback:
- Loading indicators during API call
- Success messages when user is created
- Clear error messages for validation failures
- Clear error messages for API failures

## Testing

After implementation, test:
1. Valid user creation with all fields filled
2. Validation errors for empty/invalid fields
3. API error handling (try with invalid data)
4. Network error handling (disconnect internet)
5. Success flow (user created and form cleared)

## Notes

- The backend API is already implemented and working
- The role dropdown should show "Organization Admin" as the default role
- Make sure to use the exact API endpoint path: `/api/v1/users/create-user`
- The organizationId and roleId should be UUIDs from the dropdown selections
- Password should be sent as plain text (backend handles hashing)