const mongoose = require('mongoose');
require('dotenv').config();

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://mongodb:27017/career-ai-saas');
  const User = require('./src/models/User');

  // Plain text password - User.save() will hash it with bcrypt automatically!
  const passwordPlain = 'Test@123456';

  // 1. Update Student
  let student = await User.findOne({ email: 'aprakashraj602@gmail.com' });
  if (student) {
    student.password = passwordPlain;
    student.isEmailVerified = true;
    student.isActive = true;
    student.userType = 'student';
    student.role = 'user';
    await student.save();
    console.log('Student account updated: aprakashraj602@gmail.com');
  }

  // 2. Recruiter
  let recruiter = await User.findOne({ email: 'recruiter@confido.ai' });
  if (recruiter) {
    await User.deleteOne({ _id: recruiter._id });
  }
  recruiter = new User({
    name: 'Sarah Recruiter',
    email: 'recruiter@confido.ai',
    password: passwordPlain,
    role: 'user',
    userType: 'recruiter',
    isEmailVerified: true,
    isActive: true,
    company: 'TechCorp Global'
  });
  await recruiter.save();
  console.log('Recruiter account created/updated: recruiter@confido.ai');

  // 3. Admin
  let admin = await User.findOne({ email: 'admin@confido.ai' });
  if (admin) {
    await User.deleteOne({ _id: admin._id });
  }
  admin = new User({
    name: 'System Admin',
    email: 'admin@confido.ai',
    password: passwordPlain,
    role: 'admin',
    userType: 'placement_officer',
    isEmailVerified: true,
    isActive: true
  });
  await admin.save();
  console.log('Admin account created/updated: admin@confido.ai');

  console.log('All 3 test accounts seeded with password: Test@123456');
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed error:', err);
  process.exit(1);
});
