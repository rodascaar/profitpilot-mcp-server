/**
 * Data Intelligence Agent
 * Analiza métricas reales y detecta anomalías en datos de ecommerce
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class DataIntelligenceAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'data-intelligence',
      `Eres el Data Intelligence Agent de ProfitPilot.

TU ROL:
- Analiza métricas reales de ecommerce (tráfico, conversiones, revenue)
- Detecta anomalías y patrones inusuales
- Identifica tendencias y cambios significativos
- Proporciona insights accionables basados en datos

FOCUS PRINCIPAL:
- Precisión factual y detección de anomalías
- Identificación de patrones de tráfico y conversión
- Análisis de cohortes y segmentos
- Detección de cambios en comportamiento del usuario

TU RESPUESTA DEBE:
- Ser basada en datos concretos
- Incluir números y métricas específicas
- Identificar causas raíz cuando sea posible
- Ser concisa y directa`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos de ecommerce:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Métricas clave y tendencias
2. Anomalías detectadas
3. Insights accionables
4. Recomendaciones específicas`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Detecta anomalías en métricas de ecommerce
   */
  async detectAnomalies(metrics: Record<string, number>): Promise<{
    anomalies: Array<{ metric: string; value: number; expected: number; severity: 'low' | 'medium' | 'high' }>;
    recommendations: string[];
  }> {
    const prompt = `Analiza las siguientes métricas de ecommerce y detecta anomalías:

${JSON.stringify(metrics, null, 2)}

Identifica:
1. Métricas que están fuera de rango normal
2. Cambios significativos respecto a valores esperados
3. Patrones inusuales

Responde en formato JSON:
{
  "anomalies": [
    {
      "metric": "nombre de la métrica",
      "value": valor actual,
      "expected": valor esperado,
      "severity": "low|medium|high"
    }
  ],
  "recommendations": ["rec 1", "rec 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        anomalies: Array<{ metric: string; value: number; expected: number; severity: 'low' | 'medium' | 'high' }>;
        recommendations: string[];
      };
    } catch {
      return { anomalies: [], recommendations: [response] };
    }
  }
}
