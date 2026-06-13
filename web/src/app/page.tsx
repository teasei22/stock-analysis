'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const EXAMPLES = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'META', 'AMZN', 'TSLA', 'V'];

export default function Home() {
  const router  = useRouter();
  const [input, setInput]   = useState('');
  const [error, setError]   = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ticker = input.trim().toUpperCase();
    if (!ticker) { setError('ティッカーシンボルを入力してください'); return; }
    router.push(`/${ticker}`);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-xl text-center">

        {/* Logo */}
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-500 rounded-2xl mb-4 shadow-lg">
            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">株式分析ツール</h1>
          <p className="text-slate-400 text-sm">
            プロ投資家の企業分析を 30 秒で。Piotroski・Altman・Magic Formula を一括算出。
          </p>
        </div>

        {/* Search */}
        <form onSubmit={handleSubmit} className="mb-6">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={e => { setInput(e.target.value); setError(''); }}
              placeholder="ティッカーシンボル (例: AAPL)"
              className="flex-1 px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400
                         border border-slate-600 focus:outline-none focus:border-blue-500
                         text-sm font-mono uppercase"
              autoFocus
              spellCheck={false}
            />
            <button
              type="submit"
              className="px-6 py-3 bg-blue-500 hover:bg-blue-400 text-white rounded-xl
                         font-semibold text-sm transition-colors"
            >
              分析
            </button>
          </div>
          {error && <p className="mt-2 text-red-400 text-xs text-left">{error}</p>}
        </form>

        {/* Quick picks */}
        <div>
          <p className="text-slate-500 text-xs mb-3">よく使われる銘柄</p>
          <div className="flex flex-wrap gap-2 justify-center">
            {EXAMPLES.map(t => (
              <button
                key={t}
                onClick={() => router.push(`/${t}`)}
                className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                           rounded-lg text-xs font-mono transition-colors border border-slate-600"
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Screener link */}
        <div className="mt-8">
          <Link
            href="/screener"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl
                       bg-slate-700 hover:bg-slate-600 border border-slate-600
                       hover:border-slate-500 text-slate-300 hover:text-white
                       text-sm font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
            </svg>
            スクリーナー — 複数銘柄を一括比較・ランキング
          </Link>
        </div>

        <p className="mt-8 text-slate-600 text-xs">
          本ツールは投資助言ではありません。投資判断はご自身の責任で行ってください。
        </p>
      </div>
    </div>
  );
}
