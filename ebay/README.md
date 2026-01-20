# eBay Mobile API Client

A TypeScript client for accessing eBay's internal mobile API.

## Setup

1. Place your `device_credentials.json` in the project root
2. Install dependencies: `npm install axios`

## Usage

```typescript
import { EbayClient } from './ebay';

// Load credentials
const client = EbayClient.fromFile('device_credentials.json');

// Get access token (automatically cached)
const token = await client.getAccessToken();

// Search by seller
const items = await client.searchBySeller('username', { limit: 50 });

// Search by keyword
const results = await client.searchByKeyword('vintage toys');

// Get item details (may return null if unavailable)
const details = await client.getItemDetails('136924846238');
```

## Examples

```bash
# 1. Credentials validation
npx tsx ebay/examples/01_credentials.ts

# 2. Search functionality
npx tsx ebay/examples/02_search.ts

# 3. Item details
npx tsx ebay/examples/03_item_details.ts [item_id]

# 4. Full workflow
npx tsx ebay/examples/04_full_workflow.ts [seller_username]
```

## Files

```
ebay/
├── client.ts      # Main EbayClient class
├── types.ts       # TypeScript interfaces
├── index.ts       # Exports
└── examples/
    ├── 01_credentials.ts    # Token & credential management
    ├── 02_search.ts         # Search by seller/keyword
    ├── 03_item_details.ts   # Get item information
    └── 04_full_workflow.ts  # Complete example
```

## Credentials Format

```json
{
  "deviceId": "...",
  "hmacKey": "base64-encoded-key",
  "hmacAlgorithm": "HMACSHA512",
  "hmacKeyExpiresInDays": 365,
  "registrationDate": "2026-01-08T01:54:33.622Z",
  "fourPP": "...",
  "guid": "...",
  "clientId": "eBayInc52-907e-4b8a-ba0c-707469bb4d5"
}
```

## API Methods

| Method | Description |
|--------|-------------|
| `fromFile(path)` | Create client from credentials file |
| `isCredentialsValid()` | Check if credentials are still valid |
| `getDaysUntilExpiration()` | Days until credentials expire |
| `getAccessToken()` | Get/refresh access token (cached) |
| `searchBySeller(username, options)` | Search items by seller |
| `searchByKeyword(keyword, options)` | Search items by keyword |
| `getItemDetails(itemId)` | Get item details (may return null) |

## Search Options

```typescript
{
  page?: number;   // Page number (default: 1)
  limit?: number;  // Items per page (default: 50, max: 200)
}
```

## Notes

- Access tokens are cached and auto-refreshed
- Credentials expire after ~365 days
- Item details endpoint may not be available for all items
