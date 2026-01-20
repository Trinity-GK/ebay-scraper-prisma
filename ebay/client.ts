/**
 * eBay Mobile API Client
 *
 * Provides authentication and API access using device credentials.
 */

import axios from 'axios';
import * as crypto from 'crypto';
import * as fs from 'fs';
import type {
  DeviceCredentials,
  DeviceSignature,
  TokenResponse,
  SearchOptions,
  SearchItem,
  SearchResult,
  SearchPagination,
  ItemDetails,
  SimpleItem
} from './types.js';

export class EbayClient {
  private credentials: DeviceCredentials;
  private accessToken: string | null = null;
  private tokenExpiresAt: Date | null = null;

  private static readonly API_BASE = 'https://apisd.ebay.com';
  private static readonly APP_VERSION = '6.239.0.2';
  private static readonly MARKETPLACE = 'EBAY-US';

  constructor(credentials: DeviceCredentials) {
    this.credentials = credentials;
  }

  /**
   * Load credentials from a JSON file
   */
  static fromFile(filePath: string): EbayClient {
    const content = fs.readFileSync(filePath, 'utf8');
    const credentials = JSON.parse(content) as DeviceCredentials;
    return new EbayClient(credentials);
  }

  /**
   * Check if credentials are valid (not expired)
   */
  isCredentialsValid(): boolean {
    const registrationDate = new Date(this.credentials.registrationDate);
    const expirationDate = new Date(registrationDate);
    expirationDate.setDate(expirationDate.getDate() + this.credentials.hmacKeyExpiresInDays);
    return new Date() < expirationDate;
  }

  /**
   * Get days until credentials expire
   */
  getDaysUntilExpiration(): number {
    const registrationDate = new Date(this.credentials.registrationDate);
    const expirationDate = new Date(registrationDate);
    expirationDate.setDate(expirationDate.getDate() + this.credentials.hmacKeyExpiresInDays);
    const diffTime = expirationDate.getTime() - Date.now();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  /**
   * Sign a device signature using HMAC-SHA512
   */
  private signDeviceSignature(deviceSignature: DeviceSignature): string {
    const json = JSON.stringify(deviceSignature);
    // Escape forward slashes (eBay convention)
    const escapedJson = json.replace(/\//g, '\\/');

    const keyBuffer = Buffer.from(this.credentials.hmacKey, 'base64');
    const hmac = crypto.createHmac('sha512', keyBuffer);
    hmac.update(escapedJson, 'utf8');
    return hmac.digest('base64');
  }

  /**
   * Get or refresh access token
   */
  async getAccessToken(): Promise<string> {
    // Return cached token if still valid
    if (this.accessToken && this.tokenExpiresAt && this.tokenExpiresAt > new Date()) {
      return this.accessToken;
    }

    const timestamp = new Date().toISOString();
    const deviceSignature: DeviceSignature = {
      identifiers: [
        { key: '4pp', value: this.credentials.fourPP },
        { key: 'gadid', value: crypto.randomUUID() }
      ],
      timestamp
    };

    const requestBody = {
      clientId: this.credentials.clientId,
      deviceId: this.credentials.deviceId,
      deviceSignature,
      grantType: 'device_credentials',
      hmac: this.signDeviceSignature(deviceSignature),
      scopes: []
    };

    const headers = {
      'Host': 'apisd.ebay.com',
      'content-type': 'application/json',
      'accept': 'application/json',
      'authorization': `APP ${this.credentials.clientId}`,
      'x-ebay-4pp': this.credentials.fourPP,
      'x-ebay-c-marketplace-id': EbayClient.MARKETPLACE,
      'x-ebay-c-tracking': `guid=${this.credentials.guid},devicetimestamp=${timestamp}`,
      'x-ebay-mobile-app-version': EbayClient.APP_VERSION,
      'user-agent': `eBayAndroid/${EbayClient.APP_VERSION}`
    };

    const response = await axios.post<TokenResponse>(
      `${EbayClient.API_BASE}/identity/v1/auth/app`,
      requestBody,
      { headers }
    );

    this.accessToken = response.data.accessToken;
    const expiresIn = parseInt(response.data.expiresIn) - 60; // 1 minute buffer
    this.tokenExpiresAt = new Date(Date.now() + expiresIn * 1000);

    return this.accessToken;
  }

  /**
   * Get common headers for API requests
   */
  private getRequestHeaders(accessToken: string): Record<string, string> {
    const timestamp = new Date().toISOString();
    const traceId = crypto.randomUUID().replace(/-/g, '');
    const spanId = crypto.randomBytes(8).toString('hex');

    return {
      'Host': 'apisd.ebay.com',
      'user-agent': `eBayAndroid/${EbayClient.APP_VERSION}`,
      'authorization': `Bearer ${accessToken}`,
      'x-ebay-4pp': this.credentials.fourPP,
      'x-ebay-c-marketplace-id': EbayClient.MARKETPLACE,
      'x-ebay-c-tracking': `guid=${this.credentials.guid},devicetimestamp=${timestamp}`,
      'x-ebay-c-enduserctx': `deviceId=${this.credentials.deviceId},deviceIdType=IDREF`,
      'content-type': 'application/json',
      'accept': 'application/json',
      'traceparent': `00-${traceId}-${spanId}-00`
    };
  }

  /**
   * Search items by seller username
   * @returns SearchResult with items and pagination info
   */
  async searchBySeller(sellerUsername: string, options: SearchOptions = {}): Promise<SearchResult> {
    const { page = 1, limit = 50 } = options;
    const accessToken = await this.getAccessToken();

    // Note: Removed enableDeferredModules and supportedUxComponentNames parameters
    // as they were limiting the number of items returned (e.g., 3 instead of 7)
    const queryParams = new URLSearchParams({
      _ssn: sellerUsername,
      _pgn: String(page),
      _ipg: String(Math.min(limit, 200)),
      _fsrp: '1'
    });

    const url = `${EbayClient.API_BASE}/experience/search/v1/search_results?${queryParams}`;
    const response = await axios.get(url, { headers: this.getRequestHeaders(accessToken) });

    return {
      items: this.extractSearchItems(response.data),
      pagination: this.extractPagination(response.data)
    };
  }

  /**
   * Search items by keyword
   * @returns SearchResult with items and pagination info
   */
  async searchByKeyword(keyword: string, options: SearchOptions = {}): Promise<SearchResult> {
    const { page = 1, limit = 50 } = options;
    const accessToken = await this.getAccessToken();

    // Note: Removed enableDeferredModules and supportedUxComponentNames parameters
    // as they were limiting the number of items returned
    const queryParams = new URLSearchParams({
      _nkw: keyword,
      _pgn: String(page),
      _ipg: String(Math.min(limit, 200)),
      _fsrp: '1'
    });

    const url = `${EbayClient.API_BASE}/experience/search/v1/search_results?${queryParams}`;
    const response = await axios.get(url, { headers: this.getRequestHeaders(accessToken) });

    return {
      items: this.extractSearchItems(response.data),
      pagination: this.extractPagination(response.data)
    };
  }

  /**
   * Get detailed item information
   */
  async getItemDetails(itemId: string): Promise<ItemDetails | null> {
    const accessToken = await this.getAccessToken();
    const headers = this.getRequestHeaders(accessToken);

    // Supported UX components for the listing details endpoint (from mobile app)
    const supportedComponents = [
      'TITLE', 'BUY_BOX', 'CONDITION', 'CONDITION_V2', 'PICTURES',
      'QUANTITY', 'SELLER_INFO', 'PRICE_DETAILS'
    ].join(',');

    const queryParams = new URLSearchParams({
      itemId,
      enableVIM: 'true',
      quantity: '1',
      supported_ux_components: supportedComponents
    });

    const url = `${EbayClient.API_BASE}/experience/listing_details/v2/view_item?${queryParams}`;

    try {
      const response = await axios.get(url, { headers });
      return this.extractItemDetails(response.data, itemId);
    } catch (err: any) {
      // Return null if item not found or endpoint unavailable
      if (err.response?.status === 404 || err.response?.status === 400) {
        return null;
      }
      throw err;
    }
  }

  /**
   * Extract search items from API response
   */
  private extractSearchItems(response: any): SearchItem[] {
    const items: SearchItem[] = [];
    const sources = [response.modules];

    // Add deferred modules
    if (response.deferred_modules) {
      for (const key of Object.keys(response.deferred_modules)) {
        sources.push(response.deferred_modules[key]);
      }
    }

    for (const source of sources) {
      if (source && typeof source === 'object') {
        for (const key of Object.keys(source)) {
          if (key.startsWith('listing')) {
            const item = source[key];
            // Accept items with _type === 'ITEM' or items that have a listingId
            const listingId = item?.listingId || item?.action?.params?.listingId || '';
            if (listingId && (item?._type === 'ITEM' || item?._type === 'LISTING' || !item?._type)) {
              items.push({
                listingId,
                title: item.title?.textSpans?.[0]?.text || '',
                price: item.displayPrice?.textSpans?.[0]?.text || '',
                priceValue: item.displayPrice?.value?.value || 0,
                currency: item.displayPrice?.value?.currency || 'USD',
                imageUrl: item.image?.URL || '',
                itemUrl: item.action?.URL || `https://www.ebay.com/itm/${listingId}`
              });
            }
          }
        }
      }
    }

    return items;
  }

  /**
   * Extract pagination info from API response
   */
  private extractPagination(response: any): SearchPagination | null {
    // Pagination can be in response.meta.pagination or response.pagination
    const pagination = response?.meta?.pagination || response?.pagination;

    if (!pagination) {
      return null;
    }

    return {
      pageNumber: pagination.pageNumber || 1,
      entriesPerPage: pagination.entriesPerPage || 50,
      totalPages: pagination.totalPages || 1,
      totalEntries: pagination.totalEntries || 0
    };
  }

  /**
   * Extract item details from listing_details/v2 API response
   */
  private extractItemDetails(response: any, itemId: string): ItemDetails {
    const modules = response.modules || {};

    // Extract title (from TITLE.mainTitle)
    const titleModule = modules.TITLE || {};
    const title = titleModule.mainTitle?.textSpans?.[0]?.text || '';

    // Extract price (from BUY_BOX.binModel.price)
    const buyBoxModule = modules.BUY_BOX || {};
    const binModel = buyBoxModule.binModel || {};
    const priceText = binModel.price?.textSpans?.[0]?.text || '';
    const priceValue = binModel.price?.value?.value || 0;
    const currency = binModel.price?.value?.currency || 'USD';

    // Extract condition (from CONDITION or CONDITION_V2)
    const conditionModule = modules.CONDITION || modules.CONDITION_V2 || {};
    const condition = conditionModule.title?.textSpans?.[0]?.text || '';

    // Extract seller info (from BUY_BOX.sellerInfo.dataItems)
    const sellerInfo = buyBoxModule.sellerInfo || {};
    const sellerDataItems = sellerInfo.dataItems || [];
    let sellerUsername = '';
    let feedbackPercentage = '';
    let feedbackScore = 0;

    for (const item of sellerDataItems) {
      const text = item.textSpans?.map((s: any) => s.text).join('') || '';
      if (text.includes('%')) {
        feedbackPercentage = text;
      } else if (text && !sellerUsername) {
        // First item: "username (score)"
        const match = text.match(/^([^\s(]+)\s*\((\d+)\)/);
        if (match) {
          sellerUsername = match[1];
          feedbackScore = parseInt(match[2]) || 0;
        } else {
          sellerUsername = text.replace(/\s*\(\d+\)/, '').trim();
        }
      }
    }

    const seller = {
      username: sellerUsername,
      feedbackScore,
      feedbackPercentage
    };

    // Extract images (from PICTURE.mediaList)
    const pictureModule = modules.PICTURE || {};
    const images: string[] = [];
    if (pictureModule.mediaList && Array.isArray(pictureModule.mediaList)) {
      for (const media of pictureModule.mediaList) {
        const imgUrl = media.image?.zoomImg?.URL ||
                       media.image?.originalImg?.URL ||
                       media.image?.thumbnail?.URL;
        if (imgUrl) images.push(imgUrl);
      }
    }

    // Extract shipping (from SHIPPING_SECTION_MODULE)
    const shippingModule = modules.SHIPPING_SECTION_MODULE || {};
    const shippingSection = shippingModule.sections?.shipping?.dataItems || {};
    const location = shippingSection.itemLocation?.values?.[0]?.textSpans?.[0]?.text || '';

    // Extract quantity
    // maxQuantity.value = available quantity, outOfStock = boolean
    const quantityModule = modules.QUANTITY || {};
    const quantity = quantityModule.maxQuantity?.value ?? quantityModule.available ?? 1;
    const sold = quantityModule.soldQuantity?.value ?? quantityModule.sold ?? 0;
    const outOfStock = quantityModule.outOfStock === true;

    // Extract listing data (endDate, sold signals) from data.listingV2ById.listing
    const listingData = response.data?.listingV2ById?.listing || {};
    const endDate = listingData.listingLifecycle?.endDate || null;

    // Check for X_SOLD_SIGNAL in signalsPlacements
    let hasSoldSignal = false;
    let soldSignalCount = 0;

    const signalsPlacements = listingData.signalsPlacements || [];
    for (const placement of signalsPlacements) {
      const signals = placement.signals || [];
      for (const signal of signals) {
        if (signal.name === 'X_SOLD_SIGNAL') {
          hasSoldSignal = true;
          // Extract count from properties
          const countProp = signal.properties?.find((p: any) => p.name === 'count');
          if (countProp?.values?.[0]) {
            soldSignalCount = parseInt(countProp.values[0]) || 0;
          }
          break;
        }
      }
      if (hasSoldSignal) break;
    }

    return {
      itemId,
      title,
      price: priceText,
      priceValue,
      currency,
      condition,
      seller,
      images,
      description: '',
      itemUrl: `https://www.ebay.com/itm/${itemId}`,
      shipping: '',
      location,
      quantity,
      sold,
      outOfStock,
      endDate,
      hasSoldSignal,
      soldSignalCount
    };
  }

  /**
   * Get simplified item data with essential fields
   */
  async getSimpleItem(itemId: string): Promise<SimpleItem | null> {
    const accessToken = await this.getAccessToken();
    const headers = this.getRequestHeaders(accessToken);

    const supportedComponents = 'TITLE,BUY_BOX,CONDITION,CONDITION_V2,PICTURES,QUANTITY,BUYING_FLOW';

    const queryParams = new URLSearchParams({
      itemId,
      enableVIM: 'true',
      quantity: '1',
      supported_ux_components: supportedComponents
    });

    const url = `${EbayClient.API_BASE}/experience/listing_details/v2/view_item?${queryParams}`;

    try {
      const response = await axios.get(url, { headers });
      return this.extractSimpleItem(response.data, itemId);
    } catch (err: any) {
      if (err.response?.status === 404 || err.response?.status === 400) {
        return null;
      }
      throw err;
    }
  }

  /**
   * Extract simplified item data from API response
   */
  private extractSimpleItem(response: any, itemId: string): SimpleItem {
    const modules = response.modules || {};
    const data = response.data || {};
    const listing = data.listingV2ById?.listing || {};

    // Title
    const itemName = modules.TITLE?.mainTitle?.textSpans?.[0]?.text || '';

    // Price
    const binModel = modules.BUY_BOX?.binModel || {};
    const price = binModel.price?.value?.value || 0;
    const currency = binModel.price?.value?.currency || 'USD';
    const priceFormatted = binModel.price?.textSpans?.[0]?.text || '';

    // Seller
    const sellerId = listing.seller?.id || '';
    const sellerName = modules.BUY_BOX?.sellerInfo?.dataItems?.[0]?.textSpans?.[0]?.text || '';

    // Image
    const imageUrl = modules.PICTURE?.mediaList?.[0]?.image?.zoomImg?.URL ||
                     modules.PICTURE?.mediaList?.[0]?.image?.originalImg?.URL || '';

    // Condition
    const condition = modules.CONDITION?.displayValue?.text?.accessibilityText || '';

    // Dates
    const endDate = listing.listingLifecycle?.endDate || null;

    // Stats
    const watchCount = listing.watchCount || 0;

    // View count from signals
    let viewCount24h = 0;
    const signals = listing.signalsPlacements || [];
    for (const placement of signals) {
      for (const signal of placement.signals || []) {
        if (signal.name === 'VIEW_COUNT_24_HOUR') {
          viewCount24h = parseInt(signal.properties?.[0]?.values?.[0] || '0');
        }
      }
    }

    // Stock status (items with BUY_BOX are typically available)
    const soldOut = false;
    const outOfStock = !modules.BUY_BOX;
    const itemsSold = 0;

    return {
      itemId,
      sellerId,
      sellerName,
      imageUrl,
      itemName,
      itemsSold,
      soldOut,
      outOfStock,
      price,
      currency,
      priceFormatted,
      condition,
      endDate,
      watchCount,
      viewCount24h
    };
  }
}

export default EbayClient;
