
import { useState } from 'react'
import axios from 'axios'
import {
  Bot,
  Send,
  User,
  Sparkles,
  Loader2,
  Database,
  RotateCcw,
  AlertCircle,
  CheckCircle2
} from 'lucide-react'

const API = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/$/, '')

const suggestions = [
  "Show me India's GDP and economic growth",
  "What is India's FDI investment data?",
  "Explain India's imports and exports",
  "Show me USA economic indicators"
]

export default function Assistant() {
  const [question, setQuestion] = useState('')

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      answer:
        "Welcome to WORLDVEST Intelligence. Ask me about a country's economy, foreign investment or international trade. I'll retrieve available records from the WORLDVEST database and show their sources."
    }
  ])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const askQuestion = async (value = question) => {
    const text = value.trim()

    if (!text || loading) return

    setMessages(prev => [
      ...prev,
      {
        role: 'user',
        answer: text
      }
    ])

    setQuestion('')
    setLoading(true)
    setError('')

    try {
      const response = await axios.post(
        `${API}/api/v1/assistant/ask`,
        {
          question: text
        },
        {
          timeout: 30000,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      )

      const result = response.data

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          answer: result.answer || 'No answer was returned.',
          country: result.country || null,
          status: result.status || 'answered',
          data: Array.isArray(result.data) ? result.data : [],
          sources: Array.isArray(result.sources)
            ? result.sources
            : [],
          note: result.data_note || ''
        }
      ])

    } catch (err) {
      const errorMessage =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        'Unable to connect to the WORLDVEST assistant.'

      setError(errorMessage)

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          answer:
            'I could not retrieve your answer because the backend request failed. Please check the API connection and try again.',
          status: 'error'
        }
      ])

    } finally {
      setLoading(false)
    }
  }

  const formatValue = value => {
    if (value === null || value === undefined) {
      return '—'
    }

    if (typeof value === 'number') {
      return value.toLocaleString('en-US', {
        maximumFractionDigits: 3
      })
    }

    return String(value)
  }

  const formatMoney = value => {
    if (value === null || value === undefined) {
      return '—'
    }

    return `$${formatValue(value)}`
  }

  const resetChat = () => {
    setMessages([
      {
        role: 'assistant',
        answer:
          'New conversation started. What would you like to explore in global markets?'
      }
    ])

    setError('')
    setQuestion('')
  }

  const renderRecord = (item, index) => {
    const isTrade =
      item.exports !== undefined ||
      item.imports !== undefined

    const isInvestment =
      item.flow !== undefined &&
      item.value_usd !== undefined

    return (
      <div
        key={index}
        className="rounded-lg border border-line bg-panel p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-white">
            {item.label ||
              item.indicator ||
              item.flow?.toUpperCase() ||
              item.category ||
              (isTrade ? 'Trade summary' : 'Database record')}
          </p>

          <p className="text-sm font-semibold text-accent">
            {isInvestment
              ? formatMoney(item.value_usd)
              : item.value !== undefined
                ? formatValue(item.value)
                : '—'}
          </p>
        </div>

        {isTrade && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-ink p-2">
              <p className="text-[10px] text-muted">Exports</p>
              <p className="mt-1 text-xs font-semibold">
                {formatMoney(item.exports)}
              </p>
            </div>

            <div className="rounded-lg bg-ink p-2">
              <p className="text-[10px] text-muted">Imports</p>
              <p className="mt-1 text-xs font-semibold">
                {formatMoney(item.imports)}
              </p>
            </div>

            <div className="rounded-lg bg-ink p-2">
              <p className="text-[10px] text-muted">Trade balance</p>
              <p className="mt-1 text-xs font-semibold">
                {formatMoney(item.trade_balance)}
              </p>
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
          {item.unit && <span>Unit: {item.unit}</span>}

          {item.year !== undefined && (
            <span>Year: {item.year}</span>
          )}

          {item.flow && (
            <span>Flow: {item.flow}</span>
          )}

          {item.sector && (
            <span>Sector: {item.sector}</span>
          )}

          {item.source && (
            <span>Source: {item.source}</span>
          )}
        </div>

        {item.source_url && (
          <a
            href={item.source_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-[10px] text-accent hover:underline"
          >
            View original source
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">

      {/* HEADER */}

      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-accent">
          <Sparkles size={15} />
          Research Copilot
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              AI Assistant
            </h1>

            <p className="mt-2 text-sm text-muted">
              Explore economic, investment and trade intelligence
              using database-backed records.
            </p>
          </div>

          <button
            onClick={resetChat}
            className="rounded-xl border border-line px-4 py-2 text-sm text-muted transition hover:border-accent hover:text-white"
          >
            <RotateCcw size={14} className="mr-2 inline" />
            New chat
          </button>
        </div>
      </div>

      {/* CHAT PANEL */}

      <div className="rounded-2xl border border-line bg-panel">

        {/* CHAT HEADER */}

        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent">
              <Bot size={22} />
            </div>

            <div>
              <p className="text-sm font-semibold">
                WORLDVEST Intelligence
              </p>

              <p className="text-xs text-muted">
                PostgreSQL data retrieval
              </p>
            </div>
          </div>

          <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1 text-[10px] text-emerald-300">
            <CheckCircle2 size={12} />
            API INTEGRATED
          </span>
        </div>

        {/* MESSAGES */}

        <div className="max-h-[620px] min-h-[360px] space-y-5 overflow-y-auto p-5">

          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${
                message.role === 'user'
                  ? 'flex-row-reverse'
                  : ''
              }`}
            >
              <div
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                  message.role === 'user'
                    ? 'bg-white/10 text-white'
                    : 'bg-accent/10 text-accent'
                }`}
              >
                {message.role === 'user'
                  ? <User size={17} />
                  : <Bot size={19} />}
              </div>

              <div
                className={`min-w-0 max-w-[88%] rounded-2xl p-4 ${
                  message.role === 'user'
                    ? 'bg-[#19304a]'
                    : 'border border-line bg-ink/70'
                }`}
              >
                <p className="whitespace-pre-wrap text-sm leading-6">
                  {message.answer}
                </p>

                {/* COUNTRY */}

                {message.country && (
                  <div className="mt-4 rounded-lg border border-line bg-panel p-3">
                    <p className="text-xs font-semibold text-accent">
                      {typeof message.country === 'string'
                        ? message.country
                        : `${message.country.name || ''} (${message.country.iso3 || ''})`}
                    </p>

                    {typeof message.country === 'object' && (
                      <p className="mt-1 text-xs text-muted">
                        {message.country.region} · {message.country.currency}
                      </p>
                    )}
                  </div>
                )}

                {/* DATABASE RECORDS */}

                {message.data?.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="flex items-center gap-2 text-xs font-semibold text-muted">
                      <Database size={14} />
                      Retrieved database records
                    </p>

                    {message.data.map(renderRecord)}
                  </div>
                )}

                {/* SOURCES */}

                {message.sources?.length > 0 && (
                  <div className="mt-3 border-t border-line pt-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Sources
                    </p>

                    <p className="mt-1 text-xs text-muted">
                      {message.sources.join(' · ')}
                    </p>
                  </div>
                )}

                {/* DATA NOTE */}

                {message.note && (
                  <p className="mt-3 text-[10px] leading-5 text-muted">
                    {message.note}
                  </p>
                )}

                {message.status === 'no_data' && (
                  <p className="mt-3 flex items-center gap-2 text-xs text-amber-300">
                    <AlertCircle size={13} />
                    Source data unavailable
                  </p>
                )}
              </div>
            </div>
          ))}

          {/* LOADING */}

          {loading && (
            <div className="flex items-center gap-3 text-sm text-muted">
              <Loader2 size={18} className="animate-spin text-accent" />
              Retrieving records from WORLDVEST database...
            </div>
          )}

        </div>

        {/* ERROR */}

        {error && (
          <div className="mx-5 mb-3 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* INPUT */}

        <div className="border-t border-line p-4">
          <form
            onSubmit={event => {
              event.preventDefault()
              askQuestion()
            }}
            className="flex items-center gap-2"
          >
            <input
              value={question}
              onChange={event => setQuestion(event.target.value)}
              placeholder="Ask about GDP, FDI, trade or a country..."
              disabled={loading}
              className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-4 py-3 text-sm text-white outline-none focus:border-accent disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="rounded-xl bg-accent px-4 py-3 text-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={17} />
            </button>
          </form>

          <p className="mt-2 text-center text-[10px] text-muted">
            Answers are based on available stored records, not unrestricted live market data.
          </p>
        </div>
      </div>

      {/* SUGGESTED QUESTIONS */}

      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
          Suggested questions
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          {suggestions.map(item => (
            <button
              key={item}
              onClick={() => askQuestion(item)}
              disabled={loading}
              className="rounded-xl border border-line bg-panel p-3 text-left text-xs text-muted transition hover:border-accent hover:text-white disabled:opacity-50"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

    </div>
  )
}
