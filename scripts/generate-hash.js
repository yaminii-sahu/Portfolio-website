#!/usr/bin/env node
const bcrypt = require('bcryptjs');
const readline = require('readline');

async function generateHash(password) {
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);
  console.log('\n=======================================');
  console.log(`Password: ${password}`);
  console.log(`Bcrypt Hash: ${hash}`);
  console.log('=======================================');
  console.log('Add this line to your .env file:');
  console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
}

const argPassword = process.argv[2];

if (argPassword) {
  generateHash(argPassword).catch(console.error);
} else {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  rl.question('Enter password to hash (press Enter for default "admin123"): ', (answer) => {
    const password = answer.trim() || 'admin123';
    generateHash(password)
      .catch(console.error)
      .finally(() => rl.close());
  });
}
