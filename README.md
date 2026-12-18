# Sobremesa

Single-store checkout. The buyer sees a product and its stock, enters a card and a delivery address, reviews the charge, and gets the payment result. The store then shows the updated stock.

## Flow

1. Product page. Name, description, price and units available.
2. Card and delivery. Visa and Mastercard are detected. The card number must pass the Luhn check.
3. Summary, shown as a backdrop. Product amount, base fee and delivery fee, then the pay button.
4. Final status. The API number of the transaction is on screen.
5. Product page again, with stock refreshed after an approved payment.

A refresh keeps the contact and delivery data. The card number is kept only in memory until the payment finishes, and it is never written to `localStorage`.

Sandbox cards:

- `4242424242424242` is approved.
- `4111111111111111` is declined.

Any future expiry and a three-digit CVC work. Any other number ends in an error at the provider.

## Architecture

Hexagonal layout. The domain and the use cases do not import the framework, the database or the HTTP client.

```
backend/src
  domain          card, fees, people, results
  application     ports and checkout use cases
  infrastructure  HTTP, PostgreSQL, payment provider
```

Business failures return a `Result`. They do not throw. `andThen` continues only when the previous step succeeded. Controllers turn that result into HTTP:

| Code       | Status |
| ---------- | ------ |
| validation | 400    |
| not_found  | 404    |
| conflict   | 409    |
| provider   | 502    |
| timeout    | 504    |

A declined card is a completed payment. The API responds 200 with `status: DECLINED` and does not change stock.

## Data model

```mermaid
erDiagram
  products ||--o{ transactions : sells
  customers ||--o{ deliveries : receives
  customers ||--o{ transactions : pays
  deliveries ||--|| transactions : fulfills
  products {
    uuid id
    text sku
    text name
    int price_cents
    int stock
  }
  customers {
    uuid id
    text full_name
    text email
    text phone
  }
  deliveries {
    uuid id
    uuid customer_id
    text status
    uuid product_id
  }
  transactions {
    uuid id
    text reference
    text status
    int total_cents
    text card_last_four
  }
```

`transactions.reference` is the number shown to the buyer. The full card number and the CVC are not columns. Only the brand and the last four digits are stored, and only after the provider returns a token.

Fees, always added:

- Base fee: 2.000 COP
- Delivery fee: 12.000 COP

Three products are seeded when the catalog is empty: Lámpara Nube, Manta Páramo and Set de café Andes.

## API

Interactive docs: [http://localhost:3000/docs](http://localhost:3000/docs)

Postman: `postman/sobremesa.postman_collection.json`

| Method | Path                             | Role                                                     |
| ------ | -------------------------------- | -------------------------------------------------------- |
| GET    | `/api/catalog`                   | Products plus the fee schedule                           |
| GET    | `/api/products`                  | Stock                                                    |
| GET    | `/api/products/:id`              | One product                                              |
| GET    | `/api/policies`                  | Contract links the buyer must accept                     |
| POST   | `/api/customers`                 | Buyer contact                                            |
| GET    | `/api/customers/:id`             | Read a buyer                                             |
| POST   | `/api/deliveries`                | Delivery address                                         |
| PATCH  | `/api/deliveries/:id`            | Correct a pending address                                |
| GET    | `/api/deliveries`                | List deliveries                                          |
| POST   | `/api/transactions`              | Create a pending transaction and its number              |
| POST   | `/api/transactions/:id/payments` | Tokenize the card, charge, assign delivery, update stock |
| GET    | `/api/transactions/:id`          | Read the result. A pending charge is synced once         |
| GET    | `/api/health`                    | Database check                                           |

The private key stays on the server. The browser sends the card once, on the pay call.

## Run

Create a local Postgres database named `sobremesa`. The user and password in `backend/.env.example` are both `casa`.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Fill `PAYMENT_API_BASE_URL`, `PAYMENT_PUBLIC_KEY`, `PAYMENT_PRIVATE_KEY` and `PAYMENT_INTEGRITY_SECRET` in `backend/.env` with the sandbox values from the test brief. Do not commit that file.

```bash
npm install --prefix backend
npm install --prefix frontend
npm run dev:api
npm run dev:web
```

The shop is at [http://localhost:5173](http://localhost:5173). The API is at [http://localhost:3000](http://localhost:3000).

## Deploy

Published app: https://d2ltazvxeowdk3.cloudfront.net

The shop and the API share one HTTPS address. CloudFront serves the site from S3 and forwards `/api` and `/docs` to the API. Postgres runs on RDS. The API process is Node. The shapes are the free-tier ones: `t3.micro`, `db.t4g.micro`, and 20 GB. Create it in `us-east-2`, because the organization denies EC2 in `us-east-1`.

Public docs, once published: `https://<distribution>/docs`

## Tests

Jest, with an 80% threshold on statements, branches, functions and lines.

Backend:

|            |        |
| ---------- | ------ |
| Statements | 97.24% |
| Branches   | 87.77% |
| Functions  | 100%   |
| Lines      | 100%   |

Frontend:

|            |        |
| ---------- | ------ |
| Statements | 95.19% |
| Branches   | 88.34% |
| Functions  | 92%    |
| Lines      | 96.65% |

`npm test` runs both. Bootstrap files `main.ts` and `app.module.ts` are wiring and are outside the backend coverage set.

## Security

- Card data is tokenized by the payment provider and is not stored.
- `localStorage` keeps the step, the address and the transaction id. The snapshot has no card number and no CVC.
- SQL uses parameters.
- Helmet sets the API response headers. CloudFront adds the same headers on the shop.
- Request bodies are validated twice: at the HTTP boundary and again in the use case.
- Production terminates TLS at CloudFront. The API only accepts the header CloudFront adds, so the instance port is not a second front door.
- The database connection uses TLS when `DATABASE_SSL=true`.

## Layout

The interface is mobile first and uses flexbox and grid. Product art is inline SVG, so the first screen does not wait on image files. Inputs stay at 16px so mobile browsers do not zoom them. The summary is a backdrop: the back layer is the order, the front layer is the charge, and "Ver pedido" reveals the back layer without pushing the pay button off the screen.
