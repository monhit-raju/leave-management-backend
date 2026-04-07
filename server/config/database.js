require('dotenv').config();
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://deepakramaswamy13_db_user:Jeemains2023@cluster0.kxqqktu.mongodb.net/leave_management?retryWrites=true&w=majority&appName=Cluster0';

const connectDB = async () => {
  try {
    const options = {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    };
    
    await mongoose.connect(MONGODB_URI, options);
    console.log('✅ Connected to MongoDB Atlas');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    console.log('\n📋 To fix this issue:');
    console.log('1. Go to MongoDB Atlas Dashboard');
    console.log('2. Navigate to Network Access');
    console.log('3. Add your current IP address or use 0.0.0.0/0 for development');
    console.log('4. Make sure your cluster is running');
    console.log('\n⚠️  Server will continue running but database operations will fail');
    // Don't exit in development, let server run for testing
    // process.exit(1);
  }
};

module.exports = { connectDB };
