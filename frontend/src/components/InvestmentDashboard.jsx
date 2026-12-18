
import { useEffect, useState } from 'react'
import axios from 'axios'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Globe2,
  Database
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const panel = 'rounded-2xl border border-line bg-panel p-5'
const field = 'rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-white outline-none focus:border-accent'
const button = 'rounded-xl border border-line px-4 py-2.5 text-sm hover:border-accent disabled:opacity-50'

function money(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 2
  }).format(Number(value))
}

function errorMessage(error) {
  return error.response?.data?.detail || error.message || 'Request failed.'
}

function Metric({ title, value, note, icon: Icon }) {
  return (
    <div className={panel}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{title}</p>
        <Icon size={19} className="text-accent" />
      </div>
      <p className="mt-3 text-2xl font-semibold">{money(value)}</p>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </div>
  )
}

function EmptyState({ children }) {
  return (
    <div className="py-12 text-center text-sm text-muted">
      {children}
    </div>
  )
}

export default function InvestmentDashboard({ countries = [] }) {
  const [country, setCountry] = useState('IND')
  const [flow, setFlow] = useState('inflow')
  const [startYear, setStartYear] = useState(2010)
  const [endYear, setEndYear] = useState(2025)

  const [summary, setSummary] = useState(null)
  const [history, setHistory] = useState([])
  const [sectors, setSectors] = useState([])
  const [comparison, setComparison] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [compareCodes, setCompareCodes] = useState(['IND', 'USA', 'CHN'])
  const [compareFlow, setCompareFlow] = useState('inflow')

  async function loadDashboard() {
    if (!country) return

    if (Number(startYear) > Number(endYear)) {
      setError('Start year cannot be greater than end year.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const [summaryResponse, historyResponse, sectorResponse] =
        await Promise.all([
          axios.get(
            `${API}/api/v1/investment-intelligence/${country}/summary`,
            {
              params: {
                start_year: startYear,
                end_year: endYear
              }
            }
          ),
          axios.get(
            `${API}/api/v1/investment-intelligence/${country}/history`,
            {
              params: {
                start_year: startYear,
                end_year: endYear,
                flow
              }
            }
          ),
          axios.get(
            `${API}/api/v1/investment-intelligence/${country}/sectors`,
            {
              params: { flow }
            }
          )
        ])

      setSummary(summaryResponse.data)
      setHistory(historyResponse.data.history || [])
      setSectors(sectorResponse.data.sectors || [])
    } catch (err) {
      setError(errorMessage(err))
      setSummary(null)
      setHistory([])
      setSectors([])
    } finally {
      setLoading(false)
    }
  }

  async function loadComparison() {
    if (!compareCodes.length) return

    try {
      const response = await axios.get(
        `${API}/api/v1/investment-intelligence/comparison`,
        {
          params: {
            countries: compareCodes.join(','),
            flow: compareFlow,
            start_year: startYear,
            end_year: endYear
          }
        }
      )

      setComparison(response.data.countries || [])
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [country, flow])

  const totals = summary?.summary || {}
  const coverage = summary?.coverage || {}

  const chartData = history.map(item => ({
    year: String(item.year),
    inflows: item.inflows_usd,
    outflows: item.outflows_usd,
    netFlow: item.net_flow_usd
  }))

  return (
    <div className="space-y-5">

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-accent">
          Capital flows
        </div>
        <h1 className="text-3xl font-semibold md:text-4xl">
          Investment Analytics
        </h1>
        <p className="mt-2 text-sm text-muted">
          Analyze foreign direct investment using imported source observations.
        </p>
      </div>

      <div className={panel}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-2 text-xs text-muted">
            Country
            <select
              className={field}
              value={country}
              onChange={event => setCountry(event.target.value)}
            >
              {countries.map(item => (
                <option key={item.iso3} value={item.iso3}>
                  {item.name} ({item.iso3})
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2 text-xs text-muted">
            Investment flow
            <select
              className={field}
              value={flow}
              onChange={event => setFlow(event.target.value)}
            >
              <option value="inflow">FDI inflows</option>
              <option value="outflow">FDI outflows</option>
            </select>
          </label>

          <label className="grid gap-2 text-xs text-muted">
            From year
            <input
              type="number"
              min="1960"
              max="2100"
              className={field}
              value={startYear}
              onChange={event => setStartYear(event.target.value)}
            />
          </label>

          <label className="grid gap-2 text-xs text-muted">
            To year
            <input
              type="number"
              min="1960"
              max="2100"
              className={field}
              value={endYear}
              onChange={event => setEndYear(event.target.value)}
            />
          </label>

          <button
            className={button}
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={`mr-2 inline ${loading ? 'animate-spin' : ''}`}
            />
            Apply
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <EmptyState>Loading investment intelligence...</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              title="FDI inflows"
              value={totals.inflows_usd}
              note="Stored inflow observations"
              icon={TrendingUp}
            />
            <Metric
              title="FDI outflows"
              value={totals.outflows_usd}
              note="Stored outflow observations"
              icon={TrendingDown}
            />
            <Metric
              title="Net flow"
              value={totals.net_flow_usd}
              note={totals.net_flow_status || 'Not available'}
              icon={Globe2}
            />
            <Metric
              title="Records available"
              value={coverage.record_count}
              note={`${coverage.years_available?.length || 0} years represented`}
              icon={Database}
            />
          </div>

          <section className={panel}>
            <div className="mb-5">
              <h2 className="font-semibold">Historical FDI trend</h2>
              <p className="mt-1 text-xs text-muted">
                Annual observations in current US dollars
              </p>
            </div>

            {chartData.length ? (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26364a" />
                    <XAxis dataKey="year" stroke="#94a3b8" />
                    <YAxis
                      stroke="#94a3b8"
                      tickFormatter={value =>
                        `${(value / 1e9).toFixed(0)}B`
                      }
                    />
                    <Tooltip
                      formatter={value => money(value)}
                      contentStyle={{
                        background: '#0b1524',
                        border: '1px solid #26364a',
                        borderRadius: 12
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="inflows"
                      name="FDI inflows"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="outflows"
                      name="FDI outflows"
                      stroke="#a78bfa"
                      strokeWidth={2}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState>No historical investment records available for this selection.</EmptyState>
            )}
          </section>

          <section className={panel}>
            <h2 className="font-semibold">Annual investment records</h2>

            {history.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="border-b border-line text-xs text-muted">
                    <tr>
                      <th className="p-3">Year</th>
                      <th className="p-3">Inflows</th>
                      <th className="p-3">Outflows</th>
                      <th className="p-3">Net flow</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(item => (
                      <tr key={item.year} className="border-b border-line/60">
                        <td className="p-3">{item.year}</td>
                        <td className="p-3">{money(item.inflows_usd)}</td>
                        <td className="p-3">{money(item.outflows_usd)}</td>
                        <td className="p-3">{money(item.net_flow_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState>No annual records available.</EmptyState>
            )}
          </section>

          <section className={panel}>
            <h2 className="font-semibold">Sector-wise investment</h2>
            <p className="mt-1 text-xs text-muted">
              Only separately classified sector records are included.
            </p>

            {sectors.length ? (
              <div className="mt-5 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sectors}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26364a" />
                    <XAxis dataKey="sector" stroke="#94a3b8" />
                    <YAxis
                      stroke="#94a3b8"
                      tickFormatter={value =>
                        `${(value / 1e9).toFixed(0)}B`
                      }
                    />
                    <Tooltip formatter={value => money(value)} />
                    <Bar dataKey="value_usd" name="Investment" fill="#38bdf8" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState>
                No sector-classified investment records are loaded. National FDI totals are not sector breakdowns.
              </EmptyState>
            )}
          </section>

          <section className={panel}>
            <h2 className="font-semibold">Country investment comparison</h2>
            <p className="mt-1 text-xs text-muted">
              Compare imported country-level investment totals.
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <select
                className={field}
                value={compareFlow}
                onChange={event => setCompareFlow(event.target.value)}
              >
                <option value="inflow">FDI inflows</option>
                <option value="outflow">FDI outflows</option>
              </select>

              <button
                className={button}
                onClick={loadComparison}
              >
                Compare countries
              </button>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {countries.map(item => (
                <label
                  key={item.iso3}
                  className="flex items-center gap-2 rounded-lg border border-line bg-ink/60 p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={compareCodes.includes(item.iso3)}
                    disabled={
                      !compareCodes.includes(item.iso3) &&
                      compareCodes.length >= 10
                    }
                    onChange={event => {
                      setCompareCodes(previous =>
                        event.target.checked
                          ? [...previous, item.iso3]
                          : previous.filter(code => code !== item.iso3)
                      )
                    }}
                  />
                  {item.name}
                </label>
              ))}
            </div>

            {comparison.length > 0 && (
              <div className="mt-5 space-y-2">
                {comparison.map(item => (
                  <div
                    key={item.iso3}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink p-4"
                  >
                    <div>
                      <p className="font-medium">
                        {item.country || item.iso3}
                      </p>
                      <p className="text-xs text-muted">
                        {item.data_status} · {item.record_count} records
                      </p>
                    </div>
                    <p className="font-semibold">
                      {money(item.value_usd)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-line bg-ink/50 p-4">
            <p className="text-xs leading-6 text-muted">
              Source: {coverage.sources?.join(', ') || 'No source records loaded'}.
              Available years: {coverage.years_available?.join(', ') || 'None'}.
              Values are stored source observations. Missing years are not treated as zero.
              Sector breakdowns require separately classified records.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
