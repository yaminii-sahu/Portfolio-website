#!/usr/bin/env node
/**
 * CLI utility to hash a plaintext password using bcryptjs.
 * Usage:
 *   node scripts/hash-password.js <password>
 *   or run interactively:
 *   npm run hash
 */
const bcrypt = require('bcryptjs');
const readline = require('readline');

async function generateHash(password) {
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);

  console.log('\n======================================================');
  console.log('🔑 Bcrypt Password Hash Generator');
  console.log('======================================================');
  console.log(`Password:    ${password}`);
  console.log(`Bcrypt Hash: ${hash}`);
  console.log('======================================================');
  console.log('Add or update this line in your .env file:');
  console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
}

const argPassword = process.argv[2];

if (argPassword) {
  generateHash(argPassword).catch((err) => {
    console.error('Error generating hash:', err);
    process.exit(1);
  });
} else {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  rl.question('Enter password to hash (press Enter for "admin123"): ', (answer) => {
    const password = answer.trim() || 'admin123';
    generateHash(password)
      .catch((err) => {
        console.error('Error generating hash:', err);
        process.exit(1);
      })
      .finally(() => rl.close());
  });
}
