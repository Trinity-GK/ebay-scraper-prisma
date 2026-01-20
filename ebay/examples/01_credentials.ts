/**
 * Example 1: Credentials Management
 *
 * Shows how to load and validate device credentials,
 * and obtain an access token.
 *
 * Run: npx tsx ebay/examples/01_credentials.ts
 */

import { EbayClient } from '../index.js';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const credentialsPath = path.join(__dirname, '../../device_credentials.json');

async function main() {
  console.log('=== eBay Credentials Example ===\n');

  // Load client from credentials file
  const client = EbayClient.fromFile(credentialsPath);

  // Check credentials validity
  console.log('Credentials valid:', client.isCredentialsValid());
  console.log('Days until expiration:', client.getDaysUntilExpiration());

  // Get access token
  console.log('\nRequesting access token...');
  const token = await client.getAccessToken();

  console.log('Access token obtained!');
  console.log('Token preview:', token.substring(0, 50) + '...');
  console.log('Token length:', token.length, 'characters');

  // Token is cached - subsequent calls return cached token
  console.log('\nRequesting token again (should use cache)...');
  const token2 = await client.getAccessToken();
  console.log('Same token:', token === token2);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
