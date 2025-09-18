const fetch = require('node-fetch');

async function testVerificationStatus() {
    // This is the temporary token from the original error
    const token = 'unverified_25df03fc-c0a9-4f38-8f6f-f42c86fdf250_1757511855201';
    
    console.log('Testing verification-status endpoint with temporary token...');
    console.log('Token:', token);
    
    try {
        const response = await fetch('https://clearaivoice.com/api/v1/auth/verification-status', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const responseText = await response.text();
        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers.raw());
        console.log('Response body:', responseText);
        
        if (response.ok) {
            const data = JSON.parse(responseText);
            console.log('Parsed response:', JSON.stringify(data, null, 2));
        }
        
    } catch (error) {
        console.error('Test failed:', error.message);
    }
}

testVerificationStatus();