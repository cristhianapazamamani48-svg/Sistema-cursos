CREATE SEQUENCE IF NOT EXISTS orders_sale_number_seq START 1;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_number BIGINT UNIQUE;

-- Asignar número correlativo a órdenes pagadas previas que aún no tengan número de venta
UPDATE orders o
   SET sale_number = sub.next_num
  FROM (
    SELECT id, nextval('orders_sale_number_seq') AS next_num
      FROM orders
     WHERE status = 'paid'
       AND sale_number IS NULL
     ORDER BY COALESCE(confirmed_at, created_at) ASC, id ASC
  ) sub
 WHERE o.id = sub.id;
