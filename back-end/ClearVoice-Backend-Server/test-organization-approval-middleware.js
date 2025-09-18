// Simple test script to verify organization approval middleware
import { requireOrganization, requireApprovedOrganization, allowPendingOrganization, organizationApprovalContext, requirePendingOrganization } from './src/shared/middleware/organization.js';

// Mock test data
const mockApprovedOrg = {
  id: 'org-123',
  name: 'Test Org',
  approval_status: 'approved',
  approved_at: '2024-01-15T10:30:00Z'
};

const mockPendingOrg = {
  id: 'org-456',
  name: 'Pending Org',
  approval_status: 'pending_approval',
  approval_submitted_at: '2024-01-15T10:30:00Z'
};

const mockRejectedOrg = {
  id: 'org-789',
  name: 'Rejected Org',
  approval_status: 'rejected',
  rejection_reason: 'Insufficient documentation'
};

const mockUser = { id: 'user-123', email: 'test@example.com' };

// Mock request/response objects
function createMockReq(user, organization) {
  return {
    user,
    organization,
    params: { organizationId: organization?.id }
  };
}

function createMockRes() {
  const res = {
    statusCode: null,
    jsonData: null,
    status: function(code) {
      this.statusCode = code;
      return this;
    },
    json: function(data) {
      this.jsonData = data;
      return this;
    }
  };
  return res;
}

function createMockNext() {
  let called = false;
  let error = null;
  
  return {
    fn: function(err) {
      called = true;
      error = err;
    },
    wasCalled: () => called,
    getError: () => error
  };
}

// Test functions
console.log('🧪 Testing Organization Approval Middleware');
console.log('===========================================');

// Test 1: requireOrganization with approved organization
console.log('\n✅ Test 1: requireOrganization with approved organization');
try {
  const req = createMockReq(mockUser, mockApprovedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requireOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Approved organization allowed through requireOrganization');
  } else {
    console.log('   FAIL - Approved organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 2: requireOrganization with pending organization
console.log('\n⏳ Test 2: requireOrganization with pending organization');
try {
  const req = createMockReq(mockUser, mockPendingOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requireOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Pending organization allowed through requireOrganization');
  } else {
    console.log('   FAIL - Pending organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 3: requireOrganization with rejected organization
console.log('\n❌ Test 3: requireOrganization with rejected organization');
try {
  const req = createMockReq(mockUser, mockRejectedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requireOrganization(req, res, next.fn);
  
  if (res.statusCode === 403) {
    console.log('   PASS - Rejected organization blocked with 403');
    console.log('   Response:', res.jsonData);
  } else if (next.wasCalled() && next.getError()) {
    console.log('   PASS - Rejected organization blocked with error');
    console.log('   Error:', next.getError());
  } else {
    console.log('   FAIL - Rejected organization should be blocked');
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 4: requireApprovedOrganization with approved organization
console.log('\n✅ Test 4: requireApprovedOrganization with approved organization');
try {
  const req = createMockReq(mockUser, mockApprovedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requireApprovedOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Approved organization allowed through requireApprovedOrganization');
  } else {
    console.log('   FAIL - Approved organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 5: requireApprovedOrganization with pending organization
console.log('\n⏳ Test 5: requireApprovedOrganization with pending organization');
try {
  const req = createMockReq(mockUser, mockPendingOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requireApprovedOrganization(req, res, next.fn);
  
  if (res.statusCode === 403) {
    console.log('   PASS - Pending organization blocked with 403');
    console.log('   Response:', res.jsonData);
  } else if (next.wasCalled() && next.getError()) {
    console.log('   PASS - Pending organization blocked with error');
  } else {
    console.log('   FAIL - Pending organization should be blocked');
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 6: allowPendingOrganization with pending organization
console.log('\n⏳ Test 6: allowPendingOrganization with pending organization');
try {
  const req = createMockReq(mockUser, mockPendingOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  allowPendingOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Pending organization allowed through allowPendingOrganization');
  } else {
    console.log('   FAIL - Pending organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 7: allowPendingOrganization with approved organization
console.log('\n✅ Test 7: allowPendingOrganization with approved organization');
try {
  const req = createMockReq(mockUser, mockApprovedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  allowPendingOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Approved organization allowed through allowPendingOrganization');
  } else {
    console.log('   FAIL - Approved organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 8: organizationApprovalContext adds approval context
console.log('\n📋 Test 8: organizationApprovalContext adds approval context');
try {
  const req = createMockReq(mockUser, mockApprovedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  organizationApprovalContext(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError() && req.organizationApprovalContext) {
    console.log('   PASS - Approval context added to request');
    console.log('   Context:', req.organizationApprovalContext);
  } else {
    console.log('   FAIL - Approval context should be added');
    console.log('   Context:', req.organizationApprovalContext);
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 9: requirePendingOrganization with pending organization
console.log('\n⏳ Test 9: requirePendingOrganization with pending organization');
try {
  const req = createMockReq(mockUser, mockPendingOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requirePendingOrganization(req, res, next.fn);
  
  if (next.wasCalled() && !next.getError()) {
    console.log('   PASS - Pending organization allowed through requirePendingOrganization');
  } else {
    console.log('   FAIL - Pending organization should be allowed');
    console.log('   Error:', next.getError());
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

// Test 10: requirePendingOrganization with approved organization
console.log('\n✅ Test 10: requirePendingOrganization with approved organization');
try {
  const req = createMockReq(mockUser, mockApprovedOrg);
  const res = createMockRes();
  const next = createMockNext();
  
  requirePendingOrganization(req, res, next.fn);
  
  if (res.statusCode === 403) {
    console.log('   PASS - Approved organization blocked with 403');
    console.log('   Response:', res.jsonData);
  } else if (next.wasCalled() && next.getError()) {
    console.log('   PASS - Approved organization blocked with error');
  } else {
    console.log('   FAIL - Approved organization should be blocked from pending-only endpoints');
  }
} catch (error) {
  console.log('   ERROR:', error.message);
}

console.log('\n🏁 Test Summary');
console.log('===============');
console.log('All middleware functions have been tested with different organization approval statuses.');
console.log('Review the results above to ensure all tests pass as expected.');
console.log('\nKey behaviors:');
console.log('• requireOrganization: Allows approved and pending, blocks rejected');
console.log('• requireApprovedOrganization: Only allows approved organizations');
console.log('• allowPendingOrganization: Allows both pending and approved organizations');
console.log('• organizationApprovalContext: Adds approval context to all requests');
console.log('• requirePendingOrganization: Only allows pending organizations');