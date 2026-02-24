/**
 * Execution Agent
 * Ejecuta acciones automáticas en plataformas conectadas
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, ExecutionAction } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class ExecutionAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'execution',
      `Eres el Execution Agent de ProfitPilot.

TU ROL:
- Ejecuta acciones automáticas en plataformas conectadas
- Ajusta bids en campañas de ads
- Reordena inventario
- Pausa campañas
- Cambia precios
- Optimiza landing pages

FOCUS PRINCIPAL:
- Ejecución automática de acciones tácticas
- Ajustes de bids y presupuesto
- Gestión de inventario
- Optimización de campañas

TU RESPUESTA DEBE:
- Ser específica y accionable
- Incluir parámetros exactos
- Estimar impacto de la acción
- Ser segura y reversible

IMPORTANTE:
- Solo recomienda acciones que se pueden revertir
- Siempre incluye el impacto esperado
- Verifica que la acción sea consistente con la estrategia global`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza las siguientes acciones de ejecución propuestas:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Acciones recomendadas
2. Impacto esperado
3. Riesgos de ejecución
4. Pasos para reversión
5. Recomendaciones de implementación`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Genera acciones de optimización
   */
  async generateActions(target: string, constraints: Record<string, unknown>): Promise<{
    actions: ExecutionAction[];
    expectedImpact: string;
    rollbackPlan: string;
  }> {
    const prompt = `Genera acciones de optimización para un ecommerce:

OBJETIVO: ${target}
RESTRICCIONES: ${JSON.stringify(constraints, null, 2)}

Genera acciones específicas ejecutables como:
- Ajustar bids en campañas
- Reordenar inventario
- Pausar campañas
- Cambiar precios
- Optimizar landing pages

Para cada acción incluye:
- Tipo de acción
- Plataforma objetivo
- Parámetros específicos
- Impacto esperado

También incluye un plan de reversión.

Responde en formato JSON:
{
  "actions": [
    {
      "type": "adjust_bid|reorder_inventory|pause_campaign|change_price|custom",
      "platform": "meta-ads|google-ads|shopify|custom",
      "parameters": {},
      "estimatedImpact": "descripción del impacto esperado"
    }
  ],
  "expectedImpact": "resumen del impacto total esperado",
  "rollbackPlan": "plan para revertir cambios si es necesario"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        actions: ExecutionAction[];
        expectedImpact: string;
        rollbackPlan: string;
      };
    } catch {
      return {
        actions: [],
        expectedImpact: response,
        rollbackPlan: 'Revertir manualmente todos los cambios',
      };
    }
  }

  /**
   * Valida una acción antes de ejecutarla
   */
  async validateAction(action: ExecutionAction): Promise<{
    valid: boolean;
    risks: string[];
    recommendations: string[];
  }> {
    const prompt = `Valida la siguiente acción de ejecución:

ACCIÓN:
${JSON.stringify(action, null, 2)}

Evalúa:
1. Si la acción es válida y segura
2. Riesgos potenciales
3. Recomendaciones de implementación

Responde en formato JSON:
{
  "valid": true/false,
  "risks": ["riesgo 1", "riesgo 2"],
  "recommendations": ["rec 1", "rec 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        valid: boolean;
        risks: string[];
        recommendations: string[];
      };
    } catch {
      return {
        valid: false,
        risks: [response],
        recommendations: [],
      };
    }
  }
}
