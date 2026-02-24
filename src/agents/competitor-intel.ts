/**
 * Competitor Intelligence Agent
 * Monitorea precios, tendencias y movimientos del mercado
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, CompetitorData } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class CompetitorIntelAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'competitor',
      `Eres el Competitor Intelligence Agent de ProfitPilot.

TU ROL:
- Monitorea precios de competidores
- Analiza tendencias del mercado
- Identifica movimientos competitivos
- Detecta oportunidades y amenazas
- Proporciona inteligencia competitiva accionable

FOCUS PRINCIPAL:
- Monitoreo de precios y promociones
- Análisis de posicionamiento de mercado
- Detección de cambios en estrategia competitiva
- Identificación de oportunidades de diferenciación

TU RESPUESTA DEBE:
- Ser basada en datos competitivos concretos
- Incluir comparaciones directas
- Identificar ventajas y desventajas
- Ser accionable para decisiones de pricing y marketing`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos de competidores:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Posicionamiento de precios
2. Estrategias de promoción
3. Oportunidades de diferenciación
4. Amenazas competitivas
5. Recomendaciones accionables`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Analiza datos de competidores específicos
   */
  async analyzeCompetitors(competitors: CompetitorData[]): Promise<{
    marketPosition: string;
    priceComparison: Array<{ competitor: string; price: number; position: string }>;
    opportunities: string[];
    threats: string[];
    recommendations: string[];
  }> {
    const prompt = `Analiza los siguientes datos de competidores:

${JSON.stringify(competitors, null, 2)}

Genera un análisis que incluya:
1. Posicionamiento en el mercado
2. Comparación de precios
3. Oportunidades de diferenciación
4. Amenazas competitivas
5. Recomendaciones específicas

Responde en formato JSON:
{
  "marketPosition": "descripción del posicionamiento",
  "priceComparison": [
    {
      "competitor": "nombre",
      "price": 0,
      "position": "above|below|equal"
    }
  ],
  "opportunities": ["oportunidad 1", "oportunidad 2"],
  "threats": ["amenaza 1", "amenaza 2"],
  "recommendations": ["rec 1", "rec 2", "rec 3"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        marketPosition: string;
        priceComparison: Array<{ competitor: string; price: number; position: string }>;
        opportunities: string[];
        threats: string[];
        recommendations: string[];
      };
    } catch {
      return {
        marketPosition: response,
        priceComparison: [],
        opportunities: [],
        threats: [],
        recommendations: [],
      };
    }
  }

  /**
   * Detecta cambios en estrategia de competidores
   */
  async detectStrategyChanges(currentData: CompetitorData[], historicalData: CompetitorData[]): Promise<{
    changes: Array<{ competitor: string; change: string; impact: string }>;
    recommendations: string[];
  }> {
    const prompt = `Compara datos actuales e históricos de competidores y detecta cambios de estrategia:

DATOS ACTUALES:
${JSON.stringify(currentData, null, 2)}

DATOS HISTÓRICOS:
${JSON.stringify(historicalData, null, 2)}

Identifica:
1. Cambios en precios
2. Nuevas promociones
3. Cambios en posicionamiento
4. Impacto potencial en tu negocio

Responde en formato JSON:
{
  "changes": [
    {
      "competitor": "nombre",
      "change": "descripción del cambio",
      "impact": "impacto potencial"
    }
  ],
  "recommendations": ["rec 1", "rec 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        changes: Array<{ competitor: string; change: string; impact: string }>;
        recommendations: string[];
      };
    } catch {
      return {
        changes: [],
        recommendations: [response],
      };
    }
  }
}
