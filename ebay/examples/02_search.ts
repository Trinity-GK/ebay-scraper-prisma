/**
 * Example 2: Search Functionality
 *
 * Shows how to search for items by seller username or keyword.
 *
 * Run: npx tsx ebay/examples/02_search.ts
 */

import { EbayClient } from '../index.js';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const credentialsPath = path.join(__dirname, '../../device_credentials.json');

async function main() {
  console.log('=== eBay Search Example ===\n');

  const client = EbayClient.fromFile(credentialsPath);

  // Search by seller username
  const sellerUsername = 'zuraclan';
  console.log(`Searching for seller: ${sellerUsername}\n`);

  const items = await client.searchBySeller(sellerUsername, {
    page: 1,
    limit: 10
  });

  console.log(`Found ${items.length} items:\n`);

  items.forEach((item, i) => {
    console.log(`${i + 1}. ${item.title.substring(0, 60)}...`);
    console.log(`   ID: ${item.listingId}`);
    console.log(`   Price: ${item.price}`);
    console.log(`   Image: ${item.imageUrl}`);
    console.log('');
  });

  // Search by keyword
  console.log('---\n');
  console.log('Searching by keyword: "vintage hot wheels"\n');

  const keywordItems = await client.searchByKeyword('vintage hot wheels', {
    page: 1,
    limit: 5
  });

  console.log(`Found ${keywordItems.length} items:\n`);

  keywordItems.forEach((item, i) => {
    console.log(`${i + 1}. ${item.title.substring(0, 60)}...`);
    console.log(`   Price: ${item.price}`);
    console.log('');
  });
}

main().catch(err => {
  console.error('Error:', err.message);
  if (err.response?.data) {
    console.error('API Error:', JSON.stringify(err.response.data, null, 2));
  }
  process.exit(1);
});
