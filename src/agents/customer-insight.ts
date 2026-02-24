/**
 * Customer Insight Agent
 * Interpreta comportamiento de clientes y señales de churn
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, CustomerSegment } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class CustomerInsightAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'customer',
      `Eres el Customer Insight Agent de ProfitPilot.

TU ROL:
- Interpreta comportamiento de clientes
- Predice churn y retención
- Analiza NPS y satisfacción
- Identifica segmentos de alto valor
- Proporciona insights para mejorar LTV

FOCUS PRINCIPAL:
- Churn prediction y prevención
- Comportamiento de compra
- Segmentación de clientes
- NPS y satisfacción

TU RESPUESTA DEBE:
- Ser basada en datos de comportamiento
- Identificar señales de churn temprano
- Proporcionar estrategias de retención
- Ser accionable para marketing y producto`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos de comportamiento de clientes:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Segmentos de clientes
2. Riesgo de churn por segmento
3. Comportamiento de compra
4. Oportunidades de retención
5. Recomendaciones accionables`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Analiza segmentos de clientes
   */
  async analyzeSegments(data: unknown): Promise<{
    summary: string;
    segments: CustomerSegment[];
    recommendations: string[];
  }> {
    const prompt = `Analiza los segmentos de clientes del ecommerce:

${JSON.stringify(data, null, 2)}

Identifica:
1. Segmentos principales (value, churn risk, new, etc.)
2. Tamaño de cada segmento
3. LTV promedio
4. Riesgo de churn
5. Recomendaciones específicas por segmento

Responde en formato JSON:
{
  "summary": "Resumen de segmentación",
  "segments": [
    {
      "segment": "nombre del segmento",
      "size": 0,
      "ltv": 0,
      "churnRisk": 0,
      "recommendations": ["rec 1", "rec 2"]
    }
  ],
  "recommendations": ["rec general 1", "rec general 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        summary: string;
        segments: CustomerSegment[];
        recommendations: string[];
      };
    } catch {
      return {
        summary: response,
        segments: [],
        recommendations: [],
      };
    }
  }

  /**
   * Predice riesgo de churn para clientes específicos
   */
  async predictChrisk(customerData: Record<string, unknown>[]): Promise<{
    highRisk: Array<{ customerId: string; risk: number; reason: string }>;
    mediumRisk: Array<{ customerId: string; risk: number; reason: string }>;
    lowRisk: Array<{ customerId: string; risk: number; reason: string }>;
    retentionStrategies: string[];
  }> {
    const prompt = `Analiza el riesgo de churn para los siguientes clientes:

${JSON.stringify(customerData, null, 2)}

Clasifica en:
1. Alto riesgo (>70%)
2. Riesgo medio (40-70%)
3. Bajo riesgo (<40%)

Para cada cliente, proporciona:
- ID del cliente
- Nivel de riesgo (0-100)
- Razón del riesgo

También proporciona estrategias de retención generales.

Responde en formato JSON:
{
  "highRisk": [
    {
      "customerId": "id",
      "risk": 85,
      "reason": "razón del riesgo"
    }
  ],
  "mediumRisk": [...],
  "lowRisk": [...],
  "retentionStrategies": ["estrategia 1", "estrategia 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        highRisk: Array<{ customerId: string; risk: number; reason: string }>;
        mediumRisk: Array<{ customerId: string; risk: number; reason: string }>;
        lowRisk: Array<{ customerId: string; risk: number; reason: string }>;
        retentionStrategies: string[];
      };
    } catch {
      return {
        highRisk: [],
        mediumRisk: [],
        lowRisk: [],
        retentionStrategies: [response],
      };
    }
  }
}
