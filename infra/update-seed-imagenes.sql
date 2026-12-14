-- Script SQL idempotente para sincronizar productos.imagen_url en instancias MySQL
-- donde la migracion inicial 0007 ya fue aplicada (KAN-29 / DP-3 Opcion A).
-- Solo actualiza filas de los 8 productos semilla cuyo imagen_url sea NULL, vacio o placehold.co.

UPDATE productos
SET imagen_url = '/images/productos/ibuprofeno-400mg.png'
WHERE id = 1
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/paracetamol-500mg.png'
WHERE id = 2
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/amoxicilina-500mg.png'
WHERE id = 3
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/loratadina-10mg.png'
WHERE id = 4
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/omeprazol-20mg.png'
WHERE id = 5
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/vitamina-c-500mg.png'
WHERE id = 6
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/salbutamol-inhalador.png'
WHERE id = 7
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');

UPDATE productos
SET imagen_url = '/images/productos/clotrimazol-crema.png'
WHERE id = 8
  AND (imagen_url IS NULL OR TRIM(imagen_url) = '' OR imagen_url LIKE 'https://placehold.co/%');
