# Frontend Chat Complete Implementation Guide

## 🎯 Complete Working Chat Implementation

Give this to your frontend AI programmer for a fully functional chat interface:

---

## Backend API Overview

The backend chat system is **fully implemented** and supports:
- ✅ Real-time streaming AI responses via Socket.IO
- ✅ Session management and conversation history
- ✅ Tool/function calling (email validation, company lookup, account creation)
- ✅ Message editing, regeneration, and branching
- ✅ Memory system for context retention
- ✅ Anonymous user support for lead generation

## 🔧 Complete Frontend Implementation

### 1. **Socket.IO Connection Setup**

```typescript
import { io, Socket } from 'socket.io-client';

class ChatClient {
  private socket: Socket | null = null;
  private sessionId: string | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.initializeSocket();
  }

  private initializeSocket() {
    const isDev = process.env.NODE_ENV === 'development';
    const baseUrl = isDev ? 'http://localhost:3000' : 'https://clearaivoice.com';

    this.socket = io(baseUrl, {
      path: '/api/v1/socket.io/', // CRITICAL: Must match backend path
      transports: ['websocket', 'polling'],
      autoConnect: false,
      withCredentials: true,
    });

    this.setupEventListeners();
  }

  private setupEventListeners() {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connected', (data) => {
      console.log('✅ Chat connected:', data);
      this.isConnected = true;
    });

    this.socket.on('connect_error', (error) => {
      console.error('❌ Connection failed:', error);
      this.isConnected = false;
    });

    // Session events
    this.socket.on('session_started', (data) => {
      console.log('📝 Session started:', data.session);
      this.sessionId = data.session.id;
    });

    // Message events
    this.socket.on('message_added', (data) => {
      console.log('💬 Message added:', data.message);
      // Update your UI with the new message
    });

    // Streaming events
    this.socket.on('stream_chunk', (data) => {
      console.log('📊 Stream chunk:', data);
      // Append content to the current message
      this.handleStreamChunk(data);
    });

    this.socket.on('stream_complete', (data) => {
      console.log('✅ Stream complete:', data);
      // Mark message as complete
    });

    // Tool calling events
    this.socket.on('tool_call_start', (data) => {
      console.log('🔧 Tool call started:', data);
      // Show tool execution UI
    });

    this.socket.on('tool_call_result', (data) => {
      console.log('📊 Tool result:', data);
      // Display tool results
    });

    // Error handling
    this.socket.on('error', (data) => {
      console.error('❌ Error:', data.message);
      // Show error to user
    });

    // State updates
    this.socket.on('message_state_update', (data) => {
      console.log('🔄 Message state:', data);
      // Update message state in UI
    });
  }

  // Connect to chat
  async connect() {
    if (!this.socket || this.isConnected) return;
    
    this.socket.connect();
    
    // Wait for connection
    return new Promise((resolve) => {
      this.socket!.once('connected', () => {
        resolve(true);
      });
    });
  }

  // Start a new chat session
  async startSession(title?: string, metadata?: any) {
    if (!this.socket || !this.isConnected) {
      await this.connect();
    }

    return new Promise((resolve) => {
      this.socket!.emit('chat_message', {
        type: 'create_session',
        title: title || 'New Chat',
        metadata: metadata || {}
      });

      this.socket!.once('session_started', (data) => {
        resolve(data.session);
      });
    });
  }

  // Send a message
  async sendMessage(content: string, metadata?: any) {
    if (!this.sessionId) {
      // Auto-create session if needed
      await this.startSession();
    }

    this.socket!.emit('chat_message', {
      type: 'send_message',
      content,
      contentType: 'text',
      metadata: metadata || {}
    });
  }

  // Handle streaming chunks
  private handleStreamChunk(data: any) {
    const { messageId, content, isFirst, toolCalls } = data;
    
    // Update your message UI
    // This is where you append content to the assistant's message
    
    if (toolCalls) {
      // Handle tool calls
      console.log('Tool calls:', toolCalls);
    }
  }

  // Abort current generation
  abortGeneration() {
    this.socket!.emit('chat_message', {
      type: 'abort_generation'
    });
  }

  // Regenerate last message
  regenerateMessage(messageId: string) {
    this.socket!.emit('chat_message', {
      type: 'regenerate_message',
      messageId
    });
  }

  // Edit a message
  editMessage(messageId: string, newContent: string) {
    this.socket!.emit('chat_message', {
      type: 'edit_message',
      messageId,
      content: newContent
    });
  }

  // Disconnect
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.isConnected = false;
      this.sessionId = null;
    }
  }
}
```

### 2. **React Component Example**

```tsx
import React, { useState, useEffect, useRef } from 'react';
import { ChatClient } from './ChatClient';

export function ChatInterface() {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentStreamingMessage, setCurrentStreamingMessage] = useState<string>('');
  const chatClient = useRef<ChatClient | null>(null);

  useEffect(() => {
    // Initialize chat client
    chatClient.current = new ChatClient();
    
    // Setup event listeners
    const socket = (chatClient.current as any).socket;
    
    socket.on('message_added', (data: any) => {
      setMessages(prev => [...prev, data.message]);
    });

    socket.on('stream_chunk', (data: any) => {
      if (data.isFirst) {
        setCurrentStreamingMessage(data.content);
      } else {
        setCurrentStreamingMessage(prev => prev + data.content);
      }
    });

    socket.on('stream_complete', () => {
      setIsLoading(false);
      setCurrentStreamingMessage('');
    });

    // Connect and start session
    chatClient.current.connect().then(() => {
      chatClient.current!.startSession('Lojiq Lead Generation');
    });

    return () => {
      chatClient.current?.disconnect();
    };
  }, []);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input;
    setInput('');
    setIsLoading(true);

    // Add user message to UI immediately
    setMessages(prev => [...prev, {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    }]);

    // Send to backend
    await chatClient.current!.sendMessage(userMessage);
  };

  return (
    <div className="chat-container">
      <div className="messages">
        {messages.map((msg, idx) => (
          <div key={idx} className={`message ${msg.role}`}>
            <strong>{msg.role === 'user' ? 'You' : 'Assistant'}:</strong>
            <p>{msg.content}</p>
          </div>
        ))}
        
        {currentStreamingMessage && (
          <div className="message assistant streaming">
            <strong>Assistant:</strong>
            <p>{currentStreamingMessage}<span className="cursor">▊</span></p>
          </div>
        )}
      </div>

      <div className="input-area">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
          placeholder="Type your message..."
          disabled={isLoading}
        />
        <button onClick={sendMessage} disabled={isLoading}>
          {isLoading ? 'Sending...' : 'Send'}
        </button>
      </div>
    </div>
  );
}
```

### 3. **Message Flow Sequence**

```mermaid
sequenceDiagram
    participant F as Frontend
    participant B as Backend
    participant O as OpenRouter AI

    F->>B: Connect Socket.IO
    B->>F: connected event
    
    F->>B: create_session
    B->>F: session_started
    
    F->>B: send_message
    B->>F: message_added (user)
    B->>F: message_state_update (queued)
    
    B->>O: Stream AI request
    B->>F: message_state_update (first_token)
    
    loop Streaming
        O->>B: Chunk
        B->>F: stream_chunk
    end
    
    O->>B: Complete
    B->>F: stream_complete
    B->>F: message_added (assistant)
```

### 4. **Tool Calling Example**

When the AI needs to call a tool (e.g., validate email, create account):

```typescript
socket.on('tool_call_start', (data) => {
  // data = {
  //   toolName: 'validate_email',
  //   arguments: { email: 'user@example.com' },
  //   messageId: 'msg_123'
  // }
  
  // Show UI indicator
  showToolExecuting(data.toolName);
});

socket.on('tool_call_result', (data) => {
  // data = {
  //   toolName: 'validate_email',
  //   result: { valid: true, domain: 'example.com' },
  //   messageId: 'msg_123'
  // }
  
  // Display result in chat
  displayToolResult(data);
});
```

### 5. **Complete Event Reference**

**Outgoing Events (Frontend → Backend):**
- `chat_message` with type:
  - `create_session` - Start new chat session
  - `send_message` - Send user message
  - `abort_generation` - Stop current AI response
  - `regenerate_message` - Regenerate a message
  - `edit_message` - Edit previous message
  - `end_session` - End chat session

**Incoming Events (Backend → Frontend):**
- `connected` - Socket connected successfully
- `session_started` - New session created
- `message_added` - New message added to chat
- `stream_chunk` - Streaming content chunk
- `stream_complete` - Streaming finished
- `message_state_update` - Message state changed
- `tool_call_start` - Tool execution started
- `tool_call_result` - Tool execution completed
- `error` - Error occurred

### 6. **Testing Your Implementation**

```typescript
// Test connection and basic chat
async function testChat() {
  const client = new ChatClient();
  
  // Connect
  await client.connect();
  console.log('✅ Connected');
  
  // Start session
  const session = await client.startSession('Test Chat');
  console.log('✅ Session started:', session);
  
  // Send test message
  await client.sendMessage('Hello, can you help me create an account?');
  console.log('✅ Message sent');
  
  // Should receive streaming response
}
```

### 7. **Common Issues & Solutions**

**Issue: No response after sending message**
- Ensure you created a session first
- Check Socket.IO path is `/api/v1/socket.io/`
- Verify connection is established before sending

**Issue: Streaming not working**
- Listen for `stream_chunk` events, not just `message_added`
- Handle `isFirst` flag to reset content

**Issue: Tool calls not executing**
- Backend needs proper user context
- For anonymous users, some tools may be restricted

## 🚀 Quick Start Checklist

1. ✅ Update Socket.IO connection with path: `/api/v1/socket.io/`
2. ✅ Connect socket and wait for `connected` event
3. ✅ Create session with `create_session` message type
4. ✅ Send messages with `send_message` type
5. ✅ Listen for `stream_chunk` events for real-time responses
6. ✅ Handle tool calling events for interactive features

## 📝 Example First Message Flow

```javascript
// 1. Connect
socket.connect();

// 2. Wait for connection
socket.on('connected', () => {
  // 3. Create session
  socket.emit('chat_message', {
    type: 'create_session',
    title: 'Lead Generation Chat'
  });
});

// 4. Wait for session
socket.on('session_started', (data) => {
  // 5. Send first message
  socket.emit('chat_message', {
    type: 'send_message',
    content: 'Hi, I need help setting up an account'
  });
});

// 6. Receive streaming response
socket.on('stream_chunk', (data) => {
  console.log('AI says:', data.content);
});
```

The backend is **fully ready** - just implement this frontend code and your chat will work! 🎉