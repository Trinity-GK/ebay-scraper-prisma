-- CreateEnum
CREATE TYPE "Tier" AS ENUM ('TIER_1', 'TIER_2', 'TIER_3');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('ACTIVE', 'DISAPPEARED', 'SOLD', 'UNKNOWN');

-- CreateTable
CREATE TABLE "Seller" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "storeName" TEXT,
    "sellerId" TEXT,
    "tier" "Tier" NOT NULL DEFAULT 'TIER_2',
    "minPrice" DOUBLE PRECISION,
    "maxPrice" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastScrapedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Seller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'JPY',
    "images" TEXT[],
    "status" "ItemStatus" NOT NULL DEFAULT 'ACTIVE',
    "listingUrl" TEXT,
    "condition" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disappearedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Snapshot" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "itemIds" TEXT[],
    "itemCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SoldItem" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "ebayItemId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "sellerName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "soldPrice" DOUBLE PRECISION NOT NULL,
    "originalPrice" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'JPY',
    "images" TEXT[],
    "listingUrl" TEXT NOT NULL,
    "soldAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt" TIMESTAMP(3),
    "confirmationMethod" TEXT,
    "buyerCountry" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoldItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "ebayItemId" TEXT NOT NULL,
    "sellerName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'JPY',
    "images" TEXT[],
    "listingUrl" TEXT NOT NULL,
    "notes" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "ebayClientId" TEXT,
    "ebayDeviceId" TEXT,
    "ebayHmacKey" TEXT,
    "ebayAccessToken" TEXT,
    "ebayTokenExpiresAt" TIMESTAMP(3),
    "ebayFourPP" TEXT,
    "slackWebhookUrl" TEXT,
    "slackEnabled" BOOLEAN NOT NULL DEFAULT false,
    "lineNotifyToken" TEXT,
    "lineEnabled" BOOLEAN NOT NULL DEFAULT false,
    "proxyUrl" TEXT,
    "proxyUsername" TEXT,
    "proxyPassword" TEXT,
    "proxyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "dailyApiCalls" INTEGER NOT NULL DEFAULT 0,
    "dailyApiCallsResetAt" TIMESTAMP(3),
    "maxDailyApiCalls" INTEGER NOT NULL DEFAULT 5000,
    "nightModeStart" TEXT NOT NULL DEFAULT '00:30',
    "nightModeEnd" TEXT NOT NULL DEFAULT '05:30',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapeJob" (
    "id" TEXT NOT NULL,
    "tier" "Tier" NOT NULL,
    "sellerId" TEXT,
    "status" TEXT NOT NULL,
    "itemsScraped" INTEGER NOT NULL DEFAULT 0,
    "newItems" INTEGER NOT NULL DEFAULT 0,
    "disappeared" INTEGER NOT NULL DEFAULT 0,
    "confirmed" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ScrapeJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Seller_username_key" ON "Seller"("username");

-- CreateIndex
CREATE INDEX "Seller_tier_idx" ON "Seller"("tier");

-- CreateIndex
CREATE INDEX "Seller_isActive_idx" ON "Seller"("isActive");

-- CreateIndex
CREATE INDEX "Item_sellerId_idx" ON "Item"("sellerId");

-- CreateIndex
CREATE INDEX "Item_status_idx" ON "Item"("status");

-- CreateIndex
CREATE INDEX "Item_disappearedAt_idx" ON "Item"("disappearedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Item_itemId_sellerId_key" ON "Item"("itemId", "sellerId");

-- CreateIndex
CREATE INDEX "Snapshot_sellerId_idx" ON "Snapshot"("sellerId");

-- CreateIndex
CREATE INDEX "Snapshot_createdAt_idx" ON "Snapshot"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SoldItem_itemId_key" ON "SoldItem"("itemId");

-- CreateIndex
CREATE INDEX "SoldItem_sellerId_idx" ON "SoldItem"("sellerId");

-- CreateIndex
CREATE INDEX "SoldItem_soldAt_idx" ON "SoldItem"("soldAt");

-- CreateIndex
CREATE INDEX "SoldItem_detectedAt_idx" ON "SoldItem"("detectedAt");

-- CreateIndex
CREATE INDEX "StockItem_sellerName_idx" ON "StockItem"("sellerName");

-- CreateIndex
CREATE INDEX "StockItem_addedAt_idx" ON "StockItem"("addedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_ebayItemId_key" ON "StockItem"("ebayItemId");

-- CreateIndex
CREATE INDEX "ScrapeJob_tier_idx" ON "ScrapeJob"("tier");

-- CreateIndex
CREATE INDEX "ScrapeJob_status_idx" ON "ScrapeJob"("status");

-- CreateIndex
CREATE INDEX "ScrapeJob_startedAt_idx" ON "ScrapeJob"("startedAt");

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Snapshot" ADD CONSTRAINT "Snapshot_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoldItem" ADD CONSTRAINT "SoldItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoldItem" ADD CONSTRAINT "SoldItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
