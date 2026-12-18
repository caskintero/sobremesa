import { useEffect, useRef } from 'react'
import type { Swiper as SwiperInstance } from 'swiper'
import { A11y, Pagination } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import { formatCop } from '../domain/money'
import { loadCatalog, openDetails, selectProduct, setQuantity, useAppDispatch, useAppSelector } from '../store'
import { ProductArt } from '../ui/art'
import { Stepper, StoreHeader } from '../ui/bits'
import 'swiper/css'
import 'swiper/css/pagination'

export function ProductScreen() {
  const dispatch = useAppDispatch()
  const catalog = useAppSelector((state) => state.catalog)
  const checkout = useAppSelector((state) => state.checkout)
  const swiperRef = useRef<SwiperInstance | null>(null)
  const selected =
    catalog.products.find((product) => product.id === checkout.productId) ??
    catalog.products.find((product) => product.stock > 0) ??
    catalog.products[0]
  const index = selected ? Math.max(0, catalog.products.findIndex((product) => product.id === selected.id)) : 0

  useEffect(() => {
    const swiper = swiperRef.current
    if (swiper && !swiper.destroyed && swiper.activeIndex !== index) swiper.slideTo(index)
  }, [index])

  if (catalog.status === 'error') {
    return (
      <main className="screen">
        <StoreHeader />
        <p className="alert" role="alert">
          {catalog.error}
        </p>
        <button className="button" type="button" onClick={() => dispatch(loadCatalog())}>
          Reintentar
        </button>
      </main>
    )
  }

  if (!selected) {
    return (
      <main className="screen">
        <StoreHeader />
        <p className="muted">Cargando la tienda…</p>
      </main>
    )
  }

  const max = Math.max(1, Math.min(10, selected.stock))

  return (
    <main className="screen">
      <StoreHeader />
      <Stepper index={0} />
      <div className="product-layout">
        <div className="shelf">
          <Swiper
            modules={[Pagination, A11y]}
            a11y={{ paginationBulletMessage: 'Ir al producto {{index}}' }}
            pagination={{ clickable: true }}
            spaceBetween={12}
            slidesPerView={1}
            initialSlide={index}
            onSwiper={(swiper) => {
              swiperRef.current = swiper
            }}
            onSlideChange={(swiper) => {
              const product = catalog.products[swiper.activeIndex]
              if (product) dispatch(selectProduct(product.id))
            }}
          >
            {catalog.products.map((product) => (
              <SwiperSlide key={product.id}>
                <button
                  className="slide"
                  type="button"
                  aria-pressed={product.id === selected.id}
                  onClick={() => dispatch(selectProduct(product.id))}
                >
                  <ProductArt sku={product.sku} />
                  <span className="sr-only">{product.name}</span>
                </button>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
        <section className="product-copy">
          <p className="eyebrow">{selected.stock > 0 ? `${selected.stock} unidades` : 'Sin unidades'}</p>
          <h1>{selected.name}</h1>
          <p className="price">{formatCop(selected.priceCents)}</p>
          <p className="description">{selected.description}</p>
          <div className="qty">
            <button
              type="button"
              aria-label="Menos"
              onClick={() => dispatch(setQuantity(checkout.quantity - 1))}
              disabled={checkout.quantity <= 1}
            >
              −
            </button>
            <span aria-live="polite">{checkout.quantity}</span>
            <button
              type="button"
              aria-label="Más"
              onClick={() => dispatch(setQuantity(Math.min(max, checkout.quantity + 1)))}
              disabled={checkout.quantity >= max || selected.stock === 0}
            >
              +
            </button>
          </div>
          <button
            className="button"
            type="button"
            disabled={selected.stock < 1}
            onClick={() => dispatch(openDetails(selected.id))}
          >
            Pagar con tarjeta
          </button>
        </section>
      </div>
    </main>
  )
}
