
import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import Assistant from './Assistant'
import DashboardCharts from './components/DashboardCharts'
import GlobalMarkets from './components/GlobalMarkets'
import {
  ResponsiveContainer,
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import {
  Activity, ArrowDownUp, Bell, Bot, BriefcaseBusiness,
  Globe2, LayoutDashboard, LineChart, Menu, Search,
  ShieldAlert, Sparkles, TrendingUp, WalletCards,
  ArrowLeft, RefreshCw, Wifi, WifiOff
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const NAV_ITEMS = [
  ['Overview', LayoutDashboard],
  ['Countries', Globe2],
  ['Investments', BriefcaseBusiness],
  ['International Trade', ArrowDownUp],
  ['Country Comparison', LineChart],
  ['Global Markets', TrendingUp],
  ['AI Assistant', Bot],
  ['Risk Analysis', ShieldAlert]
]

function EconomicCharts({ history = [] }) {
  const chartData = history
    .map(item => ({
      year: item.year,
      gdp: item.gdp_usd == null ? null : Number(item.gdp_usd) / 1e9,
      growth: item.gdp_growth_pct == null ? null : Number(item.gdp_growth_pct)
    }))
    .sort((a, b) => a.year - b.year)

  const hasGDP = chartData.some(item => item.gdp != null && Number.isFinite(item.gdp))
  const hasGrowth = chartData.some(item => item.growth != null && Number.isFinite(item.growth))

  if (!chartData.length || (!hasGDP && !hasGrowth)) {
    return (
      <section className="mt-5 rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-semibold">Economic Trends</h2>
        <p className="mt-3 text-sm text-muted">
          No historical GDP or GDP growth observations are available. Import verified source data to display these charts.
        </p>
      </section>
    )
  }

  const tooltipStyle = {
    background: '#101d2e',
    border: '1px solid #26364a',
    borderRadius: 10,
    color: '#fff'
  }

  return (
    <section className="mt-5 grid gap-5 xl:grid-cols-2">
      {hasGDP && (
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-semibold">GDP Trend</h2>
          <p className="mt-1 text-xs text-muted">Historical GDP · USD billions</p>
          <div className="mt-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsLineChart data={chartData}>
                <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={value => [
                    `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} billion USD`,
                    'GDP'
                  ]}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="gdp"
                  name="GDP"
                  stroke="#38bdf8"
                  strokeWidth={3}
                  connectNulls={false}
                  dot={{ r: 3 }}
                  activeDot={{ r: 6 }}
                />
              </RechartsLineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {hasGrowth && (
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-semibold">GDP Growth Trend</h2>
          <p className="mt-1 text-xs text-muted">Annual GDP growth · Percentage</p>
          <div className="mt-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsLineChart data={chartData}>
                <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  tickFormatter={value => `${value}%`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={value => [`${Number(value).toFixed(2)}%`, 'GDP Growth']}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="growth"
                  name="GDP Growth"
                  stroke="#34d399"
                  strokeWidth={3}
                  connectNulls={false}
                  dot={{ r: 3 }}
                  activeDot={{ r: 6 }}
                />
              </RechartsLineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  )
}

function StatCard({ label, value, note, icon: Icon }) {
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{label}</span>
        <Icon size={18} className="text-accent" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </div>
  )
}

function Heading({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-accent">
          <Activity size={14} />
          {eyebrow}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>
      </div>
      {action}
    </div>
  )
}

function Notice({ children, tone = 'amber' }) {
  const styles = tone === 'green'
    ? 'border-emerald-400/20 bg-emerald-400/5 text-emerald-200'
    : tone === 'red'
      ? 'border-red-400/20 bg-red-400/5 text-red-200'
      : 'border-amber-400/20 bg-amber-400/5 text-amber-200'

  return (
    <div className={`rounded-xl border px-4 py-3 text-xs leading-5 ${styles}`}>
      {children}
    </div>
  )
}

function DataTable({ columns, rows, emptyMessage = 'No source records have been loaded yet.' }) {
  if (!rows?.length) {
    return <p className="py-8 text-center text-sm text-muted">{emptyMessage}</p>
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[650px] text-left text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            {columns.map(column => (
              <th key={column.key} className="p-3 font-medium">{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.id ?? `${row.iso3 ?? row.reporter_iso3 ?? 'row'}-${row.year ?? index}-${index}`}
              className="border-b border-line/60"
            >
              {columns.map(column => (
                <td key={column.key} className="p-3">
                  {column.render ? column.render(row) : (row[column.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function App() {
  const [active, setActive] = useState('Overview')
  const [mobileOpen, setMobileOpen] = useState(false)

  const [countries, setCountries] = useState([])
  const [countriesLoading, setCountriesLoading] = useState(true)
  const [countriesError, setCountriesError] = useState('')
  const [countryQuery, setCountryQuery] = useState('')
  const [apiStatus, setApiStatus] = useState('Connecting')

  const [selectedCountry, setSelectedCountry] = useState(null)
  const [indicators, setIndicators] = useState(null)
  const [history, setHistory] = useState([])
  const [countryLoading, setCountryLoading] = useState(false)
  const [countryError, setCountryError] = useState('')
  const [countryIntelligence, setCountryIntelligence] = useState(null)
  const [intelligenceLoading, setIntelligenceLoading] = useState(false)

  const [overview, setOverview] = useState(null)
  const [overviewError, setOverviewError] = useState('')

  const [fxData, setFxData] = useState(null)
  const [fxBase, setFxBase] = useState('USD')
  const [fxLoading, setFxLoading] = useState(false)
  const [fxError, setFxError] = useState('')

  const [investmentRows, setInvestmentRows] = useState([])
  const [investmentLoading, setInvestmentLoading] = useState(false)
  const [investmentError, setInvestmentError] = useState('')
  const [investmentCountry, setInvestmentCountry] = useState('')
  const [investmentFlow, setInvestmentFlow] = useState('')

  const [tradeRows, setTradeRows] = useState([])
  const [tradeLoading, setTradeLoading] = useState(false)
  const [tradeError, setTradeError] = useState('')
  const [tradeCountry, setTradeCountry] = useState('')
  const [tradeFlow, setTradeFlow] = useState('')

  const [compareCodes, setCompareCodes] = useState(['IND', 'USA', 'CHN'])
  const [comparison, setComparison] = useState(null)
  const [comparisonLoading, setComparisonLoading] = useState(false)
  const [comparisonError, setComparisonError] = useState('')

  const [riskCountry, setRiskCountry] = useState('IND')
  const [riskData, setRiskData] = useState(null)
  const [riskLoading, setRiskLoading] = useState(false)
  const [riskError, setRiskError] = useState('')

  const getError = error =>
    error.response?.data?.detail || error.message || 'Request failed.'

  const number = (value, digits = 2) => {
    if (value === null || value === undefined || value === '') return '—'
    const parsed = Number(value)
    return Number.isFinite(parsed)
      ? parsed.toLocaleString('en-US', { maximumFractionDigits: digits })
      : '—'
  }

  const formatUsd = value => value == null ? '—' : `$${number(value, 0)}`

  const loadCountries = useCallback(async () => {
    setCountriesLoading(true)
    setCountriesError('')

    try {
      const response = await axios.get(`${API}/api/v1/countries`, { timeout: 20000 })
      setCountries(Array.isArray(response.data) ? response.data : [])
      setApiStatus('Connected')
    } catch (error) {
      setApiStatus('Offline')
      setCountriesError(getError(error))
    } finally {
      setCountriesLoading(false)
    }
  }, [])

  const loadOverview = useCallback(async () => {
    setOverviewError('')
    try {
      const response = await axios.get(`${API}/api/v1/dashboard/overview`)
      setOverview(response.data)
    } catch (error) {
      setOverview(null)
      setOverviewError(getError(error))
    }
  }, [])

  const loadFx = useCallback(async (base = fxBase) => {
    setFxLoading(true)
    setFxError('')

    try {
      const symbols = base === 'USD'
        ? 'INR,EUR,GBP,JPY,CHF,CAD,AUD,CNY'
        : 'USD,EUR,GBP,JPY,INR'

      const response = await axios.get(`${API}/api/v1/markets/fx`, {
        params: { base, symbols },
        timeout: 20000
      })

      setFxData(response.data)
    } catch (error) {
      setFxError(getError(error))
    } finally {
      setFxLoading(false)
    }
  }, [fxBase])

  const loadCountry = async iso3 => {
    setCountryLoading(true)
    setCountryError('')
    setSelectedCountry(null)
    setIndicators(null)
    setHistory([])
    setCountryIntelligence(null)
    setIntelligenceLoading(true)

    try {
      const profileResponse = await axios.get(`${API}/api/v1/countries/${iso3}`)
      setSelectedCountry(profileResponse.data)

      const results = await Promise.allSettled([
        axios.get(`${API}/api/v1/countries/${iso3}/indicators`),
        axios.get(`${API}/api/v1/countries/${iso3}/history`, {
          params: { start_year: 2015, end_year: 2025 }
        }),
        axios.get(`${API}/api/v1/country-intelligence/${iso3}`)
      ])

      if (results[0].status === 'fulfilled') {
        setIndicators(results[0].value.data)
      }

      if (results[1].status === 'fulfilled') {
        setHistory(results[1].value.data.history || [])
      }

      if (results[2].status === 'fulfilled') {
        setCountryIntelligence(results[2].value.data)
      } else {
        setCountryError(
          `Country profile loaded, but unified intelligence could not be retrieved: ${getError(results[2].reason)}`
        )
      }
    } catch (error) {
      setCountryError(getError(error))
    } finally {
      setCountryLoading(false)
      setIntelligenceLoading(false)
    }
  }

  const loadInvestments = useCallback(async () => {
    setInvestmentLoading(true)
    setInvestmentError('')

    try {
      const params = {}
      if (investmentCountry) params.iso3 = investmentCountry
      if (investmentFlow) params.flow = investmentFlow

      const response = await axios.get(`${API}/api/v1/investments`, { params })
      setInvestmentRows(response.data.items || [])
    } catch (error) {
      setInvestmentError(getError(error))
    } finally {
      setInvestmentLoading(false)
    }
  }, [investmentCountry, investmentFlow])

  const loadTrade = useCallback(async () => {
    setTradeLoading(true)
    setTradeError('')

    try {
      const params = {}
      if (tradeCountry) params.reporter_iso3 = tradeCountry
      if (tradeFlow) params.flow = tradeFlow

      const response = await axios.get(`${API}/api/v1/trade`, { params })
      setTradeRows(response.data.items || [])
    } catch (error) {
      setTradeError(getError(error))
    } finally {
      setTradeLoading(false)
    }
  }, [tradeCountry, tradeFlow])

  const loadComparison = useCallback(async () => {
    const codes = compareCodes.filter(Boolean)

    if (!codes.length) {
      setComparisonError('Select at least one country.')
      return
    }

    setComparisonLoading(true)
    setComparisonError('')

    try {
      const response = await axios.get(`${API}/api/v1/comparison`, {
        params: { countries: codes.join(',') }
      })
      setComparison(response.data)
    } catch (error) {
      setComparisonError(getError(error))
    } finally {
      setComparisonLoading(false)
    }
  }, [compareCodes])

  // Updated: calls the dedicated country risk analysis endpoint.
  const loadRisk = async () => {
    if (!riskCountry) {
      setRiskError('Select a country first.')
      return
    }

    setRiskLoading(true)
    setRiskError('')
    setRiskData(null)

    try {
      const response = await axios.get(
        `${API}/api/v1/risk-analysis/${riskCountry}`,
        { timeout: 30000 }
      )
      setRiskData(response.data)
    } catch (error) {
      setRiskError(getError(error))
    } finally {
      setRiskLoading(false)
    }
  }

  useEffect(() => {
    loadCountries()
    loadOverview()
    loadFx('USD')
  }, [loadCountries, loadOverview, loadFx])

  useEffect(() => {
    if (active === 'Investments') loadInvestments()
    if (active === 'International Trade') loadTrade()
    if (active === 'Country Comparison') loadComparison()
  }, [active, loadInvestments, loadTrade, loadComparison])

  const filteredCountries = useMemo(() => {
    const term = countryQuery.trim().toLowerCase()
    if (!term) return countries

    return countries.filter(country =>
      [country.name, country.iso3, country.region, country.currency]
        .some(value => String(value || '').toLowerCase().includes(term))
    )
  }, [countries, countryQuery])

  const navigate = page => {
    setActive(page)
    setMobileOpen(false)
    setSelectedCountry(null)
    setIndicators(null)
    setHistory([])
    setCountryIntelligence(null)
    setCountryError('')
    setCountryQuery('')
  }

  const fieldClass =
    'rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-white outline-none focus:border-accent'

  const buttonClass =
    'rounded-xl border border-line px-4 py-2.5 text-sm transition hover:border-accent disabled:opacity-50'

  const panelClass = 'rounded-2xl border border-line bg-panel'

  const countryOptions = countries.map(country => (
    <option key={country.iso3} value={country.iso3}>
      {country.name} ({country.iso3})
    </option>
  ))

  const CurrencyPanel = () => (
    <section className={`${panelClass} mt-5 p-5`}>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <WalletCards size={19} className="text-accent" />
            <h2 className="font-semibold">Global Currency Exchange</h2>
            <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
              REFERENCE RATES
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Latest available daily exchange reference rates
          </p>
        </div>

        <div className="flex gap-2">
          <select
            value={fxBase}
            onChange={event => {
              const base = event.target.value
              setFxBase(base)
              loadFx(base)
            }}
            className={fieldClass}
          >
            {['USD', 'EUR', 'GBP', 'INR', 'JPY'].map(currency => (
              <option key={currency} value={currency}>{currency}</option>
            ))}
          </select>

          <button
            onClick={() => loadFx(fxBase)}
            disabled={fxLoading}
            className={buttonClass}
          >
            <RefreshCw size={14} className={`mr-2 inline ${fxLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {fxLoading ? (
        <p className="py-10 text-center text-sm text-muted">Loading exchange rates...</p>
      ) : fxError ? (
        <Notice tone="red">{fxError}</Notice>
      ) : fxData ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(fxData.rates || {}).map(([currency, rate]) => (
              <div key={currency} className="rounded-xl border border-line bg-ink/70 p-4">
                <p className="text-xs text-muted">{fxData.base} / {currency}</p>
                <p className="mt-2 text-2xl font-semibold">{number(rate, 5)}</p>
                <p className="mt-2 text-xs text-emerald-300">
                  1 {fxData.base} = {currency} {number(rate, 5)}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-line pt-3 text-xs text-muted">
            Source: {fxData.source} · Rate date: {fxData.date}
          </div>

          <p className="mt-2 text-[11px] text-muted">
            Daily reference rates, not tick-by-tick live trading prices.
          </p>
        </>
      ) : null}
    </section>
  )

  const renderOverview = () => (
    <>
      <Heading
        eyebrow="Global financial intelligence"
        title="Overview"
        description="A unified view of country coverage, economic observations, investment records, trade records and currency markets."
        action={
          <button
            onClick={() => {
              loadOverview()
              loadCountries()
              loadFx(fxBase)
            }}
            className={buttonClass}
          >
            <RefreshCw size={14} className="mr-2 inline" />
            Refresh data
          </button>
        }
      />

      <Notice>
        DATA TRANSPARENCY · Dashboard figures represent database record counts.
        Global GDP, FDI and trade totals are not calculated until verified data is imported.
      </Notice>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Countries tracked"
          value={overview?.countries_tracked ?? countries.length}
          note="Country directory records"
          icon={Globe2}
        />
        <StatCard
          label="Economic observations"
          value={overview?.economic_observations ?? '—'}
          note="Imported source observations"
          icon={LineChart}
        />
        <StatCard
          label="Investment records"
          value={overview?.investment_records ?? '—'}
          note="Imported FDI records"
          icon={BriefcaseBusiness}
        />
        <StatCard
          label="Trade records"
          value={overview?.trade_records ?? '—'}
          note="Imported trade records"
          icon={ArrowDownUp}
        />
      </div>

      <CurrencyPanel />
      <DashboardCharts countries={countries} />

      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className={`${panelClass} p-5`}>
          <h2 className="font-semibold">Country directory</h2>
          <p className="mt-1 text-xs text-muted">Search and open country profiles</p>

          <div className="relative my-4">
            <Search size={16} className="absolute left-3 top-3 text-muted" />
            <input
              value={countryQuery}
              onChange={event => setCountryQuery(event.target.value)}
              placeholder="Search country or ISO code..."
              className={`${fieldClass} w-full pl-9`}
            />
          </div>

          <div className="space-y-2">
            {filteredCountries.slice(0, 6).map(country => (
              <button
                key={country.iso3}
                onClick={() => {
                  navigate('Countries')
                  loadCountry(country.iso3)
                }}
                className="flex w-full items-center justify-between rounded-lg bg-ink/70 px-3 py-3 text-left hover:bg-white/[.06]"
              >
                <span>
                  <span className="block text-sm font-medium">{country.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {country.region} · {country.iso3}
                  </span>
                </span>
                <span className="rounded-md border border-line px-2 py-1 text-xs text-muted">
                  {country.currency || '—'}
                </span>
              </button>
            ))}

            {countriesLoading && <p className="py-5 text-center text-sm text-muted">Loading countries...</p>}
            {!countriesLoading && filteredCountries.length === 0 && <p className="py-5 text-center text-sm text-muted">No countries found.</p>}
          </div>

          <button onClick={() => navigate('Countries')} className="mt-4 text-xs text-accent hover:underline">
            Open full country directory →
          </button>
        </div>

        <div className={`${panelClass} p-5`}>
          <h2 className="font-semibold">Data coverage</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            WORLDVEST stores economic observations, investment records and trade records
            separately from the country directory. Imported records include source and reporting period.
          </p>
          <div className="mt-4 space-y-2 text-xs text-muted">
            <p className="rounded-lg bg-ink/70 p-3">Database status: {overview?.data_status || 'Checking...'}</p>
            <p className="rounded-lg bg-ink/70 p-3">FX source: Frankfurter daily reference rates.</p>
            <p className="rounded-lg bg-ink/70 p-3">Missing data is not replaced with estimates.</p>
          </div>
        </div>
      </section>

      {overviewError && <Notice tone="red">{overviewError}</Notice>}
    </>
  )

  const renderCountries = () => (
    <>
      {selectedCountry ? (
        <>
          <button
            onClick={() => {
              setSelectedCountry(null)
              setIndicators(null)
              setHistory([])
              setCountryIntelligence(null)
            }}
            className="mb-6 flex items-center gap-2 text-sm text-accent"
          >
            <ArrowLeft size={17} /> Back to Countries
          </button>

          <Heading
            eyebrow="Country intelligence profile"
            title={selectedCountry.name}
            description={`${selectedCountry.region || 'Region unavailable'} · ${selectedCountry.iso3} · ${selectedCountry.currency || 'Currency unavailable'}`}
          />

          {selectedCountry.is_demo && (
            <Notice>
              DEMO DIRECTORY RECORD · The legacy numeric fields are placeholders,
              not verified economic statistics.
            </Notice>
          )}

          {countryLoading && <p className="py-5 text-sm text-muted">Loading country data...</p>}
          {countryError && <Notice tone="red">{countryError}</Notice>}

          {intelligenceLoading && (
            <p className="py-5 text-sm text-muted">Loading unified country intelligence...</p>
          )}

          {countryIntelligence && (
            <>
              <section className={`${panelClass} mt-5 p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">Unified Country Intelligence</h2>
                    <p className="mt-1 text-xs text-muted">
                      Combined economic, trade and investment information
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
                    {countryIntelligence.coverage?.economic_indicators_loaded ?? 0} / {countryIntelligence.coverage?.economic_indicators_available ?? 8} indicators loaded
                  </span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {Object.entries(countryIntelligence.economic_indicators || {}).map(([key, item]) => (
                    <div key={key} className="rounded-xl border border-line bg-ink p-4">
                      <p className="text-xs capitalize text-muted">
                        {item.label || key.replaceAll('_', ' ')}
                      </p>
                      <p className="mt-2 text-lg font-semibold">
                        {item.value == null ? '—' : number(item.value)}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {item.unit || 'No unit'} · {item.year || 'No year'}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {item.source || 'No source loaded'}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 grid gap-5 xl:grid-cols-2">
                <div className={`${panelClass} p-5`}>
                  <h2 className="font-semibold">Trade Intelligence</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-ink p-4">
                      <p className="text-xs text-muted">Exports</p>
                      <p className="mt-2 text-xl font-semibold">
                        {formatUsd(countryIntelligence.trade_intelligence?.exports_usd)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-ink p-4">
                      <p className="text-xs text-muted">Imports</p>
                      <p className="mt-2 text-xl font-semibold">
                        {formatUsd(countryIntelligence.trade_intelligence?.imports_usd)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-ink p-4 sm:col-span-2">
                      <p className="text-xs text-muted">Trade balance</p>
                      <p className="mt-2 text-xl font-semibold">
                        {formatUsd(countryIntelligence.trade_intelligence?.trade_balance_usd)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-muted">
                    Records: {countryIntelligence.trade_intelligence?.records_available ?? 0} · Status: {countryIntelligence.trade_intelligence?.status || 'UNKNOWN'}
                  </p>
                </div>

                <div className={`${panelClass} p-5`}>
                  <h2 className="font-semibold">Investment Intelligence</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-ink p-4">
                      <p className="text-xs text-muted">FDI inflows</p>
                      <p className="mt-2 text-xl font-semibold">
                        {formatUsd(countryIntelligence.investment_intelligence?.inflows_usd)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-ink p-4">
                      <p className="text-xs text-muted">FDI outflows</p>
                      <p className="mt-2 text-xl font-semibold">
                        {formatUsd(countryIntelligence.investment_intelligence?.outflows_usd)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-muted">
                    Records: {countryIntelligence.investment_intelligence?.records_available ?? 0} · Status: {countryIntelligence.investment_intelligence?.status || 'UNKNOWN'}
                  </p>
                </div>
              </section>

              <div className="mt-5">
                <Notice>
                  {countryIntelligence.data_notice}
                </Notice>
              </div>
            </>
          )}

          {indicators && (
            <div className={`${panelClass} mt-5 p-5`}>
              <h2 className="font-semibold">Latest stored economic observations</h2>
              <p className="mt-1 text-xs text-muted">
                Values appear only when source observations have been imported.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Object.entries(indicators.indicators || {}).map(([key, item]) => (
                  <div key={key} className="rounded-xl border border-line bg-ink p-4">
                    <p className="text-xs text-muted">{item.label}</p>
                    <p className="mt-2 text-lg font-semibold">{number(item.value)}</p>
                    <p className="mt-1 text-xs text-muted">{item.unit} · {item.year || 'No year'}</p>
                    <p className="mt-1 text-[10px] text-muted">{item.source || 'No source loaded'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <EconomicCharts history={history} />

          <div className={`${panelClass} mt-5 p-5`}>
            <h2 className="font-semibold">Historical GDP and growth</h2>
            <p className="mt-1 text-xs text-muted">Stored source observations, 2015–2025</p>
            <DataTable
              rows={history}
              columns={[
                { key: 'year', label: 'Year' },
                { key: 'gdp_usd', label: 'GDP (USD)', render: row => formatUsd(row.gdp_usd) },
                {
                  key: 'gdp_growth_pct',
                  label: 'GDP growth',
                  render: row => row.gdp_growth_pct == null ? '—' : `${number(row.gdp_growth_pct)}%`
                }
              ]}
            />
          </div>
        </>
      ) : (
        <>
          <Heading
            eyebrow="Global country intelligence"
            title="Countries"
            description="Explore country profiles and available economic observations."
          />

          <div className={`${panelClass} p-5`}>
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-semibold">Country directory</h2>
                <p className="mt-1 text-xs text-muted">{countries.length} records available</p>
              </div>

              <input
                value={countryQuery}
                onChange={event => setCountryQuery(event.target.value)}
                placeholder="Search country or ISO code..."
                className={`${fieldClass} sm:w-80`}
              />
            </div>

            {countriesLoading ? (
              <p className="py-10 text-center text-sm text-muted">Loading countries...</p>
            ) : countriesError ? (
              <Notice tone="red">{countriesError}</Notice>
            ) : (
              <DataTable
                rows={filteredCountries}
                emptyMessage="No countries match your search."
                columns={[
                  {
                    key: 'name',
                    label: 'Country',
                    render: row => (
                      <button onClick={() => loadCountry(row.iso3)} className="font-medium text-accent hover:underline">
                        {row.name}
                      </button>
                    )
                  },
                  { key: 'iso3', label: 'ISO3' },
                  { key: 'region', label: 'Region' },
                  { key: 'currency', label: 'Currency' },
                  {
                    key: 'is_demo',
                    label: 'Record type',
                    render: row => row.is_demo ? 'Demo directory' : 'Standard'
                  }
                ]}
              />
            )}
          </div>
        </>
      )}
    </>
  )

  const renderInvestments = () => (
    <>
      <Heading
        eyebrow="Capital flows"
        title="Investment Analytics"
        description="Review imported foreign direct investment records by country and flow direction."
      />

      <Notice>
        Only source records stored in the database are displayed. No FDI figures are generated or estimated.
      </Notice>

      <div className={`${panelClass} mt-5 p-5`}>
        <div className="flex flex-wrap gap-3">
          <select
            className={fieldClass}
            value={investmentCountry}
            onChange={event => setInvestmentCountry(event.target.value)}
          >
            <option value="">All countries</option>
            {countryOptions}
          </select>

          <select
            className={fieldClass}
            value={investmentFlow}
            onChange={event => setInvestmentFlow(event.target.value)}
          >
            <option value="">All flows</option>
            <option value="inflow">Inflow</option>
            <option value="outflow">Outflow</option>
          </select>

          <button className={buttonClass} onClick={loadInvestments} disabled={investmentLoading}>
            <RefreshCw size={14} className="mr-2 inline" />Apply filters
          </button>
        </div>

        <p className="my-5 text-sm">Records: <b>{investmentRows.length}</b></p>
        {investmentError && <Notice tone="red">{investmentError}</Notice>}
        {investmentLoading ? (
          <p className="py-8 text-center text-sm text-muted">Loading investments...</p>
        ) : (
          <DataTable
            rows={investmentRows}
            columns={[
              { key: 'iso3', label: 'Country' },
              { key: 'year', label: 'Year' },
              { key: 'flow', label: 'Flow' },
              { key: 'value_usd', label: 'Value (USD)', render: row => formatUsd(row.value_usd) },
              { key: 'sector', label: 'Sector' },
              { key: 'source', label: 'Source' }
            ]}
          />
        )}
      </div>

      <p className="mt-3 text-xs text-muted">
        Import endpoint: POST /api/v1/investments. Import verified records with source attribution.
      </p>
    </>
  )

  const renderTrade = () => (
    <>
      <Heading
        eyebrow="Cross-border commerce"
        title="International Trade"
        description="Inspect stored imports, exports, reporter countries, partners and commodity records."
      />

      <Notice>
        Trade records appear after verified source data has been imported. Empty results mean data has not yet been loaded.
      </Notice>

      <div className={`${panelClass} mt-5 p-5`}>
        <div className="flex flex-wrap gap-3">
          <select
            className={fieldClass}
            value={tradeCountry}
            onChange={event => setTradeCountry(event.target.value)}
          >
            <option value="">All reporters</option>
            {countryOptions}
          </select>

          <select
            className={fieldClass}
            value={tradeFlow}
            onChange={event => setTradeFlow(event.target.value)}
          >
            <option value="">Imports and exports</option>
            <option value="import">Imports</option>
            <option value="export">Exports</option>
          </select>

          <button className={buttonClass} onClick={loadTrade} disabled={tradeLoading}>
            <RefreshCw size={14} className="mr-2 inline" />Apply filters
          </button>
        </div>

        <p className="my-5 text-sm">Records: <b>{tradeRows.length}</b></p>
        {tradeError && <Notice tone="red">{tradeError}</Notice>}
        {tradeLoading ? (
          <p className="py-8 text-center text-sm text-muted">Loading trade records...</p>
        ) : (
          <DataTable
            rows={tradeRows}
            columns={[
              { key: 'reporter_iso3', label: 'Reporter' },
              { key: 'partner_iso3', label: 'Partner' },
              { key: 'year', label: 'Year' },
              { key: 'flow', label: 'Flow' },
              { key: 'commodity', label: 'Commodity' },
              { key: 'value_usd', label: 'Value (USD)', render: row => formatUsd(row.value_usd) },
              { key: 'source', label: 'Source' }
            ]}
          />
        )}
      </div>

      <p className="mt-3 text-xs text-muted">
        Import endpoint: POST /api/v1/trade. Import verified source records only.
      </p>
    </>
  )

  const renderComparison = () => (
    <>
      <Heading
        eyebrow="Comparative economics"
        title="Country Comparison"
        description="Compare the latest stored economic observations across selected countries."
      />

      <div className={`${panelClass} p-5`}>
        <p className="mb-3 text-sm font-medium">Select countries (up to 10)</p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {countries.map(country => (
            <label key={country.iso3} className="flex items-center gap-2 rounded-lg border border-line bg-ink/60 p-3 text-sm">
              <input
                type="checkbox"
                checked={compareCodes.includes(country.iso3)}
                disabled={!compareCodes.includes(country.iso3) && compareCodes.length >= 10}
                onChange={event => setCompareCodes(previous =>
                  event.target.checked
                    ? [...previous, country.iso3]
                    : previous.filter(code => code !== country.iso3)
                )}
              />
              {country.name} <span className="text-xs text-muted">({country.iso3})</span>
            </label>
          ))}
        </div>

        <button
          className={`${buttonClass} mt-4`}
          onClick={loadComparison}
          disabled={comparisonLoading}
        >
          <LineChart size={14} className="mr-2 inline" />Compare countries
        </button>

        {comparisonError && <Notice tone="red">{comparisonError}</Notice>}

        {comparisonLoading ? (
          <p className="py-8 text-center text-sm text-muted">Comparing countries...</p>
        ) : comparison && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="p-3">Indicator</th>
                  {comparison.countries.map(country => (
                    <th key={country.iso3} className="p-3">{country.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries({
                  gdp_usd: 'GDP (current USD)',
                  gdp_per_capita: 'GDP per capita',
                  gdp_growth: 'GDP growth (%)',
                  inflation: 'Inflation (%)',
                  population: 'Population',
                  fdi_usd: 'FDI net inflows',
                  exports_usd: 'Exports',
                  imports_usd: 'Imports'
                }).map(([key, label]) => (
                  <tr key={key} className="border-b border-line/60">
                    <td className="p-3 font-medium">{label}</td>
                    {comparison.countries.map(country => {
                      const item = country.indicators?.[key]
                      return (
                        <td key={country.iso3} className="p-3">
                          {item?.value == null ? '—' : `${number(item.value)} (${item.year})`}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted">
              Data status: {comparison.data_status}. A dash means no stored observation is available.
            </p>
          </div>
        )}
      </div>
    </>
  )

  const renderMarkets = () => (
    <GlobalMarkets
      fxData={fxData}
      fxLoading={fxLoading}
      fxError={fxError}
      onRefresh={() => loadFx(fxBase)}
      CurrencyPanel={CurrencyPanel}
    />
  )

  // Updated Risk Analysis dashboard connected to risk_analytics.py.
  const renderRisk = () => {
    const assessment = riskData?.risk_assessment
    const indicators = riskData?.indicators || []
    const investment = riskData?.investment_information
    const trade = riskData?.trade_information

    const statusColor = {
      low: 'text-emerald-300',
      moderate: 'text-amber-300',
      high: 'text-red-300',
      insufficient_data: 'text-muted'
    }

    return (
      <>
        <Heading
          eyebrow="Economic monitoring"
          title="Risk Analysis"
          description="Country risk screening using stored economic observations and transparent scoring rules."
        />

        <Notice>
          Educational screening only. This is not a validated credit rating or investment recommendation.
          The score uses GDP growth, inflation and GDP per capita; FDI and trade are displayed as supporting information.
        </Notice>

        <div className={`${panelClass} mt-5 p-5`}>
          <div className="flex flex-wrap items-center gap-3">
            <select
              className={fieldClass}
              value={riskCountry}
              onChange={event => {
                setRiskCountry(event.target.value)
                setRiskData(null)
                setRiskError('')
              }}
            >
              {countryOptions}
            </select>

            <button className={buttonClass} onClick={loadRisk} disabled={riskLoading}>
              <ShieldAlert size={14} className="mr-2 inline" />
              {riskLoading ? 'Analyzing...' : 'Analyze country'}
            </button>
          </div>

          {riskError && <div className="mt-4"><Notice tone="red">{riskError}</Notice></div>}

          {riskLoading && (
            <p className="py-8 text-center text-sm text-muted">
              Analyzing stored country indicators...
            </p>
          )}

          {riskData && assessment && (
            <>
              <div className="mt-5 rounded-xl border border-line bg-ink/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted">Country risk screening</p>
                    <h2 className="mt-1 text-lg font-semibold">
                      {riskData.country?.name || riskCountry}
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      {riskData.country?.region || 'Region unavailable'} · {riskData.country?.iso3 || riskCountry}
                    </p>
                  </div>
                  <span className={`rounded-full border border-line px-3 py-1.5 text-sm font-semibold ${statusColor[assessment.status] || 'text-muted'}`}>
                    {assessment.label || 'Insufficient Data'}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-line bg-panel p-3">
                    <p className="text-xs text-muted">Risk score</p>
                    <p className="mt-2 text-xl font-semibold">
                      {assessment.score == null
                        ? '—'
                        : `${assessment.score} / ${assessment.maximum_score}`}
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-panel p-3">
                    <p className="text-xs text-muted">Indicators scored</p>
                    <p className="mt-2 text-xl font-semibold">
                      {assessment.indicators_scored} / 3
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-panel p-3">
                    <p className="text-xs text-muted">Indicators missing</p>
                    <p className="mt-2 text-xl font-semibold">
                      {assessment.indicators_missing}
                    </p>
                  </div>
                </div>
              </div>

              <section className="mt-5">
                <h2 className="font-semibold">Economic Risk Indicators</h2>
                <p className="mt-1 text-xs text-muted">
                  Each indicator includes its own threshold result and source year.
                </p>

                <div className="mt-3 grid gap-3 lg:grid-cols-3">
                  {indicators.map(item => (
                    <div key={item.indicator} className="rounded-xl border border-line bg-ink/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium capitalize">
                          {item.indicator.replaceAll('_', ' ')}
                        </p>
                        <span className={`text-[10px] font-semibold ${statusColor[item.status] || 'text-muted'}`}>
                          {item.status.replaceAll('_', ' ').toUpperCase()}
                        </span>
                      </div>

                      <p className="mt-3 text-xl font-semibold">
                        {item.value == null
                          ? '—'
                          : `${number(item.value)}${item.unit === 'Percent' ? '%' : ''}`}
                      </p>

                      <p className="mt-1 text-xs text-muted">
                        {item.year ? `Reporting year: ${item.year}` : 'No reporting year available'}
                      </p>

                      <p className="mt-3 text-xs leading-5 text-muted">
                        {item.explanation}
                      </p>

                      {item.source && (
                        <p className="mt-2 text-[10px] text-muted">
                          Source: {item.source}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-line bg-ink/70 p-4">
                  <h3 className="font-semibold">Investment Information</h3>
                  {investment ? (
                    <div className="mt-3 space-y-2 text-sm text-muted">
                      <p>Reporting year: {investment.year}</p>
                      <p>FDI inflows: {formatUsd(investment.inflows_usd)}</p>
                      <p>FDI outflows: {formatUsd(investment.outflows_usd)}</p>
                      <p>Records: {investment.records}</p>
                      <p className="pt-1 text-xs">
                        Informational only; not included in the risk score.
                      </p>
                      <p className="text-xs">Source: {(investment.source || []).join(', ') || 'Unavailable'}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-muted">No investment records available.</p>
                  )}
                </div>

                <div className="rounded-xl border border-line bg-ink/70 p-4">
                  <h3 className="font-semibold">Trade Information</h3>
                  {trade ? (
                    <div className="mt-3 space-y-2 text-sm text-muted">
                      <p>Reporting year: {trade.year}</p>
                      <p>Exports: {formatUsd(trade.exports_usd)}</p>
                      <p>Imports: {formatUsd(trade.imports_usd)}</p>
                      <p>Trade balance: {formatUsd(trade.trade_balance_usd)}</p>
                      <p>Records: {trade.records}</p>
                      <p className="pt-1 text-xs">{trade.coverage_note}</p>
                      <p className="text-xs">Source: {(trade.source || []).join(', ') || 'Unavailable'}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-muted">No trade records available.</p>
                  )}
                </div>
              </section>

              <div className="mt-5">
                <Notice>
                  {assessment.methodology}
                  {' '}This screening uses {assessment.indicators_scored} of 3 economic indicators.
                  Missing indicators: {assessment.indicators_missing}.
                </Notice>
              </div>
            </>
          )}

          {!riskData && !riskLoading && !riskError && (
            <p className="py-8 text-center text-sm text-muted">
              Select a country and click Analyze country to load its risk assessment.
            </p>
          )}
        </div>
      </>
    )
  }

  const renderAssistant = () => <Assistant />

  const renderActive = () => {
    switch (active) {
      case 'Overview': return renderOverview()
      case 'Countries': return renderCountries()
      case 'Investments': return renderInvestments()
      case 'International Trade': return renderTrade()
      case 'Country Comparison': return renderComparison()
      case 'Global Markets': return renderMarkets()
      case 'AI Assistant': return renderAssistant()
      case 'Risk Analysis': return renderRisk()
      default: return renderOverview()
    }
  }

  return (
    <div className="min-h-screen bg-ink text-white">
      {mobileOpen && (
        <button
          className="fixed inset-0 z-20 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-line bg-[#0b1524] p-5 transition-transform lg:translate-x-0`}>
        <div className="flex items-center gap-3 pb-8">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-ink">
            <Globe2 />
          </div>
          <div>
            <div className="font-bold tracking-[.18em]">WORLDVEST</div>
            <div className="text-xs text-muted">Global Intelligence</div>
          </div>
        </div>

        <div className="mb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-muted">
          Workspace
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(([label, Icon]) => (
            <button
              key={label}
              onClick={() => navigate(label)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ${
                active === label
                  ? 'bg-[#19304a] text-white'
                  : 'text-muted hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <div className="mt-auto rounded-xl border border-line bg-panel p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Sparkles size={16} className="text-accent" />
            Research workspace
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            Explore sourced economic records, capital flows, trade and currency reference data.
          </p>
        </div>
      </aside>

      <main className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-line bg-ink/90 px-5 backdrop-blur-xl md:px-8">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
              <Menu />
            </button>
            <div className="text-sm text-muted">
              Workspace / <span className="text-white">{selectedCountry?.name || active}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className={`hidden items-center gap-2 rounded-full px-3 py-1 text-xs sm:flex ${
              apiStatus === 'Connected'
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'bg-amber-500/10 text-amber-300'
            }`}>
              {apiStatus === 'Connected' ? <Wifi size={13} /> : <WifiOff size={13} />}
              {apiStatus}
            </span>
            <Bell size={18} className="text-muted" />
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#1b3857] text-xs font-semibold">
              WV
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] p-5 md:p-8">
          {renderActive()}

          <footer className="mt-8 border-t border-line py-5 text-xs text-muted">
            WORLDVEST · Global Investment & Trade Intelligence
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
