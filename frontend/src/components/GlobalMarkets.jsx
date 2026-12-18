
import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Globe2,
  RefreshCw,
  TrendingUp,
  Clock3,
  BarChart3
} from 'lucide-react'

const CURRENCIES = [
  'USD', 'INR', 'EUR', 'GBP', 'JPY',
  'AUD', 'CAD', 'CHF', 'CNY'
]

export default function GlobalMarkets({
  fxData,
  fxLoading,
  fxError,
  onRefresh,
  CurrencyPanel
}) {
  const [amount, setAmount] = useState('1')
  const [from, setFrom] = useState('USD')
  const [to, setTo] = useState('INR')

  const rates = fxData?.rates || {}

  const conversion = useMemo(() => {
    const value = Number(amount)

    if (!Number.isFinite(value) || value < 0) return null

    if (from === to) return value

    // Convert through the currently selected API base currency.
    const base = fxData?.base
    if (!base) return null

    const fromRate = from === base ? 1 : rates[from]
    const toRate = to === base ? 1 : rates[to]

    if (
      fromRate == null ||
      toRate == null ||
      Number(fromRate) === 0
    ) {
      return null
    }

    return value / Number(fromRate) * Number(toRate)
  }, [amount, from, to, fxData, rates])

  const currencyRate = useMemo(() => {
    if (from === to) return 1

    const base = fxData?.base
    if (!base) return null

    const fromRate = from === base ? 1 : rates[from]
    const toRate = to === base ? 1 : rates[to]

    if (fromRate == null || toRate == null || !Number(fromRate)) {
      return null
    }

    return Number(toRate) / Number(fromRate)
  }, [from, to, fxData, rates])

  const format = value =>
    Number(value).toLocaleString('en-US', {
      maximumFractionDigits: 4
    })

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-accent">
          <Globe2 size={15} />
          International currency markets
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Global Markets
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Explore currency exchange reference rates and global market
          data coverage from connected sources.
        </p>
      </div>

      <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-xs leading-5 text-amber-200">
        Currency values are daily reference rates, not real-time
        executable trading prices. Stock-market data is not connected
        yet and is not estimated.
      </div>

      {/* Currency converter */}
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ArrowLeftRight size={19} className="text-accent" />
              <h2 className="font-semibold">Currency Converter</h2>
            </div>
            <p className="mt-1 text-xs text-muted">
              Convert using the latest available reference rates.
            </p>
          </div>

          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] text-emerald-300">
            REFERENCE DATA
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <div>
            <label className="mb-2 block text-xs text-muted">
              Amount and base currency
            </label>

            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                value={amount}
                onChange={event => setAmount(event.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-3 py-3 text-lg outline-none focus:border-accent"
                placeholder="Enter amount"
              />

              <select
                value={from}
                onChange={event => setFrom(event.target.value)}
                className="rounded-xl border border-line bg-ink px-3 py-3 text-sm"
              >
                {CURRENCIES.map(currency => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFrom(to)
              setTo(from)
            }}
            className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-line text-accent transition hover:bg-white/5"
            title="Swap currencies"
          >
            <ArrowLeftRight size={19} />
          </button>

          <div>
            <label className="mb-2 block text-xs text-muted">
              Convert to
            </label>

            <select
              value={to}
              onChange={event => setTo(event.target.value)}
              className="w-full rounded-xl border border-line bg-ink px-3 py-3 text-sm"
            >
              {CURRENCIES.map(currency => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-line bg-ink p-5">
          <p className="text-xs text-muted">Converted amount</p>

          <p className="mt-2 break-words text-3xl font-semibold text-emerald-300">
            {conversion == null
              ? 'Rate unavailable'
              : `${to} ${format(conversion)}`}
          </p>

          {currencyRate != null && (
            <p className="mt-2 text-xs text-muted">
              1 {from} = {format(currencyRate)} {to}
            </p>
          )}

          <p className="mt-3 text-[11px] text-muted">
            {fxData?.source || 'Exchange-rate provider'}
            {fxData?.date ? ` · Rate date: ${fxData.date}` : ''}
          </p>
        </div>
      </section>

      {/* Existing exchange-rate panel */}
      <CurrencyPanel />

      {/* Global market coverage */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-panel p-5">
          <Globe2 size={20} className="text-accent" />
          <h3 className="mt-4 font-semibold">Foreign Exchange</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            Daily currency reference rates from the connected
            Frankfurter data source.
          </p>
          <p className="mt-4 text-xs text-emerald-300">
            {fxData ? 'Connected data available' : 'Waiting for data'}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5">
          <TrendingUp size={20} className="text-accent" />
          <h3 className="mt-4 font-semibold">Equity Indices</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            Global indices such as S&P 500, NASDAQ, FTSE 100,
            NIFTY 50 and Nikkei 225.
          </p>
          <p className="mt-4 text-xs text-amber-300">
            Market-data provider not connected
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5">
          <BarChart3 size={20} className="text-accent" />
          <h3 className="mt-4 font-semibold">Commodities & Bonds</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            Gold, crude oil, government bond yields and other
            international market indicators.
          </p>
          <p className="mt-4 text-xs text-amber-300">
            Market-data provider not connected
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Market Data Coverage</h2>
            <p className="mt-1 text-xs text-muted">
              Provider connectivity and data transparency.
            </p>
          </div>

          <button
            onClick={onRefresh}
            disabled={fxLoading}
            className="rounded-xl border border-line px-4 py-2.5 text-sm transition hover:border-accent disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={`mr-2 inline ${fxLoading ? 'animate-spin' : ''}`}
            />
            Refresh rates
          </button>
        </div>

        {fxError && (
          <p className="mt-4 rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-200">
            {fxError}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-5 text-xs text-muted">
          <span className="flex items-center gap-2">
            <Clock3 size={14} />
            Rate date: {fxData?.date || 'Unavailable'}
          </span>
          <span>Source: {fxData?.source || 'Unavailable'}</span>
          <span>Market prices: Not connected</span>
        </div>
      </section>
    </div>
  )
}
