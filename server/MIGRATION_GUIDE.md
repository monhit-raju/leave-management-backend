# Database Migration: SQLite to MongoDB

## Migration Summary

Your leave management system has been successfully migrated from SQLite to MongoDB Atlas. Here's what was changed:

### Changes Made:

1. **Dependencies Updated:**
   - Removed: `sqlite3`
   - Added: `mongoose`, `dotenv`

2. **Database Configuration:**
   - Created MongoDB connection in `config/database.js`
   - Added environment variables support with `.env` file

3. **Models Created:**
   - `models/User.js` - User schema with Mongoose
   - `models/LeaveRequest.js` - Leave request schema with Mongoose

4. **Routes Updated:**
   - All routes converted from SQLite queries to Mongoose operations
   - Maintained same API endpoints and functionality

5. **Seed Data:**
   - Created `seed-mongo.js` for MongoDB seeding
   - Preserved all existing test data structure

## Setup Instructions:

### 1. Install Dependencies
```bash
cd server
npm install
```

### 2. Configure MongoDB Atlas
Your cluster URL is already configured, but you need to:
- Whitelist your IP address in MongoDB Atlas
- Or set Network Access to "Allow access from anywhere" (0.0.0.0/0)

### 3. Environment Variables
The `.env` file is already created with:
```
MONGODB_URI=mongodb+srv://deepakramaswamy13_db_user:Jeemains2023@cluster0.kxqqktu.mongodb.net/leave_management?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_key_change_in_production
PORT=5000
```

### 4. Seed the Database
```bash
node seed-mongo.js
```

### 5. Start the Server
```bash
node index.js
```

## Test Credentials:
- **Principal:** principal@lms.edu / password123
- **HOD:** hod.cs@lms.edu / password123  
- **Staff:** staff.csa@lms.edu / password123
- **Student:** s1.csa@lms.edu / password123

## Key Differences:

### Before (SQLite):
- Local database file
- SQL queries with callbacks
- Manual table creation

### After (MongoDB):
- Cloud-hosted MongoDB Atlas
- Mongoose ODM with promises/async-await
- Schema-based models with validation

## API Compatibility:
All existing API endpoints remain the same. Your frontend code should work without any changes.

## Troubleshooting:

1. **Connection Issues:** 
   - Check MongoDB Atlas IP whitelist
   - Verify cluster URL and credentials

2. **Seeding Fails:**
   - Ensure MongoDB connection is working
   - Check if database name is correct

3. **Authentication Issues:**
   - Verify JWT_SECRET in environment variables
   - Check if user IDs are properly converted (ObjectId vs Integer)

The migration preserves all functionality while providing better scalability, cloud hosting, and modern database features.