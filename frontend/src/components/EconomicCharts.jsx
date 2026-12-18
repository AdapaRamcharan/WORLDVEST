
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'

export default function EconomicCharts({ history = [] }) {
  const data = history.map(item => ({
    year: item.year,
    gdp: item.gdp_usd == null ? null : Number(item.gdp_usd) / 1e9,
    growth: item.gdp_growth_pct == null
      ? null
      : Number(item.gdp_growth_pct)
  }))

  const hasGDP = data.some(item => item.gdp !== null)
  const hasGrowth = data.some(item => item.growth !== null)

  if (!data.length || (!hasGDP && !hasGrowth)) {
    return (
      <div className="rounded-xl border border-line bg-panel p-6 text-center">
        <p className="text-sm text-muted">
          Historical economic observations are not available for charting yet.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {hasGDP && (
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h3 className="mb-1 font-semibold">GDP Trend</h3>
          <p className="mb-5 text-xs text-muted">
            GDP in billions of current US dollars · World Bank observations
          </p>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    background: '#101e30',
                    border: '1px solid #334155',
                    borderRadius: 10
                  }}
                  formatter={value => [`$${Number(value).toFixed(2)}B`, 'GDP']}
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
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {hasGrowth && (
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h3 className="mb-1 font-semibold">GDP Growth Trend</h3>
          <p className="mb-5 text-xs text-muted">
            Annual GDP growth percentage · World Bank observations
          </p>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid stroke="#26364a" strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    background: '#101e30',
                    border: '1px solid #334155',
                    borderRadius: 10
                  }}
                  formatter={value => [`${Number(value).toFixed(2)}%`, 'GDP growth']}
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
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
