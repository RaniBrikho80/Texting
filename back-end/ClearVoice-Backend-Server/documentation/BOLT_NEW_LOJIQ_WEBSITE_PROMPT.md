# COMPREHENSIVE TECHNICAL SPECIFICATION: Lojiq AI Voice Agent Website with Intelligent Lead Capture Chat Interface

## PROJECT OVERVIEW

Create a Fortune 500-caliber website for Lojiq (ClearVoice.AI) that showcases cutting-edge AI voice agent technology. The website must feature a ChatGPT-inspired conversational interface that appears ONLY after users click the "Sign Up" CTA. The chat interface serves as a sophisticated gateway to the backend AI system that intelligently guides users through the signup process while collecting comprehensive lead data through natural conversation.

## CRITICAL CONFIGURATION

### API Endpoints
- **Base URL**: https://clearaivoice.com
- **REST API Base**: https://clearaivoice.com/api/v1
- **WebSocket URL**: wss://clearaivoice.com (standard WebSocket protocol on same domain)
- **File Upload Endpoint**: https://clearaivoice.com/api/v1/chat/upload

### Environment Configuration
The application must support environment variables for development and production:
- Development: http://localhost:3000 → http://localhost:6000
- Production: https://clearaivoice.com → https://clearaivoice.com

## TECHNICAL ARCHITECTURE REQUIREMENTS

### 1. Technology Stack Selection

**MANDATORY Technologies** (optimized for Bolt.new compatibility):
- **Framework**: Next.js 14+ with App Router (provides best SEO and performance)
- **Language**: TypeScript with strict mode enabled
- **Styling**: Tailwind CSS for utility-first styling
- **Animation Library**: Framer Motion for smooth 60fps animations
- **UI Component Library**: Shadcn/ui (copy components directly, no npm install)
- **3D Graphics**: Three.js with React Three Fiber for WebGL animations
- **Real-time Communication**: Socket.IO Client v4+
- **State Management**: Zustand (lightweight and TypeScript-friendly)
- **Form Handling**: React Hook Form with Zod validation
- **Icons**: Lucide React (tree-shakeable icons)
- **Markdown Rendering**: React Markdown with code syntax highlighting
- **Analytics**: Google Analytics 4 with custom event tracking

### 2. Project Structure

```
MANDATORY FILE STRUCTURE:
/
├── src/
│   ├── app/                      # Next.js 14 App Directory
│   │   ├── layout.tsx           # Root layout with providers
│   │   ├── page.tsx            # Landing page
│   │   ├── globals.css         # Global styles
│   │   ├── robots.txt          # SEO robots file
│   │   └── sitemap.xml         # SEO sitemap
│   ├── components/
│   │   ├── landing/            # Landing page components
│   │   │   ├── HeroSection.tsx
│   │   │   ├── Features.tsx
│   │   │   ├── TrustIndicators.tsx
│   │   │   ├── SocialProof.tsx
│   │   │   ├── HowItWorks.tsx
│   │   │   ├── FAQ.tsx
│   │   │   ├── Footer.tsx
│   │   │   ├── FloatingCTA.tsx
│   │   │   └── ExitIntentPopup.tsx
│   │   ├── chat/               # Chat interface components
│   │   │   ├── ChatModal.tsx
│   │   │   ├── ChatInterface.tsx
│   │   │   ├── MessageBubble.tsx
│   │   │   ├── StreamingText.tsx
│   │   │   ├── TypingIndicator.tsx
│   │   │   └── ConnectionStatus.tsx
│   │   ├── ui/                 # Shadcn UI components
│   │   │   ├── button.tsx
│   │   │   ├── dialog.tsx
│   │   │   ├── input.tsx
│   │   │   ├── badge.tsx
│   │   │   ├── scroll-area.tsx
│   │   │   └── ... (other UI components)
│   │   └── 3d/                 # 3D animation components
│   │       ├── AnimatedSphere.tsx
│   │       ├── ParticleField.tsx
│   │       └── NeuralNetwork.tsx
│   ├── lib/                    # Core utilities
│   │   ├── socket.ts          # WebSocket configuration
│   │   ├── api.ts            # API client
│   │   ├── constants.ts      # App constants
│   │   ├── analytics.ts      # Analytics tracking
│   │   └── utils.ts          # Helper functions
│   ├── hooks/                  # Custom React hooks
│   │   ├── useChat.ts         # Chat functionality
│   │   ├── useWebSocket.ts    # WebSocket connection
│   │   ├── useScrollProgress.ts
│   │   └── useMediaQuery.ts
│   ├── store/                  # Zustand stores
│   │   ├── chat.store.ts      # Chat state
│   │   ├── user.store.ts      # User state
│   │   └── ui.store.ts        # UI state
│   └── types/                  # TypeScript types
│       ├── index.ts           # Main types
│       ├── chat.types.ts      # Chat-specific types
│       └── api.types.ts       # API response types
├── public/                     # Static assets
│   ├── images/
│   ├── animations/
│   └── fonts/
├── package.json
├── tsconfig.json
├── tailwind.config.js
├── next.config.js
└── .env.local
```

## DETAILED IMPLEMENTATION SPECIFICATIONS

### 3. Landing Page Architecture

#### 3.1 Hero Section Specifications

**Visual Design Requirements:**
- Full viewport height (100vh) with overflow hidden
- Dark gradient background: black → deep purple (10% opacity) → black
- Animated particle system with 50-100 floating orbs
- 3D animated sphere as centerpiece (WebGL)
- Glass morphism effects on UI elements

**Content Structure:**
1. **Trust Badges Row** (top):
   - "#1 Rated AI Voice Platform" badge with trophy emoji
   - Live visitor counter with pulsing green dot
   - "Trusted by Fortune 500" text

2. **Main Headline**:
   - Line 1: "AI Voice Agents" (gradient text: blue → cyan)
   - Line 2: "That Actually Convert" (white text)
   - Font: Bold, responsive sizing (mobile: 3rem, desktop: 5rem)

3. **Subheadline**:
   - Emphasize: 10,000+ simultaneous calls, 97% accuracy, 24/7 availability
   - Max width: 48rem, centered

4. **Single CTA Button**:
   - Text: "Sign Up" 
   - Style: Large, gradient background (blue → cyan), glowing effect
   - Behavior: Opens chat modal on click
   - Position: Centered, prominent placement

5. **Statistics Grid**:
   - 3 columns: Calls Handled, Uptime SLA, Cost Reduction
   - Animated counting numbers on scroll
   - Icons for each stat

6. **Company Logos**:
   - Grayscale, low opacity
   - Hover effect: slight scale and opacity increase

**Animation Specifications:**
- Hero content: Stagger fade-in from top, 0.1s delay between elements
- 3D sphere: Continuous rotation, distortion effect on mesh
- Particles: Random linear movement, 10-30s duration per particle
- CTA: Hover scale (1.05), active scale (0.95), pulse animation

#### 3.2 Features Section

**Layout**: 3-column grid on desktop, single column on mobile

**Feature Cards Must Include:**
1. **Intelligent Conversations**
   - Icon: Brain/sparkles
   - Highlight: Natural language understanding
   
2. **Massive Scale**
   - Icon: Users/network
   - Highlight: 10,000+ concurrent calls

3. **24/7 Availability**
   - Icon: Clock/sun
   - Highlight: Never miss a call

4. **Easy Integration**
   - Icon: Plug/API
   - Highlight: 5-minute setup

5. **Real-time Analytics**
   - Icon: Chart/dashboard
   - Highlight: Live performance metrics

6. **Human-like Accuracy**
   - Icon: Target/checkmark
   - Highlight: 97% conversation success rate

**Each Card Specifications:**
- Hover effect: Slight elevation and glow
- Icon animation: Subtle bounce on hover
- Dark background with subtle gradient border
- NO pricing information

#### 3.3 Social Proof Section

**Components Required:**
1. **Testimonial Carousel**:
   - Auto-rotating every 5 seconds
   - Company logo, quote, author details
   - Smooth fade transition

2. **Case Study Cards**:
   - 3 featured case studies
   - Metrics highlighted: before/after comparison
   - Each card has "Sign Up" CTA

3. **Trust Metrics Bar**:
   - Total calls handled (animated counter)
   - Active customers
   - Average improvement percentage

#### 3.4 How It Works Section

**3-Step Process Visual:**
1. **Sign Up**: Icon showing chat interface
2. **Configure**: Icon showing settings/customization
3. **Launch**: Icon showing rocket/phone

**Each Step Must Show:**
- Large icon/illustration
- Brief description (2 lines max)
- Visual connector to next step
- All steps lead to single "Sign Up" CTA at bottom

### 4. Chat Interface Specifications

#### 4.1 Chat Activation Flow

**CRITICAL REQUIREMENT**: Chat ONLY appears after "Sign Up" CTA click

**Activation Points:**
1. Hero section "Sign Up" button
2. Features section CTAs
3. Floating CTA (appears after 30s OR 50% scroll)
4. Exit intent popup CTA
5. Navigation "Sign Up" button
6. Footer "Sign Up" button

**Modal Appearance:**
- Backdrop: Black with 80% opacity, blur effect
- Animation: Scale from 0.95 to 1, fade in
- Position: Centered, with 2rem padding on mobile
- Size: Max width 64rem, height 85vh

#### 4.2 Chat Interface Layout

**IMPORTANT**: The frontend is purely a presentation layer. All conversation logic, data collection, and intelligence is handled by the backend through the WebSocket connection.

**Header Section:**
- Left: AI avatar (gradient circle with sparkles icon)
- Center: "Lojiq AI Assistant" title with online indicator
- Right: Connection status indicator + close button

**Messages Area:**
- Scrollable container with smooth auto-scroll
- Message bubbles with distinct styling:
  - AI: Left-aligned, dark gray background
  - User: Right-aligned, gradient background
- Timestamp under each message
- Typing indicator with three animated dots

**Input Section:**
- Text input with placeholder: "Type your message..."
- Send button with loading state
- Disabled state during message sending
- Enter key to send support

#### 4.3 WebSocket Communication

**Connection Flow:**
1. User clicks "Sign Up"
2. Frontend creates chat session via POST /api/v1/chat/sessions
3. Frontend connects to WebSocket with session ID
4. Backend handles ALL conversation logic
5. Frontend displays streamed responses

**Frontend Responsibilities (ONLY):**
- Establish WebSocket connection
- Send user messages to backend
- Display streaming responses
- Show typing indicators
- Handle connection status
- NO conversation logic or data processing

**WebSocket Events to Handle:**
```typescript
// Outgoing (frontend → backend)
socket.emit('join', { sessionId })
socket.emit('chat:message', { sessionId, content })
socket.emit('chat:typing', { sessionId })
socket.emit('chat:abort', { sessionId })

// Incoming (backend → frontend)
socket.on('stream:start', ({ streamId, messageId }) => {})
socket.on('stream:token', ({ content }) => {})
socket.on('stream:complete', ({ message }) => {})
socket.on('stream:error', ({ error }) => {})
socket.on('tool:execution', ({ tool, status }) => {})
```

#### 4.4 Real-time Streaming Implementation

**Streaming Behavior:**
- Display tokens exactly as received from backend
- Smooth text appearance (no jarring updates)
- Show blinking cursor during streaming
- Auto-scroll to keep latest content visible

**Message States:**
- Sending: Show in reduced opacity
- Streaming: Show with animated cursor
- Complete: Full opacity, timestamp appears
- Error: Red accent, error message display

### 5. Conversion Optimization Elements

#### 5.1 Floating CTA Specifications

**Trigger Conditions:**
- After 30 seconds on page OR
- After 50% scroll depth OR
- On upward scroll (exit intent)

**Design:**
- Position: Fixed bottom-right, 2rem margin
- Background: Dark with gradient border
- Shadow: Dramatic glow effect
- Text: "Sign Up" with arrow icon

**Behavior:**
- Slide in from bottom
- Pulse animation on first appearance
- Click opens chat modal

#### 5.2 Exit Intent Popup

**Trigger:** Mouse movement toward browser top

**Content:**
- Headline: "Wait! Transform Your Calling Operations"
- Subheadline: Brief value proposition
- Bullet points: 3 key benefits
- CTA: "Sign Up Now" → Opens chat

**Restrictions:**
- Show only once per session
- Don't show if chat was already opened

### 6. Performance Requirements

**Core Web Vitals Targets:**
- LCP (Largest Contentful Paint): < 2.5s
- FID (First Input Delay): < 100ms
- CLS (Cumulative Layout Shift): < 0.1

**Optimization Strategies:**
1. **Image Optimization:**
   - Use Next.js Image component
   - WebP format with fallbacks
   - Lazy loading below fold
   - Blur placeholders

2. **Code Splitting:**
   - Dynamic imports for chat interface
   - Route-based splitting
   - Component-level lazy loading

3. **3D Performance:**
   - Level-of-detail (LOD) for 3D models
   - Frustum culling
   - Limit particle count on mobile

4. **Caching Strategy:**
   - Static assets: 1 year
   - API responses: 5 minutes
   - WebSocket reconnection state

### 7. Mobile Responsiveness

**Breakpoints:**
- Mobile: < 640px
- Tablet: 640px - 1024px
- Desktop: > 1024px

**Mobile-Specific Adaptations:**
1. **Navigation:**
   - Hamburger menu
   - Full-screen mobile menu
   - Sticky header on scroll

2. **Hero Section:**
   - Reduced particle count
   - Simplified 3D graphics
   - Centered single CTA

3. **Chat Interface:**
   - Full-screen modal
   - Larger touch targets (min 44px)
   - Virtual keyboard handling
   - Pull-to-refresh disabled

### 8. SEO Requirements

**Technical SEO:**
1. **Meta Tags:**
   - Title: "Lojiq - AI Voice Agents That Convert | 10x Your Calling Capacity"
   - Description: Focus on AI voice technology benefits
   - Open Graph tags
   - Twitter Card tags

2. **Structured Data:**
   - Organization schema
   - Software application schema
   - FAQ schema

3. **Performance:**
   - Server-side rendering
   - Sitemap.xml generation
   - Robots.txt configuration
   - Image alt texts

### 9. Analytics & Tracking

**Events to Track:**
1. **Page Views:**
   - Landing page sections viewed
   - Scroll depth milestones
   - Time on page

2. **Engagement:**
   - "Sign Up" button clicks (with source)
   - Feature card interactions
   - Video plays (if any)

3. **Chat Events:**
   - Chat opened (source location)
   - Connection established
   - Messages sent count
   - Session duration
   - Chat closed (with duration)

### 10. Error Handling & Fallbacks

**Network Errors:**
- Offline message display
- Retry mechanisms with exponential backoff
- Queue messages for when connection returns

**WebSocket Failures:**
- Automatic reconnection attempts
- Connection status indicator
- User notification of connection issues

**3D Graphics Failures:**
- Detect WebGL support
- Fallback to static images
- Graceful degradation

### 11. Security Considerations

**Data Protection:**
- HTTPS enforcement
- Input sanitization (basic - backend handles validation)
- XSS prevention
- CSRF protection

**Rate Limiting:**
- Respect backend rate limits
- Client-side throttling of rapid inputs
- Show user-friendly rate limit messages

### 12. Browser Compatibility

**Minimum Supported:**
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

**Progressive Enhancement:**
- Core functionality without JavaScript
- CSS fallbacks for older browsers
- Feature detection, not browser detection

### 13. Accessibility Requirements

**WCAG 2.1 AA Compliance:**
- Keyboard navigation
- Screen reader support
- ARIA labels
- Focus indicators
- Color contrast ratios
- Alt text for images

## CRITICAL IMPLEMENTATION NOTES

### WebSocket Implementation Details

The WebSocket connection MUST:
1. Connect to `wss://clearaivoice.com` in production
2. Include authentication token if available
3. Implement automatic reconnection with exponential backoff
4. Handle all streaming events from backend
5. NOT implement any conversation logic
6. Properly close connection on component unmount

### Frontend-Backend Separation

The frontend MUST NOT:
1. Contain any conversation flow logic
2. Determine what questions to ask
3. Process or validate user data
4. Calculate lead scores
5. Make decisions about conversation direction

The frontend MUST ONLY:
1. Display what the backend sends
2. Send user input to backend
3. Show connection/streaming states
4. Handle UI interactions
5. Track analytics events

### State Management Patterns

Use Zustand stores for:
1. Chat UI state (open/closed, connection status)
2. Message display state (current messages, streaming content)
3. User preferences (theme, etc.)

Do NOT store:
- Lead data (backend handles this)
- Conversation state (backend handles this)
- Business logic (backend handles this)

### Animation Performance

All animations MUST:
1. Use CSS transforms only (no layout shifts)
2. Run at 60fps
3. Be GPU-accelerated
4. Have reduced motion alternatives

### Single CTA Strategy

Every CTA on the site MUST:
1. Say "Sign Up" (consistent messaging)
2. Open the chat modal
3. Track the source location
4. Have consistent styling (gradient, glow effect)

NO OTHER CTAs like:
- "Get Started"
- "Try Now"
- "Book Demo"
- "Learn More"
- "Contact Sales"

This specification provides everything needed for an AI agent to build the complete Lojiq website in one shot. The implementation should result in a high-converting, technically sophisticated website that showcases Lojiq's AI voice agent capabilities while seamlessly connecting visitors to the intelligent backend chat system for signup and data collection.