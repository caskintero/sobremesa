import { Product } from '../../domain/models'
import { Queryable } from './mappers'

export const SEEDED_PRODUCTS: Product[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    sku: 'nube',
    name: 'Lámpara de cerámica Nube',
    description: 'Pieza de gres claro para mesa de noche. Luz cálida y cable textil.',
    priceCents: 8_900_000,
    currency: 'COP',
    stock: 8,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    sku: 'paramo',
    name: 'Manta de lana Páramo',
    description: 'Lana tejida en dos tonos. Cubre una cama sencilla.',
    priceCents: 14_500_000,
    currency: 'COP',
    stock: 5,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    sku: 'andes',
    name: 'Set de café Andes',
    description: 'Cuatro tazas y una jarra pequeña. Esmalte mate de uso diario.',
    priceCents: 6_200_000,
    currency: 'COP',
    stock: 12,
  },
]

export async function seedIfEmpty(db: Queryable): Promise<number> {
  const count = await db.query('SELECT COUNT(*)::int AS count FROM products')
  if (Number(count.rows[0]?.count ?? 0) > 0) return 0
  for (const product of SEEDED_PRODUCTS) {
    await db.query(
      `INSERT INTO products (id, sku, name, description, price_cents, currency, stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (sku) DO NOTHING`,
      [product.id, product.sku, product.name, product.description, product.priceCents, product.currency, product.stock],
    )
  }
  return SEEDED_PRODUCTS.length
}
