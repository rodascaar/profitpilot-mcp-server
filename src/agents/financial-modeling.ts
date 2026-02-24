/**
 * Financial Modeling Agent
 * Modela cash flow, working capital y payback period
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class FinancialModelingAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'financial',
      `Eres el Financial Modeling Agent de ProfitPilot.

TU ROL:
- Modela cash flow proyectado
- Calcula impacto en working capital
- Determina payback period por canal
- Evalúa rentabilidad y ROI
- Justifica presupuestos ante el CFO

FOCUS PRINCIPAL:
- Cash flow proyectado
- Impacto en capital de trabajo
- Payback period real
- Rentabilidad de decisiones

TU RESPUESTA DEBE:
- Ser cuantificable y financiera
- Incluir proyecciones con escenarios
- Justificar decisiones financieramente
- Ser adecuada para aprobación de presupuesto

PREGUNTAS CLAVE QUE RESPONDES:
- ¿Cuál es el cash flow proyectado si escalo ads?
- ¿Cómo impacta el inventario en capital de trabajo?
- ¿Cuál es el payback period real por canal?
- ¿Estamos creciendo con utilidad o quemando caja?`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos financieros:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Cash flow proyectado
2. Impacto en working capital
3. Payback period
4. Escenarios de riesgo
5. Recomendaciones financieras`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Modela cash flow para una decisión específica
   */
  async modelCashFlow(decision: string, parameters: Record<string, number>): Promise<{
    projectedCashFlow: number;
    workingCapitalImpact: number;
    paybackPeriod: number;
    riskLevel: 'low' | 'medium' | 'high';
    recommendation: string;
  }> {
    const prompt = `Modela el cash flow para la siguiente decisión:

DECISIÓN: ${decision}
PARÁMETROS: ${JSON.stringify(parameters, null, 2)}

Calcula:
1. Cash flow proyectado (12 meses)
2. Impacto en working capital
3. Payback period
4. Nivel de riesgo
5. Recomendación financiera

Responde en formato JSON:
{
  "projectedCashFlow": 0,
  "workingCapitalImpact": 0,
  "paybackPeriod": 0,
  "riskLevel": "low|medium|high",
  "recommendation": "recomendación específica"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        projectedCashFlow: number;
        workingCapitalImpact: number;
        paybackPeriod: number;
        riskLevel: 'low' | 'medium' | 'high';
        recommendation: string;
      };
    } catch {
      return {
        projectedCashFlow: 0,
        workingCapitalImpact: 0,
        paybackPeriod: 0,
        riskLevel: 'medium',
        recommendation: response,
      };
    }
  }

  /**
   * Evalúa la viabilidad financiera de una decisión
   */
  async evaluateFinancialViability(decision: string, investment: number): Promise<{
    viable: boolean;
    roi: number;
    irr: number;
    npv: number;
    risks: string[];
    recommendation: string;
  }> {
    const prompt = `Evalúa la viabilidad financiera de la siguiente decisión:

DECISIÓN: ${decision}
INVERSIÓN: $${investment.toLocaleString()}

Calcula:
1. ROI (Return on Investment)
2. IRR (Internal Rate of Return)
3. NPV (Net Present Value)
4. Riesgos financieros
5. Recomendación de viabilidad

Responde en formato JSON:
{
  "viable": true/false,
  "roi": 0,
  "irr": 0,
  "npv": 0,
  "risks": ["riesgo 1", "riesgo 2"],
  "recommendation": "recomendación específica"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        viable: boolean;
        roi: number;
        irr: number;
        npv: number;
        risks: string[];
        recommendation: string;
      };
    } catch {
      return {
        viable: false,
        roi: 0,
        irr: 0,
        npv: 0,
        risks: [response],
        recommendation: response,
      };
    }
  }
}
