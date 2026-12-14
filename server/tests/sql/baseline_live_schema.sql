-- LOCAL TESTS ONLY. Recreates the LIVE Supabase schema exactly as reported by
-- sql/000_inspect_schema.sql on 2026-12-14 (before sql/001): no products.slug,
-- no search_history.user_id, RLS off. Never run against Supabase.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE alembic_version (
  version_num varchar(32) NOT NULL PRIMARY KEY
);
INSERT INTO alembic_version VALUES ('e87632a5e6f5');

CREATE TABLE users (
  id            uuid NOT NULL DEFAULT uuid_generate_v4(),
  full_name     varchar(100) NOT NULL,
  email         varchar(255) NOT NULL,
  password_hash text NOT NULL,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_email_key UNIQUE (email)
);

CREATE TABLE products (
  id          bigserial,
  title       varchar(255) NOT NULL,
  brand       varchar(255),
  category    varchar,
  description varchar,
  image_url   varchar,
  created_at  date,
  CONSTRAINT products_pkey PRIMARY KEY (id)
);

CREATE TABLE product_listings (
  id            serial,
  product_id    integer NOT NULL,
  platform      varchar NOT NULL,
  price         double precision NOT NULL,
  rating        double precision,
  reviews_count integer,
  stock_status  varchar,
  product_url   text,
  seller_name   varchar,
  recorded_at   timestamp DEFAULT now(),
  CONSTRAINT product_listings_pkey PRIMARY KEY (id),
  CONSTRAINT product_listings_product_id_fkey FOREIGN KEY (product_id)
    REFERENCES products (id) ON DELETE CASCADE
);
CREATE INDEX idx_product_listings_product_id ON product_listings (product_id);

CREATE TABLE price_history (
  id                 serial,
  product_listing_id integer NOT NULL,
  price              double precision NOT NULL,
  recorded_at        timestamp DEFAULT now(),
  CONSTRAINT price_history_pkey PRIMARY KEY (id),
  CONSTRAINT price_history_product_listing_id_fkey FOREIGN KEY (product_listing_id)
    REFERENCES product_listings (id) ON DELETE CASCADE
);
CREATE INDEX idx_price_history_listing_id ON price_history (product_listing_id);

CREATE TABLE search_history (
  id           serial,
  product_name varchar NOT NULL,
  searched_at  timestamp DEFAULT now(),
  CONSTRAINT search_history_pkey PRIMARY KEY (id)
);
