/**
 * ProfitPilot MCP Server - Chain of Thought Client
 * Cliente que genera prompts estructurados para razonamiento guiado
 * El servidor inyecta prompts de razonamiento que el cliente MCP debe ejecutar
 * Compatible con cualquier cliente MCP (Claude Desktop, Cursor, etc.)
 */
import type { LLMRequest, LLMResponse } from './types.js';

/**
 * Estructura de un prompt de razonamiento
 */
export interface ReasoningPrompt {
  type: 'reasoning' | 'agent' | 'verification' | 'synthesis';
  step: number;
  totalSteps: number;
  systemPrompt: string;
  userPrompt: string;
  context?: Record<string, unknown>;
  metadata?: {
    role?: string;
    temperature?: number;
    maxTokens?: number;
  };
}

/**
 * Resultado de una operación de razonamiento
 */
export interface ReasoningResult {
  step: number;
  output: string;
  metadata?: Record<string, unknown>;
}

/**
 * ChainOfThoughtClient - Cliente para razonamiento guiado
 * 
 * Este cliente NO hace llamadas HTTP a LLMs externos.
 * En su lugar, genera prompts estructurados que el cliente MCP debe ejecutar.
 * 
 * Flujo:
 * 1. Cliente MCP llama a herramienta del servidor
 * 2. Servidor genera ReasoningPrompt
 * 3. Cliente MCP ejecuta el prompt con su propio modelo
 * 4. Cliente MCP devuelve la respuesta al servidor
 * 5. Servidor puede generar más prompts para continuar el razonamiento
 */
export class ChainOfThoughtClient {
  private reasoningHistory: ReasoningResult[] = [];
  private currentStep = 0;

  /**
   * Genera un prompt de clasificación de complejidad
   */
  generateComplexityPrompt(problem: string): ReasoningPrompt {
    this.currentStep++;
    
    return {
      type: 'reasoning',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un clasificador experto de problemas de negocio de ecommerce.
Tu tarea es clasificar la dificultad del problema en una de estas categorías:

- TÁCTICA: Decisión rápida con impacto inmediato. No requiere análisis profundo de datos.
- OPERACIONAL: Requiere análisis de datos, métricas y consideraciones de impacto medio plazo.
- ESTRATÉGICA: Afecta el negocio a largo plazo, requiere múltiples perspectivas y análisis profundo.

INSTRUCCIONES:
1. Analiza el problema brevemente
2. Clasifica en UNA de las tres categorías
3. Responde SOLO con la palabra de la categoría (TÁCTICA, OPERACIONAL o ESTRATÉGICA)
4. No incluyas explicaciones adicionales`,
      userPrompt: `Clasifica la dificultad del siguiente problema de negocio:

${problem}

Responde solo con una palabra: TÁCTICA, OPERACIONAL o ESTRATÉGICA`,
      metadata: {
        temperature: 0.1,
        maxTokens: 50,
      },
    };
  }

  /**
   * Genera un prompt de descomposición del problema
   */
  generateDecompositionPrompt(problem: string, n: number = 3): ReasoningPrompt {
    this.currentStep++;
    
    return {
      type: 'reasoning',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un experto en descomposición de problemas de negocio de ecommerce.
Tu tarea es dividir un problema complejo en subtareas independientes y manejables.

INSTRUCCIONES:
1. Analiza el problema original
2. Descompón en exactamente ${n} subtareas independientes
3. Cada subtarea debe tener máximo 2 líneas
4. Numera las subtareas (1, 2, 3, ...)
5. No incluyas explicaciones adicionales`,
      userPrompt: `Descompón el siguiente problema de negocio en exactamente ${n} subtareas independientes:

PROBLEMA: ${problem}

Responde solo con las subtareas numeradas:`,
      metadata: {
        temperature: 0.3,
        maxTokens: 300,
      },
    };
  }

  /**
   * Genera un prompt para ejecutar un agente especializado
   */
  generateAgentPrompt(role: string, roleInstruction: string, subtask: string): ReasoningPrompt {
    this.currentStep++;
    
    return {
      type: 'agent',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un agente especializado en inteligencia de negocio de ecommerce.

TU ROL: ${roleInstruction}

INSTRUCCIONES:
1. Analiza la subtarea asignada
2. Aplica tu expertise específico según tu rol
3. Proporciona un análisis detallado y accionable
4. Incluye métricas, KPIs o datos específicos cuando sea relevante
5. Sé conciso pero completo

FORMATO DE RESPUESTA:
- Análisis: [tu análisis]
- Insights: [insights clave]
- Recomendaciones: [recomendaciones específicas]`,
      userPrompt: `SUBTAREA: ${subtask}

Ejecuta tu rol y proporciona un análisis completo:`,
      metadata: {
        role,
        temperature: 0.7,
        maxTokens: 2000,
      },
    };
  }

  /**
   * Genera un prompt de verificación de calidad
   */
  generateVerificationPrompt(
    problem: string,
    responses: Array<{ role: string; output: string }>,
    dimensions: string[]
  ): ReasoningPrompt {
    this.currentStep++;
    
    const responsesText = responses
      .map((r, i) => `AGENTE ${i + 1} (${r.role}):\n${r.output}`)
      .join('\n\n');

    return {
      type: 'verification',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un evaluador de calidad experto en análisis de negocio de ecommerce.
Tu tarea es verificar la calidad de las respuestas de múltiples agentes especializados.

DIMENSIONES DE EVALUACIÓN:
${dimensions.map((d, i) => `${i + 1}. ${d}`).join('\n')}

INSTRUCCIONES:
1. Analiza cada respuesta de agente
2. Evalúa cada dimensión en una escala del 1 al 10
3. Calcula el promedio
4. Determina si la respuesta es aprobada (promedio >= 7)
5. Proporciona feedback constructivo si no está aprobada

FORMATO DE RESPUESTA:
- Puntajes:
  - [Dimensión 1]: X/10
  - [Dimensión 2]: X/10
  - ...
- Promedio: X/10
- Aprobado: [SÍ/NO]
- Feedback: [tu feedback]`,
      userPrompt: `PROBLEMA ORIGINAL: ${problem}

RESPUESTAS DE LOS AGENTES:
${responsesText}

Evalúa la calidad de las respuestas:`,
      metadata: {
        temperature: 0.3,
        maxTokens: 1000,
      },
    };
  }

  /**
   * Genera un prompt de síntesis final
   */
  generateSynthesisPrompt(
    problem: string,
    responses: Array<{ role: string; output: string }>,
    businessRole: string
  ): ReasoningPrompt {
    this.currentStep++;
    
    const responsesText = responses
      .map((r, i) => `AGENTE ${i + 1} (${r.role}):\n${r.output}`)
      .join('\n\n');

    return {
      type: 'synthesis',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un estratega de negocio experto en ecommerce.
Tu tarea es sintetizar los análisis de múltiples agentes especializados en una respuesta coherente y accionable.

TU ROL: ${businessRole.toUpperCase()} (Chief Marketing Officer, CEO, etc.)

INSTRUCCIONES:
1. Analiza todas las respuestas de los agentes
2. Identifica insights clave y patrones
3. Sintetiza en una respuesta coherente
4. Prioriza acciones según impacto y urgencia
5. Incluye métricas específicas y KPIs a monitorear
6. Proporciona un plan de acción claro

FORMATO DE RESPUESTA:
## Análisis de la Situación
[Descripción clara del problema y su contexto]

## Causa Raíz
[Identificación de la causa principal]

## Plan de Acción Inmediato
1. [Acción 1] - Prioridad: [Alta/Media/Baja] - Impacto esperado
2. [Acción 2] - Prioridad: [Alta/Media/Baja] - Impacto esperado
3. ...

## Métricas a Monitorear
- [Métrica 1]: [Valor objetivo]
- [Métrica 2]: [Valor objetivo]
- ...

## Recomendaciones Estratégicas
[Recomendaciones de largo plazo]`,
      userPrompt: `PROBLEMA: ${problem}

ANÁLISIS DE LOS AGENTES:
${responsesText}

Sintetiza estos análisis en una respuesta coherente y accionable para un ${businessRole}:`,
      metadata: {
        temperature: 0.6,
        maxTokens: 3000,
      },
    };
  }

  /**
   * Genera un prompt de autorreflexión (deep reasoning)
   */
  generateReflectionPrompt(
    previousThoughts: string[],
    feedback?: string
  ): ReasoningPrompt {
    this.currentStep++;
    
    const thoughtsText = previousThoughts
      .map((t, i) => `PENSAMIENTO ${i + 1}:\n${t}`)
      .join('\n\n');

    return {
      type: 'reasoning',
      step: this.currentStep,
      totalSteps: previousThoughts.length + 1,
      systemPrompt: `Eres un sistema de razonamiento profundo con capacidad de autorreflexión.
Tu tarea es reflexionar sobre tus pensamientos anteriores y mejorar tu análisis.

INSTRUCCIONES:
1. Revisa tus pensamientos anteriores críticamente
2. Identifica inconsistencias, lagunas o áreas de mejora
3. Considera el feedback proporcionado (si existe)
4. Genera un pensamiento mejorado que aborde las deficiencias
5. Sé más específico y profundo en tu análisis

FORMATO DE RESPUESTA:
## Reflexión sobre Pensamientos Anteriores
[Análisis crítico de lo que funcionó y qué mejorar]

## Pensamiento Mejorado
[Tu análisis mejorado y más profundo]`,
      userPrompt: `PENSAMIENTOS ANTERIORES:
${thoughtsText}

${feedback ? `FEEDBACK RECIBIDO:\n${feedback}\n\n` : ''}Genera un pensamiento mejorado:`,
      metadata: {
        temperature: 0.8,
        maxTokens: 2000,
      },
    };
  }

  /**
   * Guarda el resultado de un paso de razonamiento
   */
  saveReasoningResult(output: string, metadata?: Record<string, unknown>): void {
    this.reasoningHistory.push({
      step: this.currentStep,
      output,
      metadata,
    });
  }

  /**
   * Obtiene el historial de razonamiento
   */
  getReasoningHistory(): ReasoningResult[] {
    return [...this.reasoningHistory];
  }

  /**
   * Limpia el historial de razonamiento
   */
  clearReasoningHistory(): void {
    this.reasoningHistory = [];
    this.currentStep = 0;
  }

  /**
   * Obtiene el paso actual
   */
  getCurrentStep(): number {
    return this.currentStep;
  }

  /**
   * Genera un prompt de error para cuando falla el razonamiento
   */
  generateErrorPrompt(error: string, context?: string): ReasoningPrompt {
    this.currentStep++;
    
    return {
      type: 'reasoning',
      step: this.currentStep,
      totalSteps: 1,
      systemPrompt: `Eres un sistema de recuperación de errores.
Tu tarea es analizar el error y proporcionar una solución.`,
      userPrompt: `ERROR: ${error}

${context ? `CONTEXTO:\n${context}\n\n` : ''}Analiza el error y proporciona una solución:`,
      metadata: {
        temperature: 0.5,
        maxTokens: 500,
      },
    };
  }
}
