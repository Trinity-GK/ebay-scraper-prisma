#!/usr/bin/env npx tsx
/**
 * Example 4: Full Workflow
 *
 * Complete example that:
 * 1. Validates credentials
 * 2. Gets access token
 * 3. Searches for a seller's items
 * 4. Gets details for the first item
 *
 * Run: npx tsx ebay/examples/04_full_workflow.ts
 * Run: npx tsx ebay/examples/04_full_workflow.ts zuraclan
 */

import { EbayClient, SearchItem, ItemDetails } from '../index.js';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const credentialsPath = path.join(__dirname, '../../device_credentials.json');

async function main() {
  const sellerUsername = process.argv[2] || 'zuraclan';

  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           eBay Mobile API - Full Workflow Example          ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  // Step 1: Load and validate credentials
  console.log('┌─ Step 1: Credentials ─────────────────────────────────────┐');
  const client = EbayClient.fromFile(credentialsPath);

  if (!client.isCredentialsValid()) {
    console.log('│ ✗ Credentials have expired!');
    console.log('└──────────────────────────────────────────────────────────┘');
    process.exit(1);
  }

  console.log(`│ ✓ Credentials valid (${client.getDaysUntilExpiration()} days remaining)`);
  console.log('└──────────────────────────────────────────────────────────┘\n');

  // Step 2: Get access token
  console.log('┌─ Step 2: Authentication ──────────────────────────────────┐');
  const token = await client.getAccessToken();
  console.log('│ ✓ Access token obtained');
  console.log(`│   Token: ${token.substring(0, 40)}...`);
  console.log('└──────────────────────────────────────────────────────────┘\n');

  // Step 3: Search for seller's items
  console.log('┌─ Step 3: Search ──────────────────────────────────────────┐');
  console.log(`│ Searching for seller: ${sellerUsername}`);
  console.log('│');

  const items = await client.searchBySeller(sellerUsername, { limit: 10 });

  if (items.length === 0) {
    console.log('│ ✗ No items found for this seller');
    console.log('└──────────────────────────────────────────────────────────┘');
    return;
  }

  console.log(`│ ✓ Found ${items.length} items:`);
  console.log('│');
  items.slice(0, 5).forEach((item, i) => {
    console.log(`│   ${i + 1}. ${item.title.substring(0, 45)}...`);
    console.log(`│      ${item.price} | ID: ${item.listingId}`);
  });
  if (items.length > 5) {
    console.log(`│   ... and ${items.length - 5} more`);
  }
  console.log('└──────────────────────────────────────────────────────────┘\n');

  // Step 4: Get details for first item
  console.log('┌─ Step 4: Item Details ────────────────────────────────────┐');
  const firstItem = items[0];
  console.log(`│ Getting details for: ${firstItem.listingId}`);
  console.log('│');

  const details = await client.getItemDetails(firstItem.listingId);

  if (details) {
    console.log(`│ Title: ${details.title.substring(0, 50)}...`);
    console.log(`│ Price: ${details.price}`);
    console.log(`│ Condition: ${details.condition || 'N/A'}`);
    console.log(`│ Seller: ${details.seller.username} (${details.seller.feedbackPercentage})`);
    console.log(`│ Location: ${details.location || 'N/A'}`);
    console.log(`│ Images: ${details.images.length}`);
    console.log(`│ Quantity: ${details.quantity} available, ${details.sold} sold`);
  } else {
    console.log(`│ ℹ Item details not available via API`);
    console.log(`│ ℹ View on eBay: ${firstItem.itemUrl}`);
  }

  console.log('└──────────────────────────────────────────────────────────┘\n');

  // Summary
  console.log('┌─ Summary ─────────────────────────────────────────────────┐');
  console.log(`│ Seller: ${sellerUsername}`);
  console.log(`│ Total items found: ${items.length}`);
  console.log(`│ Total value: ${calculateTotalValue(items)}`);
  console.log('└──────────────────────────────────────────────────────────┘');
}

function calculateTotalValue(items: SearchItem[]): string {
  const total = items.reduce((sum, item) => sum + item.priceValue, 0);
  const currency = items[0]?.currency || 'USD';
  return `${currency} ${total.toLocaleString()}`;
}

main().catch(err => {
  console.error('\n✗ Error:', err.message);
  if (err.response?.data) {
    console.error('API Response:', JSON.stringify(err.response.data, null, 2));
  }
  process.exit(1);
});
