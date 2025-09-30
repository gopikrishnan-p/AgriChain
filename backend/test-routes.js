#!/usr/bin/env node

/**
 * Quick Route Test Script for AgriChain API
 * Tests if the server starts and basic routes are accessible
 */

const http = require('http');

const baseUrl = 'http://localhost:5000';

// Test endpoints
const testEndpoints = [
  '/',
  '/health',
  '/api',
  '/api/docs',
  '/api/routes',
  '/api/auth',
  '/api/farmer', 
  '/api/buyer',
  '/api/consumer',
  '/api/v1/auth',
  '/api/v1/farmer',
  '/api/v1/buyer', 
  '/api/v1/consumer'
];

function testEndpoint(path) {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: path,
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        resolve({
          path,
          status: res.statusCode,
          success: res.statusCode < 400,
          contentType: res.headers['content-type'],
          dataLength: data.length
        });
      });
    });

    req.on('error', (error) => {
      resolve({
        path,
        status: 'ERROR',
        success: false,
        error: error.message
      });
    });

    req.on('timeout', () => {
      resolve({
        path,
        status: 'TIMEOUT',
        success: false,
        error: 'Request timed out'
      });
    });

    req.end();
  });
}

async function runTests() {
  console.log('🧪 AgriChain API Route Test');
  console.log('============================');
  console.log(`Testing endpoints at: ${baseUrl}`);
  console.log('');

  const results = [];
  
  for (const endpoint of testEndpoints) {
    process.stdout.write(`Testing ${endpoint}... `);
    const result = await testEndpoint(endpoint);
    results.push(result);
    
    if (result.success) {
      console.log(`✅ ${result.status}`);
    } else {
      console.log(`❌ ${result.status} ${result.error || ''}`);
    }
  }

  console.log('');
  console.log('📊 Test Summary:');
  console.log('================');
  
  const successful = results.filter(r => r.success).length;
  const total = results.length;
  
  console.log(`✅ Successful: ${successful}/${total}`);
  console.log(`❌ Failed: ${total - successful}/${total}`);
  
  if (successful === 0) {
    console.log('');
    console.log('🚨 Server might not be running. Try:');
    console.log('   cd backend');
    console.log('   npm start');
  } else if (successful < total) {
    console.log('');
    console.log('⚠️  Some routes failed. Check the logs above.');
  } else {
    console.log('');
    console.log('🎉 All routes working correctly!');
  }

  console.log('');
  console.log('🔗 Useful endpoints:');
  console.log(`   API Docs: ${baseUrl}/api/docs`);
  console.log(`   Routes List: ${baseUrl}/api/routes`);
  console.log(`   Health Check: ${baseUrl}/health`);
}

// Run the tests
runTests().catch(console.error);