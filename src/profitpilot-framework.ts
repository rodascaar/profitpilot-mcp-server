/**
 * ProfitPilot Framework - Multi-Agent Business Intelligence Architecture
 * Framework especializado para E-commerce que extiende QUORUM
 */
import type {
  AgentResult,
  AgentRole,
  BusinessMetrics,
  BusinessRole,
  ChannelMetrics,
  ComplexityLevel,
  ConstraintAnalysis,
  CustomerSegment,
  ExecutionAction,
  ProfitPilotConfig,
  QuorumPipelineOptions,
  ScenarioParameters,
  ScenarioResult,
} from './types.js';
import { QuorumFramework } from './quorum-framework.js';
import { LLMClient, LMStudioClient } from './llm-client.js';

export class ProfitPilotFramework extends QuorumFramework {
  private profitPilotConfig: ProfitPilotConfig['profitpilot'];
  protected client: LLMClient;

  constructor(client: LLMClient, config: ProfitPilotConfig) {
    super(client, config);
    this.profitPilotConfig = config.profitpilot;
    this.client = client;
  }

  // ═══════════════════════════════════════════════════════════════
  // BUSINESS ROLE ROUTING
  // ═══════════════════════════════════════════════════════════════

  getAgentsForRole(businessRole: BusinessRole): AgentRole[] {
    return this.profitPilotConfig.businessRoles[businessRole] || [];
  }

  async analyzeByRole(
    problem: string,
    businessRole: BusinessRole,
    options?: QuorumPipelineOptions
  ): Promise<{
    response: string;
    complexity: ComplexityLevel;
    steps: string[];
    agentsUsed: AgentRole[];
  }> {
    const agents = this.getAgentsForRole(businessRole);
    
    if (options?.verbose) {
      console.error(`👤 Rol de negocio: ${businessRole.toUpperCase()}`);
      console.error(`🤖 Agentes asignados: ${agents.join(', ')}`);
    }

    // Estimate complexity
    const complexity = await this.estimateComplexity(problem);
    
    // Get relevant agents based on complexity
    const relevantAgents: AgentRole[] = agents.length > 0 ? agents : ['data-intelligence', 'revenue'];
    
    // Decompose problem
    const subtasks = await this.decompose(problem, 3);
    
    // Run agent pool with business role agents
    const results: AgentResult[] = [];
    for (const subtask of subtasks) {
      for (const agent of relevantAgents) {
        const result = await this.runAgent(agent, subtask, options);
        results.push(result);
      }
    }
    
    // Synthesize with business role context
    const synthesized = await this.synthesizeWithRole(results, problem, businessRole);
    
    // Verify
    const verification = await this.verify(synthesized, problem);
    
    return {
      response: synthesized,
      complexity,
      steps: [
        `👤 Rol: ${businessRole.toUpperCase()}`,
        `🤖 Agentes: ${relevantAgents.join(', ')}`,
        `📊 Complejidad: ${complexity.toUpperCase()}`,
        `✅ Verificación: ${verification.approved ? 'APROBADO' : 'RECHAZADO'}`,
      ],
      agentsUsed: relevantAgents,
    };
  }

  private async synthesizeWithRole(
    agentResults: AgentResult[],
    problem: string,
    businessRole: BusinessRole
  ): Promise<string> {
    const formatted = agentResults.map(r => 
      `[${r.role.toUpperCase()}]:\n${r.output}`
    ).join('\n\n');

    const roleContext = this.getRoleContext(businessRole);

    const prompt = `Eres un asesor de negocio experto respondiendo a un ${roleContext.title}.

CONTEXTO DEL ROL:
${roleContext.context}

FOCUS PRINCIPAL:
${roleContext.focus}

PERSPECTIVAS DE AGENTES:
${formatted}

PROBLEMA ORIGINAL: ${problem}

INSTRUCCIONES:
1. Sintetiza las perspectivas de los agentes en una recomendación clara y accionable.
2. Responde directamente a las preocupaciones de un ${roleContext.title}.
3. Incluye métricas cuantificables cuando sea posible.
4. Identifica riesgos y tradeoffs.
5. Propone próximos pasos específicos.

FORMATO DE RESPUESTA:
## 📌 RECOMENDACIÓN PRINCIPAL
[Breve recomendación directa]

## 📊 IMPACTO CUANTIFICADO
[Métricas clave con números]

## ⚠️ RIESGOS Y TRADEOFFS
[Riesgos identificados y cómo mitigarlos]

## 🚀 PRÓXIMOS PASOS
[3-5 pasos accionables específicos]`;

    return await this.client.chatWithPrompt(prompt);
  }

  private getRoleContext(businessRole: BusinessRole): {
    title: string;
    context: string;
    focus: string;
  } {
    const contexts: Record<BusinessRole, { title: string; context: string; focus: string }> = {
      ceo: {
        title: 'CEO / Founder',
        context: 'El CEO piensa en crecimiento year-over-year, market share y márgenes. Quiere respuestas con impacto en revenue y margen, no métricas operativas.',
        focus: 'Impacto en revenue, margen, crecimiento sostenible y ROI de decisiones estratégicas.',
      },
      cmo: {
        title: 'CMO / Director de Marketing',
        context: 'El CMO necesita justificar presupuesto de ads, entender LTV real por canal y optimizar ad spend.',
        focus: 'ROAS, LTV, CAC, optimización de canales y justificación de presupuesto.',
      },
      ecommerce: {
        title: 'Director de Ecommerce',
        context: 'El Director de Ecommerce gestiona el sitio, canales de venta y estrategia digital simultáneamente.',
        focus: 'Conversión, funnel optimization, UX y sincronización de inventario con ventas.',
      },
      operations: {
        title: 'Operations / Supply Chain Manager',
        context: 'El Operations Manager gestiona inventario, forecasting y logística.',
        focus: 'Stock levels, lead times, dead stock y fill rate.',
      },
      growth: {
        title: 'Growth / Performance Marketer',
        context: 'El Growth Marketer se enfoca en adquirir clientes de forma rentable.',
        focus: 'CPA, escalabilidad de campañas que funcionan y optimización de ad spend.',
      },
      cfo: {
        title: 'CFO / Finanzas',
        context: 'El CFO aprueba el presupuesto y se enfoca en cash flow, working capital y payback period.',
        focus: 'Cash flow proyectado, impacto en capital de trabajo, payback period y rentabilidad.',
      },
    };

    return contexts[businessRole];
  }

  // ═══════════════════════════════════════════════════════════════
  // SPECIALIZED ANALYSIS METHODS
  // ═══════════════════════════════════════════════════════════════

  async analyzeRevenue(timeframe: string, channels?: string[]): Promise<{
    summary: string;
    metrics: ChannelMetrics[];
    recommendations: string[];
  }> {
    const prompt = `Analiza el revenue y márgenes del ecommerce para el período: ${timeframe}${channels ? `\nCanales: ${channels.join(', ')}` : ''}.

Genera un análisis que incluya:
1. Revenue total y tendencia
2. Margen por canal
3. LTV y CAC por canal
4. ROAS por canal
5. Identificación de canales sub/sobre-optimizados

Responde en formato JSON con la siguiente estructura:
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
  "recommendations": ["recomendación 1", "recomendación 2", "recomendación 3"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      const parsed = JSON.parse(response) as {
        summary: string;
        metrics: ChannelMetrics[];
        recommendations: string[];
      };
      return parsed;
    } catch {
      return {
        summary: response,
        metrics: [],
        recommendations: [],
      };
    }
  }

  async analyzeScenarios(parameters: ScenarioParameters): Promise<ScenarioResult[]> {
    const prompt = `Simula escenarios de negocio para un ecommerce.

TIPO DE ESCENARIO: ${parameters.type}
PARÁMETROS: ${JSON.stringify(parameters)}

Genera 3-5 escenarios diferentes con:
1. Impacto en revenue
2. Impacto en margen
3. Impacto en cash flow
4. Nivel de riesgo (low/medium/high)
5. Recomendaciones específicas

Responde en formato JSON con la siguiente estructura:
[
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
]`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      const parsed = JSON.parse(response) as ScenarioResult[];
      return parsed;
    } catch {
      return [];
    }
  }

  async analyzeConstraints(): Promise<ConstraintAnalysis[]> {
    const prompt = `Analiza los cuellos de botella globales en un ecommerce usando Teoría de Restricciones.

Identifica:
1. El cuello de botella principal (marketing, inventario, logística, checkout, etc.)
2. Impacto en el negocio
3. Prioridad de resolución
4. Acción requerida

Responde en formato JSON con la siguiente estructura:
[
  {
    "bottleneck": "área de cuello de botella",
    "impact": "descripción del impacto",
    "priority": 1-10,
    "actionRequired": "acción específica requerida"
  }
]`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      const parsed = JSON.parse(response) as ConstraintAnalysis[];
      return parsed;
    } catch {
      return [];
    }
  }

  async optimize(target: string, constraints: Record<string, unknown>): Promise<{
    actions: ExecutionAction[];
    expectedImpact: string;
  }> {
    const prompt = `Genera acciones de optimización para un ecommerce.

OBJETIVO: ${target}
RESTRICCIONES: ${JSON.stringify(constraints)}

Genera acciones específicas ejecutables como:
- Ajustar bids en campañas
- Reordenar inventario
- Pausar campañas
- Cambiar precios
- Optimizar landing pages

Responde en formato JSON con la siguiente estructura:
{
  "actions": [
    {
      "type": "adjust_bid|reorder_inventory|pause_campaign|change_price|custom",
      "platform": "meta-ads|google-ads|shopify|custom",
      "parameters": {},
      "estimatedImpact": "descripción del impacto esperado"
    }
  ],
  "expectedImpact": "resumen del impacto total esperado"
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      const parsed = JSON.parse(response) as {
        actions: ExecutionAction[];
        expectedImpact: string;
      };
      return parsed;
    } catch {
      return {
        actions: [],
        expectedImpact: response,
      };
    }
  }

  async analyzeCustomerSegments(): Promise<CustomerSegment[]> {
    const prompt = `Analiza segmentos de clientes de un ecommerce.

Identifica:
1. Segmentos principales (value, churn risk, new, etc.)
2. Tamaño de cada segmento
3. LTV promedio
4. Riesgo de churn
5. Recomendaciones específicas por segmento

Responde en formato JSON con la siguiente estructura:
[
  {
    "segment": "nombre del segmento",
    "size": 0,
    "ltv": 0,
    "churnRisk": 0,
    "recommendations": ["rec 1", "rec 2"]
  }
]`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      const parsed = JSON.parse(response) as CustomerSegment[];
      return parsed;
    } catch {
      return [];
    }
  }
}
