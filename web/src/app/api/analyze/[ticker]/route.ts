import { NextResponse } from 'next/server';
import { fetchStockData } from '@/lib/fetch';
import { analyze } from '@/lib/analyze';
import type { ReportData } from '@/lib/types';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await params;

  try {
    const data     = await fetchStockData(ticker);
    const analysis = analyze(data);

    const report: ReportData = {
      ticker:    ticker.toUpperCase(),
      profile:   data.profile,
      analysis,
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : '分析に失敗しました';
    const status  = message.includes('見つかりません') ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
