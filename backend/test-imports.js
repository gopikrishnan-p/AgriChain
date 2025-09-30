// Test imports to identify which dependency is failing
console.log('Testing imports...');

try {
  console.log('1. Testing User model...');
  const User = require('./src/models/User');
  console.log('✅ User model imported successfully');
} catch (error) {
  console.log('❌ User model failed:', error.message);
}

try {
  console.log('2. Testing error handler...');
  const { ErrorHandler, asyncHandler, createResponse } = require('./src/middleware/errorHandler');
  console.log('✅ Error handler imported successfully');
} catch (error) {
  console.log('❌ Error handler failed:', error.message);
}

try {
  console.log('3. Testing auth middleware...');
  const AuthMiddleware = require('./src/middleware/auth');
  console.log('✅ Auth middleware imported successfully');
} catch (error) {
  console.log('❌ Auth middleware failed:', error.message);
}

try {
  console.log('4. Testing logger...');
  const logger = require('./src/utils/logger');
  console.log('✅ Logger imported successfully');
} catch (error) {
  console.log('❌ Logger failed:', error.message);
}

console.log('\nTesting complete.');