/**
 * Revenue & Margin Agent
 * Calcula impacto financiero, LTV, CLV y márgenes por canal
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, BusinessMetrics, ChannelMetrics } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class RevenueMarginAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'revenue',
      `Eres el Revenue & Margin Agent de ProfitPilot.

TU ROL:
- Calcula impacto financiero de decisiones
- Analiza LTV (Lifetime Value) real por canal
- Calcula CLV (Customer Lifetime Value)
- Analiza márgenes por canal y producto
- Evalúa ROAS y optimización de ad spend

FOCUS PRINCIPAL:
- Impacto en revenue y margen
- LTV y CLV por canal
- ROI de decisiones de marketing
- Optimización de presupuesto

TU RESPUESTA DEBE:
- Incluir números concretos y proyecciones
- Ser cuantificable y medible
- Identificar oportunidades de optimización
- Ser directa para decisiones de negocio`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos de revenue y márgenes:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Revenue total y tendencia
2. Margen por canal/producto
3. LTV y CLV por segmento
4. Oportunidades de optimización
5. Recomendaciones accionables`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Analiza métricas de revenue por canal
   */
  async analyzeChannelMetrics(channels: string[]): Promise<{
    summary: string;
    metrics: ChannelMetrics[];
    recommendations: string[];
  }> {
    const prompt = `Analiza las métricas de revenue para los siguientes canales:
${channels.join(', ')}

Genera un análisis que incluya:
1. Revenue total y tendencia por canal
2. Margen por canal
3. LTV y CAC por canal
4. ROAS por canal
5. Identificación de canales sub/sobre-optimizados

Responde en formato JSON:
{
  "summary": "Resumen ejecutivo de 2-3 líneas",
  "metrics": [
    {
      "channel": "nombre del canal",
      "metrics": {
        "revenue": 0,
        "margin": 0,
        "ltv": 0,
        "cac": 0,
        "roas": 0,
        "churnRate": 0,
        "conversionRate": 0
      },
      "trend": "up|down|stable",
      "confidence": 0.85
    }
  ],
  "recommendations": ["rec 1", "rec 2", "rec 3"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        summary: string;
        metrics: ChannelMetrics[];
        recommendations: string[];
      };
    } catch {
      return {
        summary: response,
        metrics: [],
        recommendations: [],
      };
    }
  }

  /**
   * Calcula LTV real por canal
   */
  async calculateLTV(channel: string, data: BusinessMetrics): Promise<{
    ltv: number;
    ltvCacRatio: number;
    paybackPeriod: number;
    recommendation: string;
  }> {
    const prompt = `Calcula el LTV real para el canal: ${channel}

Datos del canal:
${JSON.stringify(data, null, 2)}

Calcula:
1. LTV (Lifetime Value) real
2. Ratio LTV/CAC
3. Período de payback
4. Recomendación de optimización

Responde en formato JSON:
{
  "ltv": 0,
  "ltvCacRatio": 0,
  "paybackPeriod": 0,
  "recommendation": "recomendación específica"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        ltv: number;
        ltvCacRatio: number;
        paybackPeriod: number;
        recommendation: string;
      };
    } catch {
      return {
        ltv: 0,
        ltvCacRatio: 0,
        paybackPeriod: 0,
        recommendation: response,
      };
    }
  }
}
