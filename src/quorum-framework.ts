/**
 * QUORUM Framework - Multi-Agent Reasoning Architecture
 * Implementación del sistema multi-agente inspirado en GPT-5.2 Pro, Grok 4 Heavy y Gemini 3 Deep Think
 */
import type {
  AgentConfig,
  AgentResult,
  AgentRole,
  ComplexityLevel,
  DeepReasoningConfig,
  DeepReasoningResult,
  ReflectionState,
  ThoughtIteration,
  EffortConfig,
  QuorumConfig,
  QuorumPipelineOptions,
  VerificationResult,
  ReasoningMode,
  ReasoningConfig,
  ProgrammaticAnalysis,
  HybridReasoningResult,
} from './types.js';
import { LLMClient, LMStudioClient } from './llm-client.js';

export class QuorumFramework {
  protected client: LLMClient;
  protected config: QuorumConfig;

  constructor(client: LLMClient, config: QuorumConfig) {
    this.client = client;
    this.config = config;
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 0: EFFORT ROUTER (GPT-5.2 Pro: reasoning.effort)
  // ═══════════════════════════════════════════════════════════════

  async estimateComplexity(problem: string): Promise<ComplexityLevel> {
    const prompt = `Clasifica la dificultad del siguiente problema de negocio en:
TÁCTICA (decisión rápida, impacto inmediato),
OPERACIONAL (requiere análisis de datos, impacto medio plazo),
ESTRATÉGICA (afecta el negocio a largo plazo, requiere múltiples perspectivas).

Solo responde con una de esas palabras.

Problema: ${problem}`;

    const result = await this.client.chatWithPrompt(prompt, { temperature: 0.1 });
    const upperResult = result.toUpperCase();

    const levels: { key: string; value: ComplexityLevel }[] = [
      { key: 'ESTRATÉGICA', value: 'strategic' },
      { key: 'OPERACIONAL', value: 'operational' },
      { key: 'TÁCTICA', value: 'tactical' },
    ];

    for (const level of levels) {
      if (upperResult.includes(level.key)) {
        return level.value;
      }
    }
    return 'operational';
  }

  getEffortConfig(level: ComplexityLevel): AgentConfig {
    return this.config.quorum.effortRouter[level];
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 1: DECOMPOSER (GPT-5.2 Pro style)
  // ═══════════════════════════════════════════════════════════════

  async decompose(problem: string, n: number = 3): Promise<string[]> {
    const prompt = `Descompón el siguiente problema de negocio en exactamente ${n} sub-tareas
independientes y numeradas. Máximo 2 líneas cada una.
Solo las sub-tareas, sin explicaciones adicionales.

PROBLEMA: ${problem}`;

    const response = await this.client.chatWithPrompt(prompt);
    const lines = response
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    const subtasks = lines.filter(
      l => l[0]?.match(/\d/) || l[0] === '•' || l[0] === '-'
    );

    return subtasks.length > 0 ? subtasks.slice(0, n) : [problem];
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 2: AGENT POOL (Grok 4 Heavy style)
  // ═══════════════════════════════════════════════════════════════

  async runAgent(role: AgentRole, subtask: string, options?: QuorumPipelineOptions): Promise<AgentResult> {
    const roleInstruction = this.config.quorum.agentRoles[role];
    const prompt = `Rol: ${roleInstruction}

Tarea: ${subtask}

Responde de forma concisa, estructurada y técnicamente precisa.
Máximo 300 palabras.`;

    const output = await this.client.chatWithPrompt(prompt, {
      model: options?.model,
      temperature: options?.temperature,
      maxTokens: options?.maxTokens,
    });

    return { role, output, subtask };
  }

  async agentPool(subtasks: string[], agents: AgentRole[], options?: QuorumPipelineOptions): Promise<AgentResult[]> {
    const results: AgentResult[] = [];

    for (const subtask of subtasks) {
      for (const agent of agents) {
        const result = await this.runAgent(agent, subtask, options);
        results.push(result);
      }
    }

    return results;
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 3: SYNTHESIS ENGINE (Gemini 3 Deep Think style)
  // ═══════════════════════════════════════════════════════════════

  async synthesize(agentResults: AgentResult[], problem: string): Promise<string> {
    const formatted = agentResults.map(r => 
      `[${r.role.toUpperCase()} | '${r.subtask.substring(0, 50)}'...]:\n${r.output}`
    ).join('\n\n');

    const prompt = `Tienes perspectivas de múltiples agentes sobre un problema de negocio:

${formatted}

PROBLEMA ORIGINAL: ${problem}

INSTRUCCIONES (Balanced Prompting — Gemini Deep Think):
1. Identifica los puntos de CONSENSO entre los agentes.
2. Resuelve las CONTRADICCIONES usando razonamiento lógico.
3. Considera simultáneamente:
   - ¿Por qué la respuesta PODRÍA ser correcta?
   - ¿Por qué PODRÍA estar equivocada?
4. Produce una respuesta final unificada, completa y precisa.

Solo la respuesta final sintetizada, sin meta-comentarios.`;

    return await this.client.chatWithPrompt(prompt);
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 4: VERIFICATION PASS (GPT-5.2 Pro style)
  // ═══════════════════════════════════════════════════════════════

  async verify(response: string, problem: string): Promise<VerificationResult> {
    const prompt = `Revisa la siguiente respuesta generada para un problema de negocio:

RESPUESTA: ${response}
PREGUNTA ORIGINAL: ${problem}

Puntúa del 1 al 10 cada dimensión:
- Impacto financiero: X/10
- Viabilidad operativa: X/10
- Riesgo mitigado: X/10
- Consistencia estratégica: X/10

PUNTAJE PROMEDIO: X/10
VEREDICTO: APROBADO (promedio >= 7) o RECHAZADO (promedio < 7)
PROBLEMAS ESPECÍFICOS (solo si rechazado): lista`;

    const result = await this.client.chatWithPrompt(prompt, { temperature: 0.1 });
    const approved = result.toUpperCase().includes('APROBADO');
    
    // Extraer scores si están disponibles
    const scores = this.extractScores(result);

    return { approved, feedback: result, response, scores };
  }

  private extractScores(text: string): VerificationResult['scores'] {
    const scoreRegex = /(\w+)\s*:\s*(\d+(?:\.\d+)?)/g;
    const matches = [...text.matchAll(scoreRegex)];
    
    if (matches.length === 0) return undefined;

    const scores: Record<string, number> = {};
    for (const match of matches) {
      scores[match[1]] = parseFloat(match[2]);
    }

    const average = Object.values(scores).reduce((a, b) => a + b, 0) / Object.values(scores).length;

    return {
      financialImpact: scores['Impacto financiero'] || 0,
      operationalViability: scores['Viabilidad operativa'] || 0,
      riskMitigation: scores['Riesgo mitigado'] || 0,
      strategicConsistency: scores['Consistencia estratégica'] || 0,
      average,
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // LAYER 5: DEEP REASONING / AUTO-REFLECTION (Chain of Thought)
  // Inspirado en OpenAI o1/o3, GPT-5.2 Pro reasoning.effort
  // ═══════════════════════════════════════════════════════════════

  /**
   * Sistema de auto-reflexión con bucle de pensamiento
   * El agente se hace preguntas a sí mismo hasta llegar a una conclusión sólida
   */
  async deepReasoning(
    problem: string,
    config?: Partial<DeepReasoningConfig>
  ): Promise<DeepReasoningResult> {
    const reasoningConfig: DeepReasoningConfig = {
      maxIterations: config?.maxIterations ?? 5,
      minConfidence: config?.minConfidence ?? 0.7,
      enableSelfCritique: config?.enableSelfCritique ?? true,
      enableApproachChange: config?.enableApproachChange ?? true,
      verbose: config?.verbose ?? false,
    };

    const thoughtProcess: ThoughtIteration[] = [];
    let currentContext = '';
    let approach = 'inicial';
    let approachChanges = 0;
    let iteration = 0;

    while (iteration < reasoningConfig.maxIterations) {
      iteration++;

      // 1. Generar pensamiento actual
      const thoughtPrompt = currentContext
        ? `PROBLEMA ORIGINAL: ${problem}

CONTEXTO ACUMULADO (iteraciones anteriores):
${currentContext}

ENFOQUE ACTUAL: ${approach}

Tu tarea: Basándote en el contexto acumulado, genera tu siguiente pensamiento o pregunta.
- Si necesitas más información, formula una pregunta específica.
- Si tienes suficiente información, genera una respuesta preliminar.
- Si estás dando vueltas en círculos, sugiere un cambio de enfoque.

Sé conciso y directo.`
        : `PROBLEMA: ${problem}

Tu tarea: Analiza este problema y genera tu primer pensamiento.
- ¿Qué información necesitas para resolverlo?
- ¿Cuál es tu enfoque inicial?

Sé conciso y directo.`;

      const thought = await this.client.chatWithPrompt(thoughtPrompt, { temperature: 0.7 });

      // 2. Verificar estado de reflexión
      const stateCheck = await this.client.chatWithPrompt(
        `PENSAMIENTO: ${thought}

PROBLEMA ORIGINAL: ${problem}

Clasifica el estado de este pensamiento en una de estas categorías:
- SUFICIENTE: Tengo toda la información necesaria para resolver el problema
- PROGRESANDO: Estoy avanzando hacia una solución pero necesito más información
- ESTANCADO: Estoy dando vueltas en círculos o no estoy progresando

Responde solo con una de esas palabras.`,
        { temperature: 0.1 }
      );

      const state = this.parseReflectionState(stateCheck);

      // 3. Extraer información adicional (si es necesario)
      let question: string | undefined;
      let answer: string | undefined;
      let missingInfo: string[] = [];

      if (state === 'progressing') {
        const questionExtraction = await this.client.chatWithPrompt(
          `PENSAMIENTO: ${thought}

Extrae cualquier pregunta o información que necesites obtener.
Si no hay preguntas específicas, responde "NINGUNA".`,
          { temperature: 0.3 }
        );

        if (!questionExtraction.toUpperCase().includes('NINGUNA')) {
          question = questionExtraction;

          // Responder la pregunta generada
          const answerPrompt = `PREGUNTA: ${question}

PROBLEMA ORIGINAL: ${problem}

Responde esta pregunta de forma clara y concisa.`;
          answer = await this.client.chatWithPrompt(answerPrompt, { temperature: 0.5 });

          // Extraer información faltante
          const missingInfoExtraction = await this.client.chatWithPrompt(
            `PENSAMIENTO: ${thought}
RESPUESTA: ${answer}

Lista la información que aún falta para resolver completamente el problema.
Si no falta nada, responde "NINGUNA". Separa cada item con una coma.`,
            { temperature: 0.3 }
          );

          if (!missingInfoExtraction.toUpperCase().includes('NINGUNA')) {
            missingInfo = missingInfoExtraction.split(',').map(s => s.trim()).filter(s => s.length > 0);
          }
        }
      }

      // 4. Auto-crítica (si está habilitado)
      let confidence = 0.5;
      if (reasoningConfig.enableSelfCritique) {
        const critiquePrompt = `PENSAMIENTO: ${thought}
${answer ? `RESPUESTA: ${answer}` : ''}

PROBLEMA ORIGINAL: ${problem}

Evalúa la calidad de este pensamiento/respuesta del 1 al 10.
Considera:
- Precisión y relevancia
- Completitud de la información
- Lógica y coherencia

Responde solo con un número del 1 al 10.`;

        const critique = await this.client.chatWithPrompt(critiquePrompt, { temperature: 0.1 });
        confidence = parseInt(critique.trim()) / 10;
      }

      // 5. Crear iteración de pensamiento
      const thoughtIteration: ThoughtIteration = {
        iteration,
        thought,
        question,
        answer,
        reflectionState: state,
        timestamp: new Date(),
        metadata: {
          approach,
          confidence,
          missingInfo: missingInfo.length > 0 ? missingInfo : undefined,
        },
      };

      thoughtProcess.push(thoughtIteration);

      if (reasoningConfig.verbose) {
        console.error(`\n🧠 Iteración ${iteration}/${reasoningConfig.maxIterations}`);
        console.error(`   Estado: ${state.toUpperCase()}`);
        console.error(`   Confianza: ${(confidence * 100).toFixed(0)}%`);
        console.error(`   Enfoque: ${approach}`);
        if (question) console.error(`   Pregunta: ${question}`);
      }

      // 6. Verificar si tenemos suficiente información
      if (state === 'sufficient' && confidence >= reasoningConfig.minConfidence) {
        if (reasoningConfig.verbose) {
          console.error(`\n✅ Suficiente información alcanzada con confianza ${(confidence * 100).toFixed(0)}%`);
        }
        break;
      }

      // 7. Cambio de enfoque si está estancado
      if (state === 'stuck' && reasoningConfig.enableApproachChange) {
        const newApproachPrompt = `PROBLEMA ORIGINAL: ${problem}

RAZONAMIENTO ACTUAL (estancado):
${thoughtProcess.map(t => `Iteración ${t.iteration}: ${t.thought}`).join('\n\n')}

Sugiere un enfoque completamente diferente para resolver este problema.
Sé específico y conciso.`;

        const newApproach = await this.client.chatWithPrompt(newApproachPrompt, { temperature: 0.8 });
        approach = newApproach.substring(0, 100); // Limitar longitud
        approachChanges++;
        currentContext = `NUEVO ENFOQUE (${approachChanges}): ${newApproach}`;

        if (reasoningConfig.verbose) {
          console.error(`\n🔄 Cambio de enfoque #${approachChanges}: ${approach}`);
        }
      } else {
        // 8. Acumular contexto para la siguiente iteración
        currentContext += `\n\n--- Iteración ${iteration} ---\n`;
        currentContext += `Pensamiento: ${thought}\n`;
        if (question) currentContext += `Pregunta: ${question}\n`;
        if (answer) currentContext += `Respuesta: ${answer}\n`;
        currentContext += `Estado: ${state}\n`;
        currentContext += `Confianza: ${(confidence * 100).toFixed(0)}%\n`;
      }
    }

    // 9. Generar respuesta final
    const finalPrompt = `PROBLEMA ORIGINAL: ${problem}

RAZONAMIENTO COMPLETO (${iteration} iteraciones):
${thoughtProcess.map(t =>
  `Iteración ${t.iteration} [${t.reflectionState.toUpperCase()}]:
  Pensamiento: ${t.thought}
  ${t.question ? `Pregunta: ${t.question}\n  Respuesta: ${t.answer}` : ''}
  Confianza: ${(t.metadata?.confidence ?? 0) * 100}%
  Enfoque: ${t.metadata?.approach || 'N/A'}`
).join('\n\n')}

Genera la respuesta final basada en todo el razonamiento anterior.
La respuesta debe ser:
1. Completa y bien estructurada
2. Directamente relacionada con el problema original
3. Basada en las conclusiones del proceso de razonamiento

Proporciona solo la respuesta final, sin meta-comentarios.`;

    const finalAnswer = await this.client.chatWithPrompt(finalPrompt, { temperature: 0.5 });

    // 10. Generar resumen
    const summaryPrompt = `PROBLEMA ORIGINAL: ${problem}
RESPUESTA FINAL: ${finalAnswer}

RAZONAMIENTO COMPLETO:
${thoughtProcess.map(t => t.thought).join('\n\n')}

Genera un resumen conciso que incluya:
1. INSIGHTS CLAVE: Lista los 3-5 insights más importantes del proceso de razonamiento
2. INFORMACIÓN FALTANTE: Lista cualquier información que aún sea necesaria (o "NINGUNA")
3. ENFOQUE UTILIZADO: Describe brevemente el enfoque final utilizado

Formato:
INSIGHTS CLAVE:
- [insight 1]
- [insight 2]
...

INFORMACIÓN FALTANTE:
- [info 1]
- [info 2]
...

ENFOQUE UTILIZADO:
[descripción]`;

    const summaryText = await this.client.chatWithPrompt(summaryPrompt, { temperature: 0.3 });

    const summary = this.parseSummary(summaryText);

    return {
      finalAnswer,
      thoughtProcess,
      iterations: iteration,
      finalConfidence: thoughtProcess[thoughtProcess.length - 1]?.metadata?.confidence ?? 0,
      approachChanges,
      summary: {
        originalProblem: problem,
        ...summary,
      },
    };
  }

  private parseReflectionState(text: string): ReflectionState {
    const upper = text.toUpperCase();
    if (upper.includes('SUFICIENTE')) return 'sufficient';
    if (upper.includes('ESTANCADO')) return 'stuck';
    return 'progressing';
  }

  private parseSummary(text: string): Omit<DeepReasoningResult['summary'], 'originalProblem'> {
    const lines = text.split('\n').map(l => l.trim());
    const keyInsights: string[] = [];
    const informationGaps: string[] = [];
    let approachUsed = '';

    let currentSection = '';
    for (const line of lines) {
      if (line.toUpperCase().includes('INSIGHTS CLAVE')) {
        currentSection = 'insights';
      } else if (line.toUpperCase().includes('INFORMACIÓN FALTANTE')) {
        currentSection = 'gaps';
      } else if (line.toUpperCase().includes('ENFOQUE UTILIZADO')) {
        currentSection = 'approach';
      } else if (line.startsWith('-') && currentSection === 'insights') {
        keyInsights.push(line.substring(1).trim());
      } else if (line.startsWith('-') && currentSection === 'gaps') {
        const gap = line.substring(1).trim();
        if (gap.toUpperCase() !== 'NINGUNA') {
          informationGaps.push(gap);
        }
      } else if (currentSection === 'approach' && line.length > 0 && !line.startsWith('-')) {
        approachUsed += line + ' ';
      }
    }

    return {
      keyInsights,
      informationGaps,
      approachUsed: approachUsed.trim(),
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // REASONING MODES
  // ═══════════════════════════════════════════════════════════════

  /**
   * MODE 1: PROGRAMMATIC REASONING
   * Razonamiento basado en reglas, keywords y heurísticas sin usar LLM
   */
  async programmaticReasoning(problem: string): Promise<ProgrammaticAnalysis> {
    const lowerProblem = problem.toLowerCase();
    
    // 1. Análisis de keywords
    const strategicKeywords = ['estrategia', 'largo plazo', 'misión', 'visión', 'plan', 'futuro'];
    const operationalKeywords = ['análisis', 'datos', 'proceso', 'optimizar', 'mejorar', 'eficiencia'];
    const tacticalKeywords = ['precio', 'inmediato', 'rápido', 'decisión', 'acción', 'ahora'];
    
    const keywords: string[] = [];
    let complexity: ComplexityLevel = 'operational';
    
    for (const kw of strategicKeywords) {
      if (lowerProblem.includes(kw)) {
        keywords.push(kw);
        complexity = 'strategic';
      }
    }
    for (const kw of operationalKeywords) {
      if (lowerProblem.includes(kw)) {
        keywords.push(kw);
        if (complexity !== 'strategic') complexity = 'operational';
      }
    }
    for (const kw of tacticalKeywords) {
      if (lowerProblem.includes(kw)) {
        keywords.push(kw);
        if (complexity === 'operational') complexity = 'tactical';
      }
    }
    
    // 2. Detección de patrones
    const patterns: string[] = [];
    
    // Patrones de preguntas simples
    if (/^(cuánto|cuál|qué|dónde|cuándo|cómo|por qué)/i.test(problem)) {
      patterns.push('pregunta_directa');
    }
    
    // Patrones de comparación
    if (/comparar|diferencia|mejor|peor|entre/i.test(problem)) {
      patterns.push('comparación');
    }
    
    // Patrones de cálculo
    if (/calcular|cuánto|total|promedio|porcentaje/i.test(problem)) {
      patterns.push('cálculo');
    }
    
    // Patrones de acción
    if (/debería|puedo|necesito|quiero|hacer/i.test(problem)) {
      patterns.push('acción_requerida');
    }
    
    // 3. Sugerencia de agentes basada en keywords
    const suggestedAgents: AgentRole[] = [];
    
    if (['ingresos', 'revenue', 'margen', 'ltv', 'clv'].some(t => lowerProblem.includes(t))) {
      suggestedAgents.push('revenue');
    }
    if (['análisis', 'datos', 'métricas'].some(t => lowerProblem.includes(t))) {
      suggestedAgents.push('data-intelligence');
    }
    if (['finanzas', 'cash flow', 'capital'].some(t => lowerProblem.includes(t))) {
      suggestedAgents.push('financial');
    }
    if (['competidor', 'mercado', 'precio'].some(t => lowerProblem.includes(t))) {
      suggestedAgents.push('competitor');
    }
    if (['cliente', 'churn', 'comportamiento'].some(t => lowerProblem.includes(t))) {
      suggestedAgents.push('customer');
    }
    
    // 4. Puntaje heurístico (0-1)
    let heuristicScore = 0.5;
    
    // Más keywords = más contexto específico
    heuristicScore += Math.min(keywords.length * 0.05, 0.2);
    
    // Patrones reconocidos aumentan confianza
    heuristicScore += Math.min(patterns.length * 0.05, 0.15);
    
    // Si hay agentes sugeridos, aumentamos confianza
    heuristicScore += Math.min(suggestedAgents.length * 0.05, 0.1);
    
    // Limitar a 0-1
    heuristicScore = Math.min(Math.max(heuristicScore, 0), 1);
    
    // 5. Determinar si se puede resolver sin LLM
    const canResolveWithoutLLM =
      patterns.includes('pregunta_directa') &&
      heuristicScore > 0.7 &&
      suggestedAgents.length > 0;
    
    // 6. Respuesta programática (si aplica)
    let programmaticResponse: string | undefined;
    
    if (canResolveWithoutLLM) {
      programmaticResponse = `Análisis programático del problema:

Complejidad detectada: ${complexity.toUpperCase()}
Keywords identificadas: ${keywords.join(', ') || 'Ninguna'}
Patrones detectados: ${patterns.join(', ') || 'Ninguno'}
Agentes sugeridos: ${suggestedAgents.join(', ') || 'Ninguno'}

Confianza heurística: ${(heuristicScore * 100).toFixed(0)}%

${suggestedAgents.length > 0
  ? `Recomendación: Este problema parece ser manejable por los agentes ${suggestedAgents.join(', ')}. Se recomienda usar el pipeline estándar con estos agentes.`
  : 'Recomendación: Este problema requiere análisis más profundo. Se recomienda usar razonamiento con LLM.'}`;
    }
    
    return {
      complexity,
      keywords,
      patterns,
      heuristicScore,
      suggestedAgents,
      canResolveWithoutLLM,
      programmaticResponse,
    };
  }

  /**
   * MODE 2: HYBRID REASONING
   * Combina razonamiento programático con LLM
   */
  async hybridReasoning(
    problem: string,
    threshold: number = 0.7,
    programmaticFirst: boolean = true
  ): Promise<HybridReasoningResult> {
    let usedLLM = false;
    let response = '';
    let reasoning = '';
    
    // 1. Análisis programático primero
    const programmaticAnalysis = await this.programmaticReasoning(problem);
    
    reasoning += `Análisis programático:\n`;
    reasoning += `- Complejidad: ${programmaticAnalysis.complexity}\n`;
    reasoning += `- Confianza: ${(programmaticAnalysis.heuristicScore * 100).toFixed(0)}%\n`;
    reasoning += `- Agentes sugeridos: ${programmaticAnalysis.suggestedAgents.join(', ') || 'Ninguno'}\n\n`;
    
    // 2. Decidir si usar LLM
    if (programmaticAnalysis.heuristicScore >= threshold && programmaticAnalysis.canResolveWithoutLLM) {
      // Usar respuesta programática
      response = programmaticAnalysis.programmaticResponse || 'No se pudo generar respuesta programática.';
      reasoning += 'Decisión: Usar respuesta programática (confianza alta).\n';
    } else {
      // Usar LLM
      usedLLM = true;
      
      // Construir prompt con contexto del análisis programático
      const llmPrompt = `PROBLEMA: ${problem}

CONTEXTO DEL ANÁLISIS PROGRAMÁTICO:
- Complejidad: ${programmaticAnalysis.complexity}
- Keywords: ${programmaticAnalysis.keywords.join(', ') || 'Ninguna'}
- Patrones: ${programmaticAnalysis.patterns.join(', ') || 'Ninguno'}
- Agentes sugeridos: ${programmaticAnalysis.suggestedAgents.join(', ') || 'Ninguno'}

Por favor, resuelve este problema considerando el contexto proporcionado.`;
      
      response = await this.client.chatWithPrompt(llmPrompt);
      reasoning += 'Decisión: Usar LLM (confianza programática baja o problema complejo).\n';
      reasoning += `Prompt enviado al LLM con contexto del análisis programático.\n`;
    }
    
    return {
      programmaticAnalysis,
      usedLLM,
      response,
      reasoning,
    };
  }

  /**
   * MODE 3: EMBEDDED REASONING
   * Placeholder para modelos embebidos (Transformers.js, ONNX, WebLLM)
   * Nota: Requiere dependencias externas para implementación completa
   */
  async embeddedReasoning(
    problem: string,
    modelType: 'transformersjs' | 'onnx' | 'webllm' = 'transformersjs'
  ): Promise<{
    response: string;
    modelType: string;
    inferenceTime: number;
    note: string;
  }> {
    const startTime = Date.now();
    
    // Placeholder - Implementación real requeriría:
    // - Transformers.js: @xenova/transformers
    // - ONNX: onnxruntime-node
    // - WebLLM: @mlc-ai/web-llm
    
    const note = `El razonamiento embebido requiere dependencias externas.
Para usar modelos embebidos:
- Transformers.js: npm install @xenova/transformers
- ONNX: npm install onnxruntime-node
- WebLLM: npm install @mlc-ai/web-llm

Actualmente usando el cliente LLM estándar como fallback.`;
    
    // Fallback al cliente LLM estándar
    const response = await this.client.chatWithPrompt(problem);
    
    const inferenceTime = Date.now() - startTime;
    
    return {
      response,
      modelType,
      inferenceTime,
      note,
    };
  }

  /**
   * MODE 4: UNIFIED REASONING INTERFACE
   * Punto de entrada único que selecciona el modo apropiado
   */
  async reasonWithMode(
    problem: string,
    mode: ReasoningMode = 'retry',
    config?: ReasoningConfig
  ): Promise<{
    response: string;
    mode: ReasoningMode;
    metadata: unknown;
  }> {
    switch (mode) {
      case 'programmatic':
        const progResult = await this.programmaticReasoning(problem);
        return {
          response: progResult.programmaticResponse || 'No se pudo generar respuesta programática.',
          mode,
          metadata: progResult,
        };
      
      case 'hybrid':
        const hybridResult = await this.hybridReasoning(
          problem,
          config?.hybridConfig?.llmThreshold ?? 0.7,
          config?.hybridConfig?.programmaticFirst ?? true
        );
        return {
          response: hybridResult.response,
          mode,
          metadata: hybridResult,
        };
      
      case 'embedded':
        const embResult = await this.embeddedReasoning(
          problem,
          config?.embeddedConfig?.modelType ?? 'transformersjs'
        );
        return {
          response: embResult.response,
          mode,
          metadata: embResult,
        };
      
      case 'retry':
      default:
        // Usar el pipeline estándar con retries
        const pipelineResult = await this.pipeline(problem, {
          enableDeepReasoning: config?.retryConfig?.enableDeepReasoning,
          deepReasoningConfig: config?.retryConfig?.deepReasoningConfig,
        });
        return {
          response: pipelineResult.response,
          mode,
          metadata: pipelineResult,
        };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // MAIN PIPELINE
  // ═══════════════════════════════════════════════════════════════

  async pipeline(problem: string, options?: QuorumPipelineOptions): Promise<{
    response: string;
    complexity: ComplexityLevel;
    steps: string[];
    verification?: VerificationResult;
    deepReasoning?: DeepReasoningResult;
  }> {
    const steps: string[] = [];
    const verbose = options?.verbose ?? false;
    const useDeepReasoning = options?.enableDeepReasoning ?? false;

    // Step 1: Estimate complexity
    if (verbose) steps.push('🔀 Estimando complejidad del problema...');
    const complexity = await this.estimateComplexity(problem);
    if (verbose) steps.push(`📊 Complejidad: ${complexity.toUpperCase()}`);

    // Step 1.5: Use Deep Reasoning if enabled (for strategic problems)
    if (useDeepReasoning && complexity === 'strategic') {
      if (verbose) steps.push('\n🧠 Iniciando Deep Reasoning (Auto-Reflexión)...');
      const deepReasoningResult = await this.deepReasoning(
        problem,
        {
          ...options?.deepReasoningConfig,
          verbose,
        }
      );

      if (verbose) {
        steps.push(`🧠 Deep Reasoning completado en ${deepReasoningResult.iterations} iteraciones`);
        steps.push(`📊 Confianza final: ${(deepReasoningResult.finalConfidence * 100).toFixed(0)}%`);
        steps.push(`🔄 Cambios de enfoque: ${deepReasoningResult.approachChanges}`);
        if (deepReasoningResult.summary.keyInsights.length > 0) {
          steps.push(`💡 Insights clave: ${deepReasoningResult.summary.keyInsights.slice(0, 3).join(', ')}`);
        }
      }

      return {
        response: deepReasoningResult.finalAnswer,
        complexity,
        steps,
        deepReasoning: deepReasoningResult,
      };
    }

    // Step 2: Get effort config
    const config = this.getEffortConfig(complexity);
    if (verbose) steps.push(`⚙️  Config: ${config.agents.length} agentes, ${config.maxRetries} reintentos`);

    // Step 3: Decompose problem
    if (verbose) steps.push('🔍 Descomponiendo el problema...');
    const subtasks = await this.decompose(problem, config.subtasks);
    if (verbose) steps.push(`📋 ${subtasks.length} sub-tareas identificadas`);

    let currentProblem = problem;
    let bestResponse = '';
    let bestVerification: VerificationResult | undefined;

    // Step 4: Run agent pool with retries
    for (let attempt = 0; attempt < config.maxRetries; attempt++) {
      if (verbose) steps.push(`\n🤖 Agentes en paralelo (intento ${attempt + 1}/${config.maxRetries})...`);
      
      const results = await this.agentPool(subtasks, config.agents, options);

      if (verbose) steps.push('🔀 Sintetizando respuestas...');
      const synthesized = await this.synthesize(results, currentProblem);
      bestResponse = synthesized;

      if (verbose) steps.push('✅ Verificando calidad...');
      const verification = await this.verify(synthesized, currentProblem);
      bestVerification = verification;

      if (verification.approved) {
        if (verbose) steps.push(`\n✅ APROBADO en intento ${attempt + 1}`);
        return {
          response: synthesized,
          complexity,
          steps,
          verification,
        };
      }

      if (verbose) steps.push(`\n⚠️  RECHAZADO. Refinando en siguiente intento...`);

      // Refine problem for next attempt
      currentProblem = `Problema original: ${problem}

Intento anterior rechazado por:
${verification.feedback}

Mejora la respuesta corrigiendo los problemas identificados.`;
    }

    return {
      response: bestResponse,
      complexity,
      steps,
      verification: bestVerification,
    };
  }
}
