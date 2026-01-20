/**
 * eBay Mobile API
 *
 * A client library for accessing eBay's internal mobile API.
 *
 * Usage:
 *   import { EbayClient } from './ebay';
 *   const client = EbayClient.fromFile('device_credentials.json');
 *   const items = await client.searchBySeller('username');
 */

export { EbayClient } from './client.js';
export * from './types.js';
