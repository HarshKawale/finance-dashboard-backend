const bcrypt = require('bcryptjs');
const { randomUUID: uuidv4 } = require('crypto');
const db = require('../models/db');

console.log('Seeding database...');

// Clear existing date
db.prepare('DELETE FROM financial_records').run();
db.prepare('DELETE FROM users').run();

// Insert Users
const hashPassword = (pwd) => bcrypt.hashSync(pwd, 10);

const adminId = uuidv4();
const analystId = uuidv4();
const viewerId = uuidv4();

db.prepare(`INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)`).run(
  adminId, 'Admin User', 'admin@example.com', hashPassword('password123'), 'admin'
);

db.prepare(`INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)`).run(
  analystId, 'Analyst User', 'analyst@example.com', hashPassword('password123'), 'analyst'
);

db.prepare(`INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)`).run(
  viewerId, 'Viewer User', 'viewer@example.com', hashPassword('password123'), 'viewer'
);

// Insert 60 random financial records
const categories = {
  income: ['Salary', 'Freelance', 'Dividends', 'Sales'],
  expense: ['Rent', 'Groceries', 'Utilities', 'Software', 'Travel', 'Meals']
};

const types = ['income', 'expense'];
const users = [adminId, analystId]; // viewer can't create

const generateRandomDate = (start, end) => {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
};

const sixMonthsAgo = new Date();
sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

const insertRecord = db.prepare(`
  INSERT INTO financial_records (id, user_id, amount, type, category, date, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

for (let i = 0; i < 60; i++) {
  const type = types[Math.floor(Math.random() * types.length)];
  const category = categories[type][Math.floor(Math.random() * categories[type].length)];
  const amount = parseFloat((Math.random() * 1000 + 10).toFixed(2));
  const date = generateRandomDate(sixMonthsAgo, new Date()).toISOString().split('T')[0];
  const userId = users[Math.floor(Math.random() * users.length)];

  insertRecord.run(uuidv4(), userId, amount, type, category, date, `Random ${type} record`);
}

console.log('Seeding complete! Users:');
console.log('admin@example.com / password123');
console.log('analyst@example.com / password123');
console.log('viewer@example.com / password123');
console.log('Inserted 60 financial records.');
