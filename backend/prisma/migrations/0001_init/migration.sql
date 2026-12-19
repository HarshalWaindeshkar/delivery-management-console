-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'RIDER');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('placed', 'accepted', 'rider_assigned', 'picked_up', 'delivered', 'cancelled');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Store" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Store_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Store_lat_range" CHECK ("latitude" BETWEEN -90 AND 90),
    CONSTRAINT "Store_lng_range" CHECK ("longitude" BETWEEN -180 AND 180)
);

-- CreateTable
CREATE TABLE "Order" (
    "id" SERIAL NOT NULL,
    "customerName" TEXT NOT NULL,
    "storeId" INTEGER NOT NULL,
    "riderId" INTEGER,
    "customerLatitude" DOUBLE PRECISION NOT NULL,
    "customerLongitude" DOUBLE PRECISION NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'placed',
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "assignedAt" TIMESTAMP(3),
    "pickedUpAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    CONSTRAINT "Order_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Order_amount_positive" CHECK ("amount" > 0),
    CONSTRAINT "Order_lat_range" CHECK ("customerLatitude" BETWEEN -90 AND 90),
    CONSTRAINT "Order_lng_range" CHECK ("customerLongitude" BETWEEN -180 AND 180)
);

-- CreateTable
CREATE TABLE "RiderLocation" (
    "id" SERIAL NOT NULL,
    "riderId" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiderLocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX "Order_riderId_status_idx" ON "Order"("riderId", "status");
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
CREATE UNIQUE INDEX "RiderLocation_riderId_key" ON "RiderLocation"("riderId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RiderLocation" ADD CONSTRAINT "RiderLocation_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Defense in depth for the "max 2 active orders per rider" rule.
-- The application already serialises assignment with an advisory lock; this
-- trigger makes it impossible for ANY writer to break the limit.
CREATE OR REPLACE FUNCTION enforce_rider_active_limit() RETURNS trigger AS $$
DECLARE active_count INTEGER;
BEGIN
  IF NEW."status" = 'rider_assigned' AND NEW."riderId" IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD."status" IS DISTINCT FROM 'rider_assigned' OR OLD."riderId" IS DISTINCT FROM NEW."riderId") THEN
    PERFORM pg_advisory_xact_lock(7000000 + NEW."riderId");
    SELECT COUNT(*) INTO active_count FROM "Order"
      WHERE "riderId" = NEW."riderId" AND "status" IN ('rider_assigned', 'picked_up') AND "id" <> NEW."id";
    IF active_count >= 2 THEN
      RAISE EXCEPTION 'RIDER_LIMIT_EXCEEDED: rider % already has 2 active orders', NEW."riderId" USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER order_rider_active_limit BEFORE INSERT OR UPDATE ON "Order"
  FOR EACH ROW EXECUTE FUNCTION enforce_rider_active_limit();
