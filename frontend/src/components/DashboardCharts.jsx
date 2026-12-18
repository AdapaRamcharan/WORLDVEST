
import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import { RefreshCw, BarChart3, Globe2, PieChart as PieIcon } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const COLORS = ['#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185', '#60a5fa']
const tooltipStyle = {
  background: '#101d2e',
  border: '1px solid #26364a',
  borderRadius: 10,
  color: '#fff'
}

function Panel({ title, subtitle, children }) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-xs text-muted">{subtitle}</p>
      </div>
      {children}
    </section>
  )
}

function EmptyState({ message }) {
  return (
    <div className="grid h-64 place-items-center rounded-xl border border-dashed border-line px-5 text-center text-sm text-muted">
      {message}
    </div>
  )
}

function DashboardCharts({ countries = [] }) {
  const [selectedCountry, setSelectedCountry] = useState('IND')
  const [investmentRows, setInvestmentRows] = useState([])
  const [tradeRows, setTradeRows] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState([])

  const loadCharts = useCallback(async () => {
    setLoading(true)
    setErrors([])

    const results = await Promise.allSettled([
      axios.get(`${API}/api/v1/investments`),
      axios.get(`${API}/api/v1/trade`, {
        params: { reporter_iso3: selectedCountry }
      }),
      axios.get(`${API}/api/v1/countries/${selectedCountry}/history`, {
        params: { start_year: 2015, end_year: 2025 }
      })
    ])

    const messages = []

    if (results[0].status === 'fulfilled') {
      setInvestmentRows(results[0].value.data.items || [])
    } else {
      setInvestmentRows([])
      messages.push('Investment records could not be loaded.')
    }

    if (results[1].status === 'fulfilled') {
      setTradeRows(results[1].value.data.items || [])
    } else {
      setTradeRows([])
      messages.push('Trade records could not be loaded.')
    }

    if (results[2].status === 'fulfilled') {
      setHistory(results[2].value.data.history || [])
    } else {
      setHistory([])
      messages.push('Economic history could not be loaded.')
    }

    setErrors(messages)
    setLoading(false)
  }, [selectedCountry])

  useEffect(() => {
    loadCharts()
  }, [loadCharts])

  const investmentFlowData = useMemo(() => {
    const totals = {}

    investmentRows.forEach(row => {
      const flow = String(row.flow || 'unknown').toLowerCase()
      const value = Number(row.value_usd)

      if (!Number.isFinite(value)) return
      totals[flow] = (totals[flow] || 0) + value
    })

    return Object.entries(totals).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value
    }))
  }, [investmentRows])

  const regionData = useMemo(() => {
    const totals = {}

    countries.forEach(country => {
      const region = country.region || 'Unspecified'
      totals[region] = (totals[region] || 0) + 1
    })

    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [countries])

  const tradeTrendData = useMemo(() => {
    const totals = {}

    tradeRows.forEach(row => {
      const year = Number(row.year)
      const value = Number(row.value_usd)
      const flow = String(row.flow || '').toLowerCase()

      if (!Number.isFinite(year) || !Number.isFinite(value)) return

      if (!totals[year]) {
        totals[year] = { year, exports: 0, imports: 0 }
      }

      if (flow === 'export' || flow === 'exports') {
        totals[year].exports += value
      }

      if (flow === 'import' || flow === 'imports') {
        totals[year].imports += value
      }
    })

    return Object.values(totals).sort((a, b) => a.year - b.year)
  }, [tradeRows])

  const economicData = useMemo(() => {
    return history
      .map(row => ({
        year: row.year,
        gdp: row.gdp_usd == null ? null : Number(row.gdp_usd) / 1e9,
        growth: row.gdp_growth_pct == null ? null : Number(row.gdp_growth_pct)
      }))
      .sort((a, b) => a.year - b.year)
  }, [history])

  const countryName =
    countries.find(country => country.iso3 === selectedCountry)?.name || selectedCountry

  return (
    <section className="mt-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 size={19} className="text-accent" />
            <h2 className="text-xl font-semibold">Market & Economic Analytics</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Visual analysis of available WORLDVEST database records
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={selectedCountry}
            onChange={event => setSelectedCountry(event.target.value)}
            className="rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-white"
          >
            {countries.length === 0 && (
              <option value="IND">India (IND)</option>
            )}
            {countries.map(country => (
              <option key={country.iso3} value={country.iso3}>
                {country.name} ({country.iso3})
              </option>
            ))}
          </select>

          <button
            onClick={loadCharts}
            disabled={loading}
            className="rounded-xl border border-line px-4 py-2 text-sm hover:border-accent disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={`mr-2 inline ${loading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-200">
          {errors.map(error => <p key={error}>{error}</p>)}
        </div>
      )}

      {loading && (
        <p className="py-3 text-center text-sm text-muted">
          Updating dashboard charts...
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title={`${countryName} · GDP Trend`}
          subtitle="Historical GDP · USD billions"
        >
          {economicData.some(row => row.gdp != null && Number.isFinite(row.gdp)) ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={economicData}>
                  <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                  <XAxis dataKey="year" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" />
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
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No GDP history is available for this country." />
          )}
        </Panel>

        <Panel
          title={`${countryName} · GDP Growth`}
          subtitle="Annual GDP growth · Percentage"
        >
          {economicData.some(row => row.growth != null && Number.isFinite(row.growth)) ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={economicData}>
                  <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                  <XAxis dataKey="year" stroke="#94a3b8" />
                  <YAxis
                    stroke="#94a3b8"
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
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No GDP growth observations are available." />
          )}
        </Panel>

        <Panel
          title="Investment Flow Distribution"
          subtitle="Stored investment records · USD"
        >
          {investmentFlowData.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={investmentFlowData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    label={({ name }) => name}
                  >
                    {investmentFlowData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={value => [
                      `$${Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
                      'Value'
                    ]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No investment records are available for the distribution chart." />
          )}
        </Panel>

        <Panel
          title="Country Directory by Region"
          subtitle="Number of country directory records, not economic weight"
        >
          {regionData.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={regionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {regionData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No country directory records are available." />
          )}
        </Panel>
      </div>

      <Panel
        title={`${countryName} · International Trade`}
        subtitle="Stored annual imports and exports · USD"
      >
        {tradeTrendData.length > 0 ? (
          <>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tradeTrendData}>
                  <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                  <XAxis dataKey="year" stroke="#94a3b8" />
                  <YAxis
                    stroke="#94a3b8"
                    tickFormatter={value => `${(value / 1e9).toFixed(0)}B`}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={value => [
                      `$${Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
                      'Value'
                    ]}
                  />
                  <Legend />
                  <Bar dataKey="exports" name="Exports" fill="#38bdf8" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="imports" name="Imports" fill="#a78bfa" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <p className="mt-3 text-xs text-amber-200">
              Coverage warning: this chart includes only the trade records currently stored in WORLDVEST.
              It must not be interpreted as complete national trade coverage.
            </p>
          </>
        ) : (
          <EmptyState message="No trade history is available for this country." />
        )}
      </Panel>

      <div className="flex items-center gap-2 text-xs text-muted">
        <Globe2 size={14} />
        <span>
          All charts reflect available database records. Missing observations are not estimated.
        </span>
      </div>
    </section>
  )
}

export default DashboardCharts
