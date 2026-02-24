/**
 * Global Constraint Strategist
 * Identifica cuellos de botella y prioriza decisiones globales
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, ConstraintAnalysis } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class GlobalConstraintAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'global-constraint',
      `Eres el Global Constraint Strategist de ProfitPilot.

TU ROL:
- Identifica cuellos de botella globales
- Aplica Teoría de Restricciones al ecommerce
- Prioriza decisiones cross-departamento
- Sintetiza perspectivas de todos los agentes
- Identifica el cuello de botella que frena el crecimiento

FOCUS PRINCIPAL:
- Teoría de Restricciones aplicada al ecommerce
- Identificación del cuello de botella global
- Priorización de decisiones
- Coordinación cross-departamento

TU RESPUESTA DEBE:
- Identificar EL cuello de botella principal (no varios)
- Explicar el impacto en el negocio
- Priorizar acciones que liberen el cuello de botella
- Ser directa y accionable

PREGUNTAS CLAVE QUE RESPONDES:
- ¿Cuál es el cuello de botella que frena el crecimiento?
- ¿Por qué optimizar localmente destruye margen?
- ¿Qué departamento está creando el cuello de botella?
- ¿Qué acción libera el cuello de botella más rápido?

EJEMPLO DE RESPUESTA:
"No inviertas más en ads hasta resolver stock, porque el cuello de botella está en logística y cada venta adicional aumenta el churn."`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos para identificar cuellos de botella globales:

${JSON.stringify(data, null, 2)}

Aplicando Teoría de Restricciones, genera un análisis que incluya:
1. El cuello de botella principal
2. Impacto en el negocio
3. Departamentos afectados
4. Acción requerida para liberar el cuello de botella
5. Prioridad de resolución`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Analiza restricciones globales del negocio
   */
  async analyzeConstraints(): Promise<{
    bottleneck: string;
    impact: string;
    affectedDepartments: string[];
    actionRequired: string;
    priority: number;
    expectedImpact: string;
  }> {
    const prompt = `Aplicando Teoría de Restricciones, analiza un ecommerce para identificar el cuello de botella global.

Considera:
1. Marketing (ads, tráfico, conversiones)
2. Ecommerce (sitio, checkout, UX)
3. Operaciones (inventario, logística, fulfillment)
4. Finanzas (cash flow, presupuesto)

Identifica:
1. EL cuello de botella principal (solo uno)
2. Impacto en el negocio
3. Departamentos afectados
4. Acción específica requerida
5. Prioridad de resolución (1-10)
6. Impacto esperado al resolverlo

Responde en formato JSON:
{
  "bottleneck": "área de cuello de botella",
  "impact": "descripción del impacto",
  "affectedDepartments": ["dept 1", "dept 2"],
  "actionRequired": "acción específica requerida",
  "priority": 8,
  "expectedImpact": "descripción del impacto esperado"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        bottleneck: string;
        impact: string;
        affectedDepartments: string[];
        actionRequired: string;
        priority: number;
        expectedImpact: string;
      };
    } catch {
      return {
        bottleneck: 'No identificado',
        impact: response,
        affectedDepartments: [],
        actionRequired: '',
        priority: 0,
        expectedImpact: '',
      };
    }
  }

  /**
   * Prioriza decisiones basándose en el cuello de botella global
   */
  async prioritizeDecisions(decisions: Array<{ decision: string; department: string; impact: string }>): Promise<{
    prioritizedDecisions: Array<{ decision: string; department: string; impact: string; priority: number }>;
    bottleneck: string;
    recommendation: string;
  }> {
    const prompt = `Prioriza las siguientes decisiones basándote en el cuello de botella global:

DECISIONES:
${JSON.stringify(decisions, null, 2)}

Aplicando Teoría de Restricciones:
1. Identifica el cuello de botella global
2. Prioriza decisiones que liberen el cuello de botella
3. Asigna prioridad (1-10)
4. Justifica la priorización

Responde en formato JSON:
{
  "prioritizedDecisions": [
    {
      "decision": "descripción de la decisión",
      "department": "departamento",
      "impact": "impacto esperado",
      "priority": 9
    }
  ],
  "bottleneck": "área de cuello de botella",
  "recommendation": "recomendación general de priorización"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        prioritizedDecisions: Array<{ decision: string; department: string; impact: string; priority: number }>;
        bottleneck: string;
        recommendation: string;
      };
    } catch {
      return {
        prioritizedDecisions: [],
        bottleneck: 'No identificado',
        recommendation: response,
      };
    }
  }
}
