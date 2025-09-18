import axios from 'axios';

const BASE_URL = 'http://localhost:3000';

// Add axios error handling
axios.defaults.timeout = 10000;

async function testSimpleAuthFlow() {
    try {
        console.log('🔧 Testing simple auth flow...\n');

        // Step 1: Register a new user
        console.log('Step 1: Registering user...');
        const signupResponse = await axios.post(`${BASE_URL}/auth/signup`, {
            email: 'simple.test@example.com',
            password: 'TestPassword123!',
            full_name: 'Simple Test User'
        });

        console.log('✅ Signup response:', signupResponse.data);

        // Step 2: Try to login immediately after signup
        console.log('\nStep 2: Attempting login...');
        const loginResponse = await axios.post(`${BASE_URL}/auth/login`, {
            email: 'simple.test@example.com',
            password: 'TestPassword123!'
        });

        console.log('✅ Login response:', {
            success: loginResponse.data.success,
            session: loginResponse.data.session ? {
                access_token: loginResponse.data.session.access_token ? 'Present' : 'Missing',
                user_role: loginResponse.data.session.user_role
            } : 'No session',
            user: loginResponse.data.user ? {
                id: loginResponse.data.user.id,
                email: loginResponse.data.user.email,
                needs_verification: loginResponse.data.user.needs_verification
            } : 'No user'
        });

        if (!loginResponse.data.session?.access_token) {
            console.log('❌ No access token received from login!');
            return;
        }

        // Step 3: Try verification-status endpoint
        console.log('\nStep 3: Checking verification status...');
        const verificationResponse = await axios.get(`${BASE_URL}/auth/verification-status`, {
            headers: {
                'Authorization': `Bearer ${loginResponse.data.session.access_token}`
            }
        });

        console.log('✅ Verification status response:', verificationResponse.data);

    } catch (error) {
        console.error('❌ Error:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
        });
    }
}

testSimpleAuthFlow();