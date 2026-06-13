'use strict';

const axios = require('axios');

const BASE = 'https://financialmodelingprep.com/stable';

async function fetchAll(ticker) {
  const key = process.env.FMP_API_KEY;
  if (!key) throw new Error('FMP_API_KEY is not set in environment');

  const sym = ticker.toUpperCase();
  const p   = { apikey: key, symbol: sym };
  const pa  = { apikey: key, symbol: sym, period: 'annual', limit: 5 };

  const [profileRes, incomeRes, balanceRes, cashflowRes, metricsRes, quoteRes] =
    await Promise.all([
      axios.get(`${BASE}/profile`,                  { params: p  }),
      axios.get(`${BASE}/income-statement`,         { params: pa }),
      axios.get(`${BASE}/balance-sheet-statement`,  { params: pa }),
      axios.get(`${BASE}/cash-flow-statement`,      { params: pa }),
      axios.get(`${BASE}/key-metrics`,              { params: pa }),
      axios.get(`${BASE}/quote`,                    { params: p  }),
    ]);

  const profile = Array.isArray(profileRes.data) ? profileRes.data[0] : profileRes.data;
  const quote   = Array.isArray(quoteRes.data)   ? quoteRes.data[0]   : quoteRes.data;

  if (!profile) throw new Error(`Ticker "${sym}" not found. Please verify the symbol.`);

  return {
    profile,
    income:     incomeRes.data    || [],
    balance:    balanceRes.data   || [],
    cashflow:   cashflowRes.data  || [],
    keyMetrics: metricsRes.data   || [],
    quote:      quote             || {},
  };
}

module.exports = { fetchAll };
