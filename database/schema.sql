-- ============================================================
-- Boutique Store — MySQL 8.4 schema
-- Re-running this file RESETS all tables (dev-friendly).
-- ============================================================

CREATE DATABASE IF NOT EXISTS boutique_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE boutique_db;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS
  contact_messages,
  otp_codes,
  reviews,
  payments,
  order_items,
  orders,
  coupons,
  addresses,
  wishlists,
  cart_items,
  carts,
  inventory,
  product_variants,
  product_images,
  products,
  staff_permissions,
  users,
  categories,
  roles;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- roles
-- ------------------------------------------------------------
CREATE TABLE roles (
  id          TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(30)  NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE = InnoDB;

INSERT INTO roles (id, name, description) VALUES
  (1, 'owner',    'Store owner — complete access'),
  (2, 'staff',    'Staff member — category-scoped access'),
  (3, 'customer', 'Customer account');

-- ------------------------------------------------------------
-- categories  (top-level: Women / Kids; children: Ethnic, Western…)
-- ------------------------------------------------------------
CREATE TABLE categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id   INT UNSIGNED NULL,
  name        VARCHAR(80)  NOT NULL,
  slug        VARCHAR(90)  NOT NULL UNIQUE,
  description VARCHAR(500) NULL,
  image_url   VARCHAR(500) NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE SET NULL,
  INDEX idx_categories_parent (parent_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- users  (login = mobile number + OTP)
-- ------------------------------------------------------------
CREATE TABLE users (
  id            INT UNSIGNED     AUTO_INCREMENT PRIMARY KEY,
  role_id       TINYINT UNSIGNED NOT NULL DEFAULT 3,
  full_name     VARCHAR(120)     NOT NULL,
  phone         VARCHAR(20)      NOT NULL UNIQUE,
  email         VARCHAR(160)     NULL UNIQUE,
  password_hash VARCHAR(255)     NULL,
  is_active     TINYINT(1)       NOT NULL DEFAULT 1,
  last_login_at TIMESTAMP        NULL,
  created_at    TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id),
  INDEX idx_users_role (role_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- staff_permissions  (one row per staff member per top-level category)
-- ------------------------------------------------------------
CREATE TABLE staff_permissions (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED NOT NULL,
  category_id         INT UNSIGNED NOT NULL,
  can_manage_products TINYINT(1)   NOT NULL DEFAULT 1,
  can_manage_inventory TINYINT(1)  NOT NULL DEFAULT 1,
  can_manage_orders   TINYINT(1)   NOT NULL DEFAULT 1,
  can_view_reports    TINYINT(1)   NOT NULL DEFAULT 1,
  created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_category (user_id, category_id),
  CONSTRAINT fk_sp_user     FOREIGN KEY (user_id)     REFERENCES users (id)      ON DELETE CASCADE,
  CONSTRAINT fk_sp_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- products
-- ------------------------------------------------------------
CREATE TABLE products (
  id                 INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  category_id        INT UNSIGNED  NOT NULL,
  name               VARCHAR(160)  NOT NULL,
  slug               VARCHAR(180)  NOT NULL UNIQUE,
  short_description  VARCHAR(300)  NULL,
  description        TEXT          NULL,
  fabric             VARCHAR(160)  NULL,
  care_instructions  VARCHAR(300)  NULL,
  price              DECIMAL(10,2) NOT NULL,
  compare_at_price   DECIMAL(10,2) NULL,
  is_active          TINYINT(1)    NOT NULL DEFAULT 1,
  is_featured        TINYINT(1)    NOT NULL DEFAULT 0,
  created_by         INT UNSIGNED  NULL,
  created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id),
  CONSTRAINT fk_products_creator  FOREIGN KEY (created_by)  REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_products_price   CHECK (price >= 0),
  INDEX idx_products_category (category_id),
  INDEX idx_products_active (is_active),
  INDEX idx_products_featured (is_featured)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- product_images
-- ------------------------------------------------------------
CREATE TABLE product_images (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  url        VARCHAR(500) NOT NULL,
  alt_text   VARCHAR(160) NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pi_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  INDEX idx_pi_product (product_id, sort_order)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- product_variants  (size + colour + SKU; each variant has its own stock)
-- ------------------------------------------------------------
CREATE TABLE product_variants (
  id         INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED  NOT NULL,
  size       VARCHAR(20)   NOT NULL,
  color      VARCHAR(40)   NOT NULL DEFAULT 'As shown',
  color_hex  VARCHAR(7)    NULL,
  sku        VARCHAR(64)   NOT NULL UNIQUE,
  price      DECIMAL(10,2) NULL,
  is_active  TINYINT(1)    NOT NULL DEFAULT 1,
  created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_variant (product_id, size, color),
  CONSTRAINT fk_pv_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  INDEX idx_pv_product (product_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- inventory  (exactly one row per variant)
-- ------------------------------------------------------------
CREATE TABLE inventory (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  variant_id          INT UNSIGNED NOT NULL UNIQUE,
  quantity            INT          NOT NULL DEFAULT 0,
  low_stock_threshold INT          NOT NULL DEFAULT 3,
  updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_inv_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
  CONSTRAINT chk_inv_qty CHECK (quantity >= 0)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- carts / cart_items  (one active cart per customer)
-- ------------------------------------------------------------
CREATE TABLE carts (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL UNIQUE,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE cart_items (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id    INT UNSIGNED NOT NULL,
  variant_id INT UNSIGNED NOT NULL,
  quantity   INT          NOT NULL DEFAULT 1,
  added_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_variant (cart_id, variant_id),
  CONSTRAINT fk_ci_cart    FOREIGN KEY (cart_id)    REFERENCES carts (id)            ON DELETE CASCADE,
  CONSTRAINT fk_ci_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
  CONSTRAINT chk_ci_qty CHECK (quantity > 0)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- wishlists
-- ------------------------------------------------------------
CREATE TABLE wishlists (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wishlist (user_id, product_id),
  CONSTRAINT fk_wl_user    FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE,
  CONSTRAINT fk_wl_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- addresses
-- ------------------------------------------------------------
CREATE TABLE addresses (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  label       VARCHAR(30)  NOT NULL DEFAULT 'Home',
  full_name   VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  NOT NULL,
  line1       VARCHAR(200) NOT NULL,
  line2       VARCHAR(200) NULL,
  city        VARCHAR(80)  NOT NULL,
  state       VARCHAR(80)  NOT NULL,
  postal_code VARCHAR(10)  NOT NULL,
  country     VARCHAR(60)  NOT NULL DEFAULT 'India',
  is_default  TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_addr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_addr_user (user_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- coupons
-- ------------------------------------------------------------
CREATE TABLE coupons (
  id                  INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  code                VARCHAR(30)   NOT NULL UNIQUE,
  description         VARCHAR(255)  NULL,
  discount_type       ENUM('percentage', 'fixed') NOT NULL,
  discount_value      DECIMAL(10,2) NOT NULL,
  min_order_amount    DECIMAL(10,2) NOT NULL DEFAULT 0,
  max_discount_amount DECIMAL(10,2) NULL,
  usage_limit         INT           NULL,
  used_count          INT           NOT NULL DEFAULT 0,
  per_user_limit      INT           NOT NULL DEFAULT 1,
  starts_at           DATETIME      NULL,
  expires_at          DATETIME      NULL,
  is_active           TINYINT(1)    NOT NULL DEFAULT 1,
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_coupon_value CHECK (discount_value > 0)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- orders
-- ------------------------------------------------------------
CREATE TABLE orders (
  id                  INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  order_number        VARCHAR(24)   NOT NULL UNIQUE,
  user_id             INT UNSIGNED  NOT NULL,
  status              ENUM('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')
                        NOT NULL DEFAULT 'pending',
  payment_status      ENUM('pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  payment_method      ENUM('cod', 'online') NOT NULL DEFAULT 'cod',
  subtotal            DECIMAL(10,2) NOT NULL,
  discount_amount     DECIMAL(10,2) NOT NULL DEFAULT 0,
  shipping_fee        DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_amount        DECIMAL(10,2) NOT NULL,
  coupon_id           INT UNSIGNED  NULL,
  coupon_code         VARCHAR(30)   NULL,
  shipping_name       VARCHAR(120)  NOT NULL,
  shipping_phone      VARCHAR(20)   NOT NULL,
  shipping_line1      VARCHAR(200)  NOT NULL,
  shipping_line2      VARCHAR(200)  NULL,
  shipping_city       VARCHAR(80)   NOT NULL,
  shipping_state      VARCHAR(80)   NOT NULL,
  shipping_postal_code VARCHAR(10)  NOT NULL,
  shipping_country    VARCHAR(60)   NOT NULL DEFAULT 'India',
  notes               VARCHAR(500)  NULL,
  placed_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  cancelled_at        TIMESTAMP     NULL,
  CONSTRAINT fk_orders_user   FOREIGN KEY (user_id)   REFERENCES users (id)   ON DELETE RESTRICT,
  CONSTRAINT fk_orders_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE SET NULL,
  INDEX idx_orders_user (user_id),
  INDEX idx_orders_status (status),
  INDEX idx_orders_placed (placed_at)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- order_items  (snapshot of product data at purchase time)
-- ------------------------------------------------------------
CREATE TABLE order_items (
  id           INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  order_id     INT UNSIGNED  NOT NULL,
  product_id   INT UNSIGNED  NULL,
  variant_id   INT UNSIGNED  NULL,
  category_id  INT UNSIGNED  NULL,
  product_name VARCHAR(160)  NOT NULL,
  size         VARCHAR(20)   NOT NULL,
  color        VARCHAR(40)   NOT NULL,
  sku          VARCHAR(64)   NOT NULL,
  unit_price   DECIMAL(10,2) NOT NULL,
  quantity     INT           NOT NULL,
  line_total   DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_oi_order    FOREIGN KEY (order_id)    REFERENCES orders (id)           ON DELETE CASCADE,
  CONSTRAINT fk_oi_product  FOREIGN KEY (product_id)  REFERENCES products (id)         ON DELETE SET NULL,
  CONSTRAINT fk_oi_variant  FOREIGN KEY (variant_id)  REFERENCES product_variants (id) ON DELETE SET NULL,
  CONSTRAINT fk_oi_category FOREIGN KEY (category_id) REFERENCES categories (id)       ON DELETE SET NULL,
  INDEX idx_oi_order (order_id),
  INDEX idx_oi_category (category_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- payments
-- ------------------------------------------------------------
CREATE TABLE payments (
  id               INT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  order_id         INT UNSIGNED  NOT NULL,
  amount           DECIMAL(10,2) NOT NULL,
  method           ENUM('cod', 'online', 'upi', 'card', 'netbanking') NOT NULL DEFAULT 'online',
  status           ENUM('pending', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  transaction_id   VARCHAR(120)  NULL,
  gateway_response JSON          NULL,
  paid_at          TIMESTAMP     NULL,
  created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  INDEX idx_pay_order (order_id)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- reviews  (one review per customer per product)
-- ------------------------------------------------------------
CREATE TABLE reviews (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id  INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL,
  title       VARCHAR(120) NULL,
  comment     TEXT         NULL,
  is_approved TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review (product_id, user_id),
  CONSTRAINT fk_rev_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_user    FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE,
  CONSTRAINT chk_rev_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- otp_codes  (hashed one-time passwords for mobile login)
-- ------------------------------------------------------------
CREATE TABLE otp_codes (
  id          BIGINT UNSIGNED  AUTO_INCREMENT PRIMARY KEY,
  phone       VARCHAR(20)      NOT NULL,
  code_hash   VARCHAR(255)     NOT NULL,
  purpose     VARCHAR(20)      NOT NULL DEFAULT 'login',
  expires_at  DATETIME         NOT NULL,
  attempts    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  consumed_at DATETIME         NULL,
  created_at  TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_phone (phone, created_at)
) ENGINE = InnoDB;

-- ------------------------------------------------------------
-- contact_messages  (Contact Us form)
-- ------------------------------------------------------------
CREATE TABLE contact_messages (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(160) NOT NULL,
  phone      VARCHAR(20)  NULL,
  subject    VARCHAR(160) NOT NULL,
  message    TEXT         NOT NULL,
  is_read    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;
