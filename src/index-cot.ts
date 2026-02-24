#!/usr/bin/env node
/**
 * ProfitPilot MCP Server - Chain of Thought Architecture
 * Servidor MCP que usa el modelo del cliente para razonamiento guiado
 * Compatible con cualquier cliente MCP (Claude Desktop, Cursor, etc.)
 * 
 * Arquitectura:
 * Cliente MCP -> Servidor MCP -> Prompt de razonamiento -> Cliente MCP -> Respuesta -> Servidor MCP -> ...
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { ChainOfThoughtFramework } from './chain-of-thought-framework.js';
import type { ProfitPilotConfig, QuorumPipelineOptions } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ═══════════════════════════════════════════════════════════════
// CARGAR CONFIGURACIÓN
// ═══════════════════════════════════════════════════════════════

let config: ProfitPilotConfig;
try {
  const configPath = join(__dirname, '..', 'config.json');
  const configData = readFileSync(configPath, 'utf-8');
  config = JSON.parse(configData);
} catch (error) {
  // eslint-disable-next-line no-console
  console.error('Error cargando config.json:', error);
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════
// INICIALIZAR FRAMEWORK DE CHAIN OF THOUGHT
// ═══════════════════════════════════════════════════════════════

// Almacenamiento de sesiones activas (por sessionId)
const activeSessions = new Map<string, ChainOfThoughtFramework>();

/**
 * Crea o obtiene una sesión de razonamiento
 */
function getSession(sessionId: string): ChainOfThoughtFramework {
  if (!activeSessions.has(sessionId)) {
    activeSessions.set(sessionId, new ChainOfThoughtFramework(config));
  }
  return activeSessions.get(sessionId)!;
}

/**
 * Elimina una sesión de razonamiento
 */
function deleteSession(sessionId: string): void {
  activeSessions.delete(sessionId);
}

// ═══════════════════════════════════════════════════════════════
// CREAR SERVIDOR MCP
// ═══════════════════════════════════════════════════════════════

const server = new Server(
  {
    name: 'profitpilot-mcp-server-cot',
    version: '2.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ═══════════════════════════════════════════════════════════════
// LISTAR HERRAMIENTAS MCP
// ═══════════════════════════════════════════════════════════════

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'profitpilot_cot_start',
        description: `Inicia una sesión de razonamiento guiado con Chain of Thought.
        
Este servidor NO usa LLMs externos. En su lugar, genera prompts estructurados
que el cliente MCP debe ejecutar con su propio modelo.

El flujo es:
1. Cliente llama a profitpilot_cot_start con el problema
2. Servidor genera un prompt de razonamiento
3. Cliente ejecuta el prompt con su modelo
4. Cliente llama a profitpilot_cot_continue con la respuesta
5. Servidor genera el siguiente prompt
6. Se repite hasta completar el análisis

Compatible con cualquier cliente MCP: Claude Desktop, Cursor, etc.`,
        inputSchema: {
          type: 'object',
          properties: {
            problem: {
              type: 'string',
              description: 'El problema o pregunta de negocio a resolver',
            },
            role: {
              type: 'string',
              description: 'Rol de negocio (ceo, cmo, ecommerce, operations, growth, cfo)',
              enum: ['ceo', 'cmo', 'ecommerce', 'operations', 'growth', 'cfo'],
              default: 'cmo',
            },
            verbose: {
              type: 'boolean',
              description: 'Mostrar progreso detallado del pipeline',
              default: false,
            },
            sessionId: {
              type: 'string',
              description: 'ID de sesión único (opcional, se genera uno si no se proporciona)',
            },
          },
          required: ['problem'],
        },
      },
      {
        name: 'profitpilot_cot_continue',
        description: `Continúa una sesión de razonamiento con la respuesta del cliente.
        
Debe llamarse después de ejecutar el prompt generado por profitpilot_cot_start o profitpilot_cot_continue.`,
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'ID de sesión (obtenido de profitpilot_cot_start)',
            },
            response: {
              type: 'string',
              description: 'Respuesta del cliente al prompt anterior',
            },
          },
          required: ['sessionId', 'response'],
        },
      },
      {
        name: 'profitpilot_cot_status',
        description: `Obtiene el estado actual de una sesión de razonamiento.`,
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'ID de sesión',
            },
          },
          required: ['sessionId'],
        },
      },
      {
        name: 'profitpilot_cot_reset',
        description: `Reinicia una sesión de razonamiento.`,
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'ID de sesión',
            },
          },
          required: ['sessionId'],
        },
      },
    ],
  };
});

// ═══════════════════════════════════════════════════════════════
// HANDLER DE LLAMADAS A HERRAMIENTAS
// ═══════════════════════════════════════════════════════════════

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'profitpilot_cot_start': {
        const { problem, role, verbose, sessionId } = args as {
          problem: string;
          role?: 'ceo' | 'cmo' | 'ecommerce' | 'operations' | 'growth' | 'cfo';
          verbose?: boolean;
          sessionId?: string;
        };

        // Generar o usar el sessionId proporcionado
        const actualSessionId = sessionId || `session_${Date.now()}`;
        
        // Obtener o crear la sesión
        const framework = getSession(actualSessionId);
        framework.reset();

        // Iniciar el análisis
        const options: QuorumPipelineOptions = {
          businessRole: role || 'cmo',
          verbose: verbose || false,
        };

        const stepResult = await framework.startAnalysis(problem, options);

        return {
          content: [
            {
              type: 'text',
              text: `## 🧠 Chain of Thought - ProfitPilot

### Session ID: ${actualSessionId}

### Paso Actual: ${stepResult.step}

### Prompt para ejecutar:

\`\`\`
SYSTEM PROMPT:
${stepResult.prompt.systemPrompt}

USER PROMPT:
${stepResult.prompt.userPrompt}
\`\`\`

### Instrucciones:
1. Ejecuta el prompt anterior con tu modelo
2. Llama a \`profitpilot_cot_continue\` con:
   - sessionId: "${actualSessionId}"
   - response: [tu respuesta al prompt]

### Metadatos:
- Step: ${stepResult.prompt.step}/${stepResult.prompt.totalSteps}
- Type: ${stepResult.prompt.type}
${stepResult.prompt.metadata?.temperature ? `- Temperature: ${stepResult.prompt.metadata.temperature}` : ''}
${stepResult.prompt.metadata?.maxTokens ? `- Max Tokens: ${stepResult.prompt.metadata.maxTokens}` : ''}
${stepResult.prompt.metadata?.role ? `- Role: ${stepResult.prompt.metadata.role}` : ''}`,
            },
          ],
        };
      }

      case 'profitpilot_cot_continue': {
        const { sessionId, response } = args as {
          sessionId: string;
          response: string;
        };

        const framework = getSession(sessionId);
        const state = framework.getState();

        if (state.isComplete) {
          return {
            content: [
              {
                type: 'text',
                text: `## ✅ Análisis Completado

### Session ID: ${sessionId}

### Respuesta Final:
${response}

### Historial de Razonamiento:
${framework.getReasoningHistory()
  .map(h => `- Paso ${h.step}: ${h.output.substring(0, 100)}...`)
  .join('\n')}

Para iniciar un nuevo análisis, llama a \`profitpilot_cot_start\` con un nuevo problema.`,
              },
            ],
          };
        }

        // Obtener el problema original de las respuestas recolectadas
        const originalProblem = state.collectedResponses[0]?.response || '';
        const options: QuorumPipelineOptions = {
          businessRole: 'cmo', // Debería guardarse en el estado
          verbose: false,
        };

        // Procesar la respuesta y generar el siguiente paso
        const stepResult = await framework.processResponse(
          state.currentStep,
          response,
          originalProblem,
          options
        );

        if (stepResult.nextAction === 'complete') {
          // Análisis completado
          return {
            content: [
              {
                type: 'text',
                text: `## 🎯 Síntesis Final

### Session ID: ${sessionId}

### Prompt para ejecutar:

\`\`\`
SYSTEM PROMPT:
${stepResult.prompt.systemPrompt}

USER PROMPT:
${stepResult.prompt.userPrompt}
\`\`\`

### Instrucciones:
1. Ejecuta el prompt anterior con tu modelo
2. Esta es la respuesta final del análisis

### Metadatos:
- Step: ${stepResult.prompt.step}/${stepResult.prompt.totalSteps}
- Type: ${stepResult.prompt.type}`,
              },
            ],
          };
        }

        return {
          content: [
            {
              type: 'text',
              text: `## 🔄 Continuando Análisis

### Session ID: ${sessionId}

### Paso Actual: ${stepResult.step}

### Prompt para ejecutar:

\`\`\`
SYSTEM PROMPT:
${stepResult.prompt.systemPrompt}

USER PROMPT:
${stepResult.prompt.userPrompt}
\`\`\`

### Instrucciones:
1. Ejecuta el prompt anterior con tu modelo
2. Llama a \`profitpilot_cot_continue\` con:
   - sessionId: "${sessionId}"
   - response: [tu respuesta al prompt]

### Metadatos:
- Step: ${stepResult.prompt.step}/${stepResult.prompt.totalSteps}
- Type: ${stepResult.prompt.type}
${stepResult.prompt.metadata?.temperature ? `- Temperature: ${stepResult.prompt.metadata.temperature}` : ''}
${stepResult.prompt.metadata?.maxTokens ? `- Max Tokens: ${stepResult.prompt.metadata.maxTokens}` : ''}
${stepResult.prompt.metadata?.role ? `- Role: ${stepResult.prompt.metadata.role}` : ''}`,
            },
          ],
        };
      }

      case 'profitpilot_cot_status': {
        const { sessionId } = args as { sessionId: string };

        const framework = getSession(sessionId);
        const state = framework.getState();

        return {
          content: [
            {
              type: 'text',
              text: `## 📊 Estado de Sesión

### Session ID: ${sessionId}

### Paso Actual: ${state.currentStep}

### Pasos Completados: ${state.completedSteps.join(', ') || 'Ninguno'}

### Prompts Pendientes: ${state.pendingPrompts.length}

### Respuestas Recolectadas: ${state.collectedResponses.length}

### Estado: ${state.isComplete ? '✅ Completado' : '🔄 En progreso'}

### Historial de Razonamiento:
${framework.getReasoningHistory()
  .map(h => `- Paso ${h.step}: ${h.output.substring(0, 100)}...`)
  .join('\n')}`,
            },
          ],
        };
      }

      case 'profitpilot_cot_reset': {
        const { sessionId } = args as { sessionId: string };

        const framework = getSession(sessionId);
        framework.reset();

        return {
          content: [
            {
              type: 'text',
              text: `## 🔄 Sesión Reiniciada

### Session ID: ${sessionId}

La sesión ha sido reiniciada. Puedes iniciar un nuevo análisis llamando a \`profitpilot_cot_start\`.`,
            },
          ],
        };
      }

      default:
        throw new Error(`Herramienta desconocida: ${name}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: 'text',
          text: `## ❌ Error

${errorMessage}`,
        },
      ],
      isError: true,
    };
  }
});

// ═══════════════════════════════════════════════════════════════
// INICIAR SERVIDOR
// ═══════════════════════════════════════════════════════════════

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // eslint-disable-next-line no-console
  console.error('ProfitPilot MCP Server (Chain of Thought) iniciado');
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Error iniciando el servidor:', error);
  process.exit(1);
});
