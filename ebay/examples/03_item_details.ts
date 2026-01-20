/**
 * Example 3: Item Details
 *
 * Shows how to get detailed information about a specific item.
 *
 * Run: npx tsx ebay/examples/03_item_details.ts
 * Run: npx tsx ebay/examples/03_item_details.ts 136924846238
 */

import { EbayClient } from '../index.js';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const credentialsPath = path.join(__dirname, '../../device_credentials.json');

async function main() {
  console.log('=== eBay Item Details Example ===\n');

  const client = EbayClient.fromFile(credentialsPath);

  // Get item ID from command line or use default
  const itemId = process.argv[2] || '136924846238';

  console.log(`Getting details for item: ${itemId}\n`);

  const details = await client.getItemDetails(itemId);

  if (!details) {
    console.log('Item details not available via API.');
    console.log('');
    console.log('This can happen if:');
    console.log('- The item has been sold or removed');
    console.log('- The view_item endpoint requires additional parameters');
    console.log('');
    console.log(`View on eBay: https://www.ebay.com/itm/${itemId}`);
    return;
  }

  console.log('Title:', details.title);
  console.log('Price:', details.price);
  console.log('Condition:', details.condition || 'N/A');
  console.log('');
  console.log('Seller:', details.seller.username);
  console.log('Feedback:', details.seller.feedbackPercentage, `(${details.seller.feedbackScore} reviews)`);
  console.log('');
  console.log('Location:', details.location || 'N/A');
  console.log('Shipping:', details.shipping || 'N/A');
  console.log('');
  console.log('Quantity Available:', details.quantity);
  console.log('Sold:', details.sold);
  console.log('');
  console.log('Images:', details.images.length);
  details.images.slice(0, 3).forEach((img, i) => {
    console.log(`  ${i + 1}. ${img}`);
  });
  console.log('');
  console.log('URL:', details.itemUrl);
}

main().catch(err => {
  console.error('Error:', err.message);
  if (err.response?.data) {
    console.error('API Error:', JSON.stringify(err.response.data, null, 2));
  }
  process.exit(1);
});
