// Test importing the original auth route
console.log('Testing original auth route import...');

try {
  console.log('Attempting to import original auth.js...');
  const authRoutes = require('./src/routes/auth');
  console.log('✅ Original auth route imported successfully');
  console.log('Type:', typeof authRoutes);
  console.log('Is function?', typeof authRoutes === 'function');
} catch (error) {
  console.log('❌ Original auth route failed:', error.message);
  console.log('Stack trace:', error.stack);
}

console.log('\nTest complete.');