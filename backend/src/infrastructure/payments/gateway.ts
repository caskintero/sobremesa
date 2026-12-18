import { Injectable, Inject } from '@nestjs/common'
import { CardInput } from '../../domain/card'
import { provider } from '../../domain/errors'
import { err, ok, Result } from '../../domain/result'
import { CardToken, Charge, ChargeRequest, PaymentGateway, Policies } from '../../application/ports'
import { AppConfig, CONFIG } from '../config'
import { providerMessage } from './redact'

interface Payload {
  data?: Record<string, unknown>
}

@Injectable()
export class HttpPaymentGateway implements PaymentGateway {
  private readonly extra: string[]

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {
    const base = config.paymentBaseUrl.replace(/\/$/, '')
    this.extra = [base]
    try {
      this.extra.push(new URL(base).host)
    } catch {
      this.extra.push(base)
    }
  }

  private url(path: string): string {
    return `${this.config.paymentBaseUrl.replace(/\/$/, '')}${path}`
  }

  async getPolicies(): Promise<Result<Policies>> {
    const response = await this.send('/merchants/info', {
      headers: { 'x-merchant-public-key': this.config.paymentPublicKey },
    })
    if (!response.ok) return response.result
    const data = response.body?.data ?? {}
    const terms = data.presigned_acceptance as { acceptance_token?: string; permalink?: string } | undefined
    const personal = data.presigned_personal_data_auth as { acceptance_token?: string; permalink?: string } | undefined
    if (!terms?.acceptance_token || !terms.permalink || !personal?.acceptance_token || !personal.permalink) {
      return err(provider('The provider did not return the acceptance documents'))
    }
    return ok({
      termsToken: terms.acceptance_token,
      termsPermalink: terms.permalink,
      personalDataToken: personal.acceptance_token,
      personalDataPermalink: personal.permalink,
    })
  }

  async tokenizeCard(card: CardInput): Promise<Result<CardToken>> {
    const response = await this.send('/tokens/cards', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.paymentPublicKey}` },
      body: {
        number: card.number,
        cvc: card.cvc,
        exp_month: card.expMonth,
        exp_year: card.expYear,
        card_holder: card.cardHolder,
      },
    })
    if (!response.ok) return response.result
    const data = response.body?.data ?? {}
    const id = stringField(data.id)
    const lastFour = stringField(data.last_four)
    if (!id || !lastFour) return err(provider('The provider did not return the card token'))
    return ok({ id, brand: stringField(data.brand) ?? 'CARD', lastFour })
  }

  async createCharge(input: ChargeRequest): Promise<Result<Charge>> {
    const response = await this.send('/transactions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.paymentPrivateKey}` },
      body: {
        acceptance_token: input.acceptanceToken,
        accept_personal_auth: input.acceptPersonalAuth,
        amount_in_cents: input.amountInCents,
        currency: input.currency,
        customer_email: input.customerEmail,
        reference: input.reference,
        signature: input.signature,
        payment_method: {
          type: 'CARD',
          token: input.cardToken,
          installments: input.installments,
        },
      },
    })
    if (!response.ok) return response.result
    return this.chargeFrom(response.body)
  }

  async getCharge(id: string): Promise<Result<Charge>> {
    const response = await this.send(`/transactions/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${this.config.paymentPrivateKey}` },
    })
    if (!response.ok) return response.result
    return this.chargeFrom(response.body)
  }

  private chargeFrom(body: Payload | null): Result<Charge> {
    const data = body?.data ?? {}
    const id = stringField(data.id)
    const status = stringField(data.status)
    if (!id || !status) return err(provider('The provider did not return the payment status'))
    const statusMessage = stringField(data.status_message)
    return ok({ id, status, statusMessage })
  }

  private async send(
    path: string,
    init: { method?: string; headers?: Record<string, string>; body?: unknown },
  ): Promise<{ ok: true; body: Payload | null } | { ok: false; result: Result<never> }> {
    try {
      const response = await fetch(this.url(path), {
        method: init.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(20000),
      })
      const text = await response.text()
      const body = parseJson(text)
      if (!response.ok) {
        return { ok: false, result: err(provider(providerMessage(body, response.status, this.extra))) }
      }
      return { ok: true, body }
    } catch {
      return { ok: false, result: err(provider('Payment provider is unavailable')) }
    }
  }
}

function parseJson(text: string): Payload | null {
  if (!text) return null
  try {
    return JSON.parse(text) as Payload
  } catch {
    return null
  }
}

function stringField(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value
  if (typeof value === 'number') return String(value)
  return null
}
