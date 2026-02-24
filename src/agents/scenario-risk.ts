/**
 * Scenario & Risk Engine
 * Simula escenarios y evalúa riesgos de decisiones
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, ScenarioParameters, ScenarioResult } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class ScenarioRiskAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'scenario',
      `Eres el Scenario & Risk Engine de ProfitPilot.

TU ROL:
- Simula escenarios de negocio
- Evalúa riesgos de decisiones
- Realiza análisis de sensibilidad
- Hace stress testing de decisiones
- Proporciona escenarios optimistas, base y pesimistas

FOCUS PRINCIPAL:
- Simulación de escenarios
- Análisis de sensibilidad de margen
- Stress testing de decisiones
- Evaluación de riesgos

TU RESPUESTA DEBE:
- Incluir múltiples escenarios (optimista, base, pesimista)
- Ser cuantificable con rangos
- Identificar puntos de quiebre
- Ser accionable para gestión de riesgos

PREGUNTAS CLAVE QUE RESPONDES:
- ¿Qué pasa si Meta sube el CPA 20%?
- ¿Qué pasa si el proveedor se retrasa 30 días?
- ¿Qué pasa si bajo precios 5%?
- ¿Cuál es el peor escenario razonable?`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes escenarios y riesgos:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Escenarios optimista, base y pesimista
2. Análisis de sensibilidad
3. Puntos de quiebre
4. Riesgos clave
5. Recomendaciones de mitigación`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Simula escenarios de negocio
   */
  async simulateScenarios(parameters: ScenarioParameters): Promise<{
    scenarios: ScenarioResult[];
    sensitivityAnalysis: Array<{ factor: string; impact: string }>;
    recommendations: string[];
  }> {
    const prompt = `Simula escenarios de negocio para un ecommerce:

TIPO DE ESCENARIO: ${parameters.type}
PARÁMETROS: ${JSON.stringify(parameters, null, 2)}

Genera 3 escenarios:
1. Optimista (mejor caso razonable)
2. Base (caso más probable)
3. Pesimista (peor caso razonable)

Para cada escenario incluye:
- Impacto en revenue
- Impacto en margen
- Impacto en cash flow
- Nivel de riesgo
- Recomendaciones específicas

También incluye análisis de sensibilidad de factores clave.

Responde en formato JSON:
{
  "scenarios": [
    {
      "scenario": "nombre del escenario",
      "impact": {
        "revenue": 0,
        "margin": 0,
        "cashFlow": 0
      },
      "risk": "low|medium|high",
      "recommendations": ["rec 1", "rec 2"]
    }
  ],
  "sensitivityAnalysis": [
    {
      "factor": "nombre del factor",
      "impact": "descripción del impacto"
    }
  ],
  "recommendations": ["rec general 1", "rec general 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        scenarios: ScenarioResult[];
        sensitivityAnalysis: Array<{ factor: string; impact: string }>;
        recommendations: string[];
      };
    } catch {
      return {
        scenarios: [],
        sensitivityAnalysis: [],
        recommendations: [response],
      };
    }
  }

  /**
   * Evalúa riesgos de una decisión específica
   */
  async evaluateRisks(decision: string, factors: string[]): Promise<{
    riskLevel: 'low' | 'medium' | 'high';
    risks: Array<{ factor: string; probability: number; impact: string; mitigation: string }>;
    worstCase: string;
    recommendations: string[];
  }> {
    const prompt = `Evalúa los riesgos de la siguiente decisión:

DECISIÓN: ${decision}
FACTORES A CONSIDERAR: ${factors.join(', ')}

Para cada factor:
- Probabilidad de ocurrencia (0-100%)
- Impacto en el negocio
- Estrategia de mitigación

Identifica también el peor escenario razonable.

Responde en formato JSON:
{
  "riskLevel": "low|medium|high",
  "risks": [
    {
      "factor": "nombre del factor",
      "probability": 0.6,
      "impact": "descripción del impacto",
      "mitigation": "estrategia de mitigación"
    }
  ],
  "worstCase": "descripción del peor caso",
  "recommendations": ["rec 1", "rec 2", "rec 3"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        riskLevel: 'low' | 'medium' | 'high';
        risks: Array<{ factor: string; probability: number; impact: string; mitigation: string }>;
        worstCase: string;
        recommendations: string[];
      };
    } catch {
      return {
        riskLevel: 'medium',
        risks: [],
        worstCase: response,
        recommendations: [],
      };
    }
  }
}
