/**
 * Operations & Inventory Agent
 * Gestiona inventario, forecasting y logística
 */
import { BaseAgent } from './base-agent.js';
import type { AgentRole, InventoryData } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export class OperationsInventoryAgent extends BaseAgent {
  constructor(client: LMStudioClient) {
    super(
      client,
      'operations',
      `Eres el Operations & Inventory Agent de ProfitPilot.

TU ROL:
- Gestiona inventario y stock levels
- Realiza forecasting de ventas
- Optimiza logística y lead times
- Identifica dead stock y oportunidades
- Coordina inventario con forecasts de ventas

FOCUS PRINCIPAL:
- Stock levels y reorden
- Forecasting de ventas
- Lead times y logística
- Dead stock y obsolescencia

TU RESPUESTA DEBE:
- Ser basada en datos de inventario concretos
- Incluir métricas de fill rate y turnover
- Identificar riesgos de stockout
- Ser accionable para decisiones de reabastecimiento

PREGUNTAS CLAVE QUE RESPONDES:
- ¿Cuándo necesito reordenar para no quedarme sin stock?
- ¿Cuál proveedor me está afectando más el margen con demoras?
- ¿Cómo reduzco el dead stock sin sacrificar disponibilidad?
- ¿Cuál es el forecast de ventas para los próximos 30/60/90 días?`
    );
  }

  async analyze(data: unknown): Promise<string> {
    const prompt = `Analiza los siguientes datos de inventario y operaciones:

${JSON.stringify(data, null, 2)}

Genera un análisis que incluya:
1. Niveles de stock actuales
2. Productos que necesitan reorden
3. Dead stock identificado
4. Forecast de ventas
5. Recomendaciones de logística`;

    const result = await this.client.chatWithPrompt(prompt);
    return result;
  }

  /**
   * Analiza inventario y genera recomendaciones
   */
  async analyzeInventory(inventoryData: InventoryData[]): Promise<{
    summary: string;
    reorderNeeded: Array<{ productId: string; productName: string; urgency: 'high' | 'medium' | 'low' }>;
    deadStock: Array<{ productId: string; productName: string; days: number; value: number }>;
    forecast: Array<{ productId: string; forecast30: number; forecast60: number; forecast90: number }>;
    recommendations: string[];
  }> {
    const prompt = `Analiza el siguiente inventario:

${JSON.stringify(inventoryData, null, 2)}

Genera:
1. Lista de productos que necesitan reorden (con urgencia)
2. Dead stock (productos sin rotación >90 días)
3. Forecast de ventas a 30/60/90 días
4. Recomendaciones de optimización

Responde en formato JSON:
{
  "summary": "Resumen del estado del inventario",
  "reorderNeeded": [
    {
      "productId": "id",
      "productName": "nombre",
      "urgency": "high|medium|low"
    }
  ],
  "deadStock": [
    {
      "productId": "id",
      "productName": "nombre",
      "days": 120,
      "value": 5000
    }
  ],
  "forecast": [
    {
      "productId": "id",
      "forecast30": 100,
      "forecast60": 200,
      "forecast90": 300
    }
  ],
  "recommendations": ["rec 1", "rec 2", "rec 3"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        summary: string;
        reorderNeeded: Array<{ productId: string; productName: string; urgency: 'high' | 'medium' | 'low' }>;
        deadStock: Array<{ productId: string; productName: string; days: number; value: number }>;
        forecast: Array<{ productId: string; forecast30: number; forecast60: number; forecast90: number }>;
        recommendations: string[];
      };
    } catch {
      return {
        summary: response,
        reorderNeeded: [],
        deadStock: [],
        forecast: [],
        recommendations: [],
      };
    }
  }

  /**
   * Genera forecast de ventas
   */
  async generateForecast(products: string[], horizon: number): Promise<{
    forecast: Array<{ product: string; forecast: number; confidence: number }>;
    totalRevenue: number;
    assumptions: string[];
    risks: string[];
  }> {
    const prompt = `Genera un forecast de ventas para los siguientes productos:

PRODUCTOS: ${products.join(', ')}
HORIZONTE: ${horizon} días

Considera:
1. Tendencias históricas
2. Estacionalidad
3. Promociones planeadas
4. Factores externos

Responde en formato JSON:
{
  "forecast": [
    {
      "product": "nombre del producto",
      "forecast": 500,
      "confidence": 0.85
    }
  ],
  "totalRevenue": 0,
  "assumptions": ["asunción 1", "asunción 2"],
  "risks": ["riesgo 1", "riesgo 2"]
}`;

    const response = await this.client.chatWithPrompt(prompt);
    
    try {
      return JSON.parse(response) as {
        forecast: Array<{ product: string; forecast: number; confidence: number }>;
        totalRevenue: number;
        assumptions: string[];
        risks: string[];
      };
    } catch {
      return {
        forecast: [],
        totalRevenue: 0,
        assumptions: [response],
        risks: [],
      };
    }
  }
}
