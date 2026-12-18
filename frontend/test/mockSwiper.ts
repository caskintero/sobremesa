jest.mock('swiper/css', () => ({}))
jest.mock('swiper/css/pagination', () => ({}))

jest.mock('swiper/react', () => {
  const React = require('react')
  return {
    Swiper: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
    SwiperSlide: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  }
})

jest.mock('swiper/modules', () => ({
  Pagination: function Pagination() {},
  A11y: function A11y() {},
}))
