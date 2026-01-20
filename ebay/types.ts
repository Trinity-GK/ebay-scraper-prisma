/**
 * eBay API Type Definitions
 */

export interface DeviceCredentials {
  deviceId: string;
  hmacKey: string;
  hmacAlgorithm: string;
  hmacKeyExpiresInDays: number;
  registrationDate: string;
  fourPP: string;
  guid: string;
  clientId: string;
}

export interface DeviceSignature {
  identifiers: Array<{ key: string; value: string }>;
  timestamp: string;
}

export interface TokenResponse {
  accessToken: string;
  expiresIn: string;
  tokenType: string;
}

export interface SearchOptions {
  page?: number;
  limit?: number;
}

export interface SearchItem {
  listingId: string;
  title: string;
  price: string;
  priceValue: number;
  currency: string;
  imageUrl: string;
  itemUrl: string;
}

export interface SearchPagination {
  pageNumber: number;
  entriesPerPage: number;
  totalPages: number;
  totalEntries: number;
}

export interface SearchResult {
  items: SearchItem[];
  pagination: SearchPagination | null;
}

export interface ItemDetails {
  itemId: string;
  title: string;
  price: string;
  priceValue: number;
  currency: string;
  condition: string;
  seller: {
    username: string;
    feedbackScore: number;
    feedbackPercentage: string;
  };
  images: string[];
  description: string;
  itemUrl: string;
  shipping: string;
  location: string;
  quantity: number;
  sold: number;
  /** Whether the item is out of stock */
  outOfStock: boolean;
  /** End date of the listing */
  endDate: string | null;
  /** Whether the item has a sold signal (X_SOLD_SIGNAL) */
  hasSoldSignal: boolean;
  /** Number of items sold according to X_SOLD_SIGNAL */
  soldSignalCount: number;
}

export interface SimpleItem {
  itemId: string;
  sellerId: string;
  sellerName: string;
  imageUrl: string;
  itemName: string;
  itemsSold: number;
  soldOut: boolean;
  outOfStock: boolean;
  price: number;
  currency: string;
  priceFormatted: string;
  condition: string;
  endDate: string | null;
  watchCount: number;
  viewCount24h: number;
}
