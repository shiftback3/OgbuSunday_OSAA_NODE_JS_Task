import axios, { AxiosError } from 'axios';
const API_BASE_URL = 'http://localhost:3333/api';
class APITester {
    results = [];
    async makeRequest(method, endpoint, data) {
        try {
            const response = await axios({
                method,
                url: `${API_BASE_URL}${endpoint}`,
                data,
                timeout: 10000
            });
            return { success: true, data: response.data, status: response.status };
        }
        catch (error) {
            if (error instanceof AxiosError) {
                return {
                    success: false,
                    error: error.response?.data || error.message,
                    status: error.response?.status
                };
            }
            return { success: false, error: 'Unknown error occurred' };
        }
    }
    logResult(test, result) {
        this.results.push({
            test,
            success: result.success,
            message: result.success ? 'PASSED' : 'FAILED',
            data: result.data,
            error: result.error
        });
        const status = result.success ? '✅ PASS' : '❌ FAIL';
        console.log(`\n${status}: ${test}`);
        if (result.success && result.data) {
            console.log('Response:', JSON.stringify(result.data, null, 2));
        }
        else if (result.error) {
            console.log('Error:', JSON.stringify(result.error, null, 2));
        }
    }
    async testHealthCheck() {
        console.log('\n🔍 Testing Health Check...');
        const result = await this.makeRequest('GET', '/health');
        this.logResult('Health Check', result);
        return result;
    }
    async testUserRegistration() {
        console.log('\n👤 Testing User Registration...');
        // Test 1: Valid registration
        const validRegistration = {
            username: 'testuser123',
            email: 'test@example.com',
            phoneNumber: '+1234567890',
            passcode: 'SecurePass123!',
            dateOfBirth: '1990-01-15',
            firstName: 'John',
            lastName: 'Doe',
            preferredOTPChannel: 'email'
        };
        const result1 = await this.makeRequest('POST', '/auth/register', validRegistration);
        this.logResult('Valid User Registration', result1);
        // Test 2: Invalid registration (duplicate username)
        const duplicateRegistration = {
            ...validRegistration,
            email: 'different@example.com',
            phoneNumber: '+9876543210'
        };
        const result2 = await this.makeRequest('POST', '/auth/register', duplicateRegistration);
        this.logResult('Duplicate Username Registration (Should Fail)', result2);
        // Test 3: Invalid passcode format
        const invalidPasscode = {
            ...validRegistration,
            username: 'testuser456',
            email: 'test2@example.com',
            phoneNumber: '+1111111111',
            passcode: 'weak'
        };
        const result3 = await this.makeRequest('POST', '/auth/register', invalidPasscode);
        this.logResult('Invalid Passcode Format (Should Fail)', result3);
        // Test 4: Invalid email format
        const invalidEmail = {
            ...validRegistration,
            username: 'testuser789',
            email: 'invalid-email',
            phoneNumber: '+2222222222',
        };
        const result4 = await this.makeRequest('POST', '/auth/register', invalidEmail);
        this.logResult('Invalid Email Format (Should Fail)', result4);
        return { result1, result2, result3, result4 };
    }
    async testOTPVerification(otpId) {
        console.log('\n🔐 Testing OTP Verification...');
        // Test 1: Invalid OTP code
        const result1 = await this.makeRequest('POST', '/auth/verify-otp', {
            otpId,
            code: '123456'
        });
        this.logResult('Invalid OTP Code (Should Fail)', result1);
        // Test 2: Invalid OTP ID
        const result2 = await this.makeRequest('POST', '/auth/verify-otp', {
            otpId: '00000000-0000-0000-0000-000000000000',
            code: '123456'
        });
        this.logResult('Invalid OTP ID (Should Fail)', result2);
        return { result1, result2 };
    }
    async testUserLogin() {
        console.log('\n🔑 Testing User Login...');
        // Test 1: Valid login (unverified user - no MFA required)
        const validLogin = {
            identifier: 'testuser123',
            passcode: 'SecurePass123!'
        };
        const result1 = await this.makeRequest('POST', '/auth/login', validLogin);
        this.logResult('Valid Login (Unverified User)', result1);
        // Test 2: Invalid credentials
        const invalidLogin = {
            identifier: 'testuser123',
            passcode: 'wrongpassword'
        };
        const result2 = await this.makeRequest('POST', '/auth/login', invalidLogin);
        this.logResult('Invalid Credentials (Should Fail)', result2);
        // Test 3: Non-existent user
        const nonExistentUser = {
            identifier: 'nonexistent',
            passcode: 'SecurePass123!'
        };
        const result3 = await this.makeRequest('POST', '/auth/login', nonExistentUser);
        this.logResult('Non-existent User (Should Fail)', result3);
        return { result1, result2, result3 };
    }
    async testRateLimiting() {
        console.log('\n⚡ Testing Rate Limiting...');
        // Test registration rate limiting (5 attempts per hour)
        const registrationAttempts = [];
        const testRegistration = {
            username: 'ratetest',
            email: 'rate@test.com',
            phoneNumber: '+9999999999',
            passcode: 'SecurePass123!',
            dateOfBirth: '1990-01-15',
            preferredOTPChannel: 'email'
        };
        for (let i = 0; i < 7; i++) {
            const attempt = await this.makeRequest('POST', '/auth/register', {
                ...testRegistration,
                username: `ratetest${i}`,
                email: `rate${i}@test.com`,
                phoneNumber: `+999999999${i}`
            });
            registrationAttempts.push(attempt);
            if (i < 5) {
                this.logResult(`Registration Attempt ${i + 1} (Should Pass)`, attempt);
            }
            else {
                this.logResult(`Registration Attempt ${i + 1} (Should Fail - Rate Limited)`, attempt);
            }
        }
        return registrationAttempts;
    }
    async testInputValidation() {
        console.log('\n✅ Testing Input Validation...');
        // Test 1: Missing required fields
        const result1 = await this.makeRequest('POST', '/auth/register', {
            username: 'test'
        });
        this.logResult('Missing Required Fields (Should Fail)', result1);
        // Test 2: Invalid phone number format
        const result2 = await this.makeRequest('POST', '/auth/register', {
            username: 'validuser',
            email: 'valid@example.com',
            phoneNumber: '123-456-7890',
            passcode: 'SecurePass123!',
            dateOfBirth: '1990-01-15',
            preferredOTPChannel: 'email'
        });
        this.logResult('Invalid Phone Number Format (Should Fail)', result2);
        // Test 3: Future date of birth
        const result3 = await this.makeRequest('POST', '/auth/register', {
            username: 'futureuser',
            email: 'future@example.com',
            phoneNumber: '+1234567890',
            passcode: 'SecurePass123!',
            dateOfBirth: '2030-01-15',
            preferredOTPChannel: 'email'
        });
        this.logResult('Future Date of Birth (Should Fail)', result3);
        return { result1, result2, result3 };
    }
    printSummary() {
        console.log('\n\n📊 TEST SUMMARY');
        console.log('='.repeat(50));
        const totalTests = this.results.length;
        const passedTests = this.results.filter(r => r.success).length;
        const failedTests = totalTests - passedTests;
        console.log(`Total Tests: ${totalTests}`);
        console.log(`✅ Passed: ${passedTests}`);
        console.log(`❌ Failed: ${failedTests}`);
        console.log(`📈 Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);
        if (failedTests > 0) {
            console.log('\nFailed Tests:');
            this.results
                .filter(r => !r.success)
                .forEach(r => {
                console.log(`  • ${r.test}: ${r.error?.message || 'Unknown error'}`);
            });
        }
    }
}
// Main test execution
async function runTests() {
    const tester = new APITester();
    console.log('🚀 Starting API Tests for User Registration and Authentication System');
    console.log('='.repeat(70));
    try {
        // Health check first
        await tester.testHealthCheck();
        // Test user registration
        const registrationResults = await tester.testUserRegistration();
        // Test OTP verification if registration was successful
        if (registrationResults.result1.success) {
            const otpId = registrationResults.result1.data?.data?.otpId;
            if (otpId) {
                await tester.testOTPVerification(otpId);
            }
        }
        // Test user login
        await tester.testUserLogin();
        // Test input validation
        await tester.testInputValidation();
        // Test rate limiting (comment out if you don't want to trigger rate limits)
        // await tester.testRateLimiting();
    }
    catch (error) {
        console.error('Test execution failed:', error);
    }
    tester.printSummary();
}
// Execute tests
runTests().catch(console.error);
//# sourceMappingURL=test-api.js.map