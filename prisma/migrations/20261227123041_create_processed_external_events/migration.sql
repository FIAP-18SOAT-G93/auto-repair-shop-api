-- CreateTable
CREATE TABLE "processed_external_events" (
    "event_id" VARCHAR(100) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_external_events_pkey" PRIMARY KEY ("event_id")
);
