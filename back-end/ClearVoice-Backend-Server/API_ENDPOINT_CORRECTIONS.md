# CRITICAL API Endpoint Corrections for Frontend Team

## 🚨 **URGENT: Frontend is using incorrect endpoints**

Your frontend code is currently calling **incorrect API endpoints**. Here are the exact corrections needed:

## ❌ **Wrong Endpoints (causing 404 errors)**
```typescript
// WRONG - Don't use these:
POST /api/v1/modular-chat/session          // ❌ 404 Error
POST /api/v1/modular-chat/message          // ❌ 404 Error
```

## ✅ **Correct Endpoints (working endpoints)**
```typescript
// CORRECT - Use these instead:
POST /api/v1/modular-chat/sessions                    // ✅ Creates session
POST /api/v1/modular-chat/sessions/{sessionId}/messages   // ✅ Sends messages
```

## 🔧 **Required Frontend Code Changes**

### **Fix 1: Session Creation Endpoint**
```typescript
// Change this:
const response = await fetch(`${baseUrl}/api/v1/modular-chat/session`, {

// To this:
const response = await fetch(`${baseUrl}/api/v1/modular-chat/sessions`, {
```

### **Fix 2: Message Sending Endpoint**
```typescript
// Change this:
const response = await fetch(`${baseUrl}/api/v1/modular-chat/message`, {
  method: 'POST',
  headers: this.getAuthHeaders(),
  body: JSON.stringify({
    session_id: sessionId,
    message: message,
    chatbot_type: 'escalation_phrase_generator'
  })
});

// To this:
const response = await fetch(`${baseUrl}/api/v1/modular-chat/sessions/${sessionId}/messages`, {
  method: 'POST',
  headers: this.getAuthHeaders(),
  body: JSON.stringify({
    content: message,
    metadata: {
      chatbot_type: 'escalation_phrase_generator'
    }
  })
});
```

### **Fix 3: Session Creation Request Body**
```typescript
// Change this:
body: JSON.stringify({
  chatbot_type: 'escalation_phrase_generator',
  title: 'Receptionist Escalation Setup',
  user_id: userId,
  organization_id: organizationId
})

// To this:
body: JSON.stringify({
  chatbot_type: 'escalation_phrase_generator',
  metadata: {
    title: 'Receptionist Escalation Setup',
    user_id: userId,
    organization_id: organizationId
  }
})
```

## 🎯 **Summary of Changes Needed**

1. **Add 's' to session endpoint**: `/session` → `/sessions`
2. **Change message endpoint**: `/message` → `/sessions/{sessionId}/messages`
3. **Update request body structure** for both endpoints
4. **Include sessionId in message URL path**

## ✅ **Headers Required (you're already doing this correctly)**
```typescript
headers: {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer YOUR_JWT_TOKEN',
  'X-Organization-ID': 'YOUR_ORG_ID'
}
```

These endpoint corrections will resolve the 404 errors and allow the escalation chatbot to work properly.